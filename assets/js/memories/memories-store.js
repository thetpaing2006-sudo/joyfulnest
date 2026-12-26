/* MEM-001 / MEM-002: Single Authoritative Frontend State Store for Memories.
 * Merges Legacy & Photo V2 transparently through the canonical Worker API.
 * Strictly session-scoped: clears all cached media on logout / family switch / expiry.
 */
(()=>{
"use strict";
const MAX_CONCURRENT_IMAGES = 6;

function currentIdentity(){
  const u = window.currentJoyfulnestUser;
  if (!u?.id) return "";
  const fid = u.familyId || u.family_id || "";
  if (!fid || u.role === "guest") return "";
  return JSON.stringify([u.id, fid, u.role]);
}

function localDay(d = new Date()){
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function normalizeItem(raw){
  if (!raw || typeof raw.id !== "string") return null;
  const mediaType = raw.mediaType === "video" || String(raw.mimeType || "").startsWith("video/") ? "video" : "image";
  return {
    ...raw,
    mediaType,
    caption: typeof raw.caption === "string" ? raw.caption : "",
    story: typeof raw.story === "string" ? raw.story : "",
    photoDate: typeof raw.photoDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.photoDate) ? raw.photoDate : null,
    photoTime: typeof raw.photoTime === "string" ? raw.photoTime : null,
    photoLocation: typeof raw.photoLocation === "string" ? raw.photoLocation : "",
    storageAdapter: raw.storageAdapter === "v2" ? "v2" : "legacy",
    canEdit: raw.canEdit !== false,
    canDelete: raw.canDelete === true
  };
}

function effectiveDate(item){
  if (item.photoDate) return { date: item.photoDate, source: "captured" };
  return { date: "", source: "undated" };
}

class ImageLoaderQueue {
  constructor(limit = MAX_CONCURRENT_IMAGES){
    this.limit = limit;
    this.active = 0;
    this.queue = [];
    this.scheduled = false;
  }
  enqueue(img, url, { onLoad, onError } = {}){
    if (!img || !url) return;
    this.queue.push({ img, url, onLoad, onError });
    if (!this.scheduled) {
      this.scheduled = true;
      queueMicrotask(() => { this.scheduled = false; this.drain(); });
    }
  }
  drain(){
    while (this.active < this.limit && this.queue.length){
      const job = this.queue.shift();
      this.active++;
      const finish = (ok) => {
        this.active = Math.max(0, this.active - 1);
        job.img.onload = null;
        job.img.onerror = null;
        if (ok) job.onLoad?.(job.img);
        else job.onError?.(job.img);
        this.drain();
      };
      job.img.onload = () => finish(job.img.naturalWidth > 0);
      job.img.onerror = () => finish(false);
      job.img.src = job.url;
    }
  }
  clear(){
    this.queue = [];
  }
}

const metaAttempted = new Set();
const metaInFlight = new Map();

const state = {
  identity: "",
  albums: [],
  library: [],
  libraryTotal: 0,
  libraryNextOffset: null,
  libraryLoaded: false,
  albumPages: new Map(), // albumId -> { items, total, nextOffset, loading, error }
  onThisDay: [],
  featured: null,
  memoryFrame: null,
  metadataAccess: false,
  loading: false,
  error: null,
  epoch: 0,
  controllers: new Set()
};

const listeners = new Set();
const imageQueue = new ImageLoaderQueue(MAX_CONCURRENT_IMAGES);

function emit(){
  for (const fn of listeners) {
    try { fn(state); } catch {}
  }
}

function reset(){
  metaAttempted.clear();
  metaInFlight.clear();
  state.epoch++;
  for (const c of state.controllers) {
    try { c.abort(); } catch {}
  }
  state.controllers.clear();
  imageQueue.clear();
  state.identity = currentIdentity();
  state.albums = [];
  state.library = [];
  state.libraryTotal = 0;
  state.libraryNextOffset = null;
  state.libraryLoaded = false;
  state.albumPages.clear();
  state.onThisDay = [];
  state.featured = null;
  state.memoryFrame = null;
  state.metadataAccess = false;
  state.loading = false;
  state.error = null;
  emit();
}

function ensureIdentity(){
  const now = currentIdentity();
  if (now !== state.identity) reset();
  return now;
}

async function apiGet(path, signal){
  if (typeof window.JoyfulnestAPI?.request === "function") {
    return await window.JoyfulnestAPI.request(path, { signal, cache: "no-store" });
  }
  const r = await fetch("/api" + path, { credentials: "same-origin", cache: "no-store", signal });
  if (!r.ok) throw new Error("Request failed (" + r.status + ")");
  return await r.json();
}

async function apiMutate(path, method, body){
  if (typeof window.JoyfulnestAPI?.request === "function") {
    return await window.JoyfulnestAPI.request(path, { method, body });
  }
  const r = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Request failed");
  return data;
}

function mergeUnique(existing, incoming){
  const map = new Map();
  for (const item of existing) map.set(item.id + ":" + (item.albumId || ""), item);
  for (const item of incoming) {
    const norm = normalizeItem(item);
    if (norm) map.set(norm.id + ":" + (norm.albumId || ""), norm);
  }
  return [...map.values()];
}

const store = {
  get state(){ return state; },
  imageQueue,
  currentIdentity,
  effectiveDate,
  subscribe(fn){
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  reset,
  async loadOverview({ fresh = false } = {}){
    const who = ensureIdentity();
    if (!who) return null;
    if (state.libraryLoaded && !fresh && !state.error) return state;
    const myEpoch = state.epoch;
    const controller = new AbortController();
    state.controllers.add(controller);
    state.loading = true;
    state.error = null;
    emit();
    try {
      const today = localDay();
      // Progressive render: show Albums and Library immediately as each resolves
      // instead of blocking behind all 5 endpoints in Promise.all.
      const albumsReq = apiGet("/memory-albums", controller.signal).then(res => {
        if (myEpoch === state.epoch && who === currentIdentity()) {
          state.albums = Array.isArray(res?.albums) ? res.albums : [];
          emit();
        }
        return res;
      });
      const memReq = apiGet("/memories?offset=0&limit=48" + (fresh ? "&fresh=1" : ""), controller.signal).then(res => {
        if (myEpoch === state.epoch && who === currentIdentity()) {
          const items = Array.isArray(res?.memories) ? res.memories.map(normalizeItem).filter(Boolean) : [];
          state.library = items;
          state.libraryTotal = Number.isFinite(res?.total) ? res.total : items.length;
          state.libraryNextOffset = res?.nextOffset ?? null;
          state.libraryLoaded = true;
          emit();
        }
        return res;
      });
      const [albumsRes, memRes, otdRes, homeRes, metaRes] = await Promise.all([
        albumsReq,
        memReq,
        apiGet("/memories/on-this-day?date=" + encodeURIComponent(today), controller.signal).catch(() => ({ memories: [] })),
        apiGet("/family/home?frame=2&date=" + encodeURIComponent(today), controller.signal).catch(() => null),
        apiGet("/memories/metadata-access", controller.signal).catch(() => ({ enabled: false }))
      ]);
      if (myEpoch !== state.epoch || who !== currentIdentity()) return null;
      state.albums = Array.isArray(albumsRes?.albums) ? albumsRes.albums : [];
      const items = Array.isArray(memRes?.memories) ? memRes.memories.map(normalizeItem).filter(Boolean) : [];
      state.library = items;
      state.libraryTotal = Number.isFinite(memRes?.total) ? memRes.total : items.length;
      state.libraryNextOffset = memRes?.nextOffset ?? null;
      state.libraryLoaded = true;
      state.onThisDay = Array.isArray(otdRes?.memories) ? otdRes.memories.map(normalizeItem).filter(Boolean) : [];
      state.featured = homeRes?.featured || null;
      state.memoryFrame = homeRes?.memoryFrame || null;
      state.metadataAccess = metaRes?.enabled === true;
      state.error = null;
      return state;
    } catch (err) {
      if (myEpoch !== state.epoch || who !== currentIdentity()) return null;
      if (err?.name !== "AbortError") state.error = err?.message || "Could not load memories.";
      throw err;
    } finally {
      state.controllers.delete(controller);
      if (myEpoch === state.epoch) {
        state.loading = false;
        emit();
      }
    }
  },
  async loadMoreLibrary(){
    const who = ensureIdentity();
    if (!who || state.libraryNextOffset === null || state.loading) return [];
    const myEpoch = state.epoch;
    const controller = new AbortController();
    state.controllers.add(controller);
    state.loading = true;
    emit();
    try {
      const res = await apiGet("/memories?offset=" + encodeURIComponent(state.libraryNextOffset) + "&limit=48", controller.signal);
      if (myEpoch !== state.epoch || who !== currentIdentity()) return [];
      const incoming = Array.isArray(res?.memories) ? res.memories.map(normalizeItem).filter(Boolean) : [];
      state.library = mergeUnique(state.library, incoming);
      state.libraryTotal = Number.isFinite(res?.total) ? res.total : state.library.length;
      state.libraryNextOffset = res?.nextOffset ?? null;
      return incoming;
    } finally {
      state.controllers.delete(controller);
      if (myEpoch === state.epoch) {
        state.loading = false;
        emit();
      }
    }
  },
  async loadAlbum(albumId, { offset = 0, limit = 48, fresh = false } = {}){
    const who = ensureIdentity();
    if (!who || !albumId) return null;
    const existing = state.albumPages.get(albumId);
    if (!fresh && offset === 0 && existing?.loaded && !existing.error) return existing;
    const myEpoch = state.epoch;
    const controller = new AbortController();
    state.controllers.add(controller);
    const entry = existing
      ? { ...existing, loading: true, error: null }
      : { items: [], total: 0, nextOffset: null, loading: true, loaded: false, error: null };
    state.albumPages.set(albumId, entry);
    emit();
    try {
      const res = await apiGet(
        "/memories?albumId=" + encodeURIComponent(albumId) +
        "&offset=" + encodeURIComponent(offset) +
        "&limit=" + encodeURIComponent(limit) +
        (fresh ? "&fresh=1" : ""),
        controller.signal
      );
      if (myEpoch !== state.epoch || who !== currentIdentity()) return null;
      const incoming = Array.isArray(res?.memories) ? res.memories.map(normalizeItem).filter(Boolean) : [];
      const items = offset > 0 ? mergeUnique(entry.items, incoming) : incoming;
      const next = {
        items,
        total: Number.isFinite(res?.total) ? res.total : items.length,
        nextOffset: res?.nextOffset ?? null,
        loading: false,
        loaded: true,
        error: null
      };
      state.albumPages.set(albumId, next);
      return next;
    } catch (err) {
      if (myEpoch !== state.epoch || who !== currentIdentity()) return null;
      const failed = { ...entry, loading: false, error: err?.message || "Could not load album." };
      state.albumPages.set(albumId, failed);
      throw err;
    } finally {
      state.controllers.delete(controller);
      if (myEpoch === state.epoch) emit();
    }
  },
  getAlbumById(albumId){
    return state.albums.find(a => a.id === albumId) || null;
  },
  getAlbumCoverUrl(album){
    if (!album) return null;
    if (album.coverUrl) return album.coverUrl;
    if (album.coverMediaId) return "/api/memories/" + encodeURIComponent(album.coverMediaId) + "/thumbnail";
    const fromLib = state.library.find(p => p.albumId === album.id && p.mediaType === "image");
    return fromLib?.thumbnailUrl || fromLib?.viewerUrl || null;
  },
  getLibraryYears(){
    const years = new Set();
    for (const a of state.albums) {
      const y = (a.momentDate || a.latestDate || a.createdAt || "").slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    for (const p of state.library) {
      const y = effectiveDate(p).date.slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return [...years].sort((a, b) => b.localeCompare(a));
  },
  getTimelineGroups(items = state.library){
    const years = new Map();
    for (const item of items) {
      const eff = effectiveDate(item);
      const y = eff.date ? eff.date.slice(0, 4) : "undated";
      const m = eff.date ? eff.date.slice(0, 7) : "undated";
      const d = eff.date || "undated";
      if (!years.has(y)) years.set(y, new Map());
      const months = years.get(y);
      if (!months.has(m)) months.set(m, new Map());
      const days = months.get(m);
      if (!days.has(d)) days.set(d, { date: d, source: eff.source, items: [] });
      days.get(d).items.push(item);
    }
    return [...years.entries()]
      .sort((a, b) => a[0] === "undated" ? 1 : b[0] === "undated" ? -1 : b[0].localeCompare(a[0]))
      .map(([year, monthsMap]) => ({
        year,
        months: [...monthsMap.entries()]
          .sort((a, b) => b[0].localeCompare(a[0]))
          .map(([month, daysMap]) => ({
            month,
            days: [...daysMap.values()].sort((a, b) => b.date.localeCompare(a.date))
          }))
      }));
  },
  search(query = "", { year = "all", mediaType = "all" } = {}){
    const q = String(query || "").trim().toLowerCase();
    const albumNames = new Map(state.albums.map(a => [a.id, a.name || ""]));
    const albums = state.albums.filter(a => {
      if (year !== "all") {
        const ay = (a.momentDate || a.latestDate || a.createdAt || "").slice(0, 4);
        if (ay !== year) return false;
      }
      if (!q) return true;
      return [a.name, a.aboutNotes, a.story, a.location, a.momentDate].some(v => String(v || "").toLowerCase().includes(q));
    });
    const photos = state.library.filter(p => {
      if (mediaType !== "all" && p.mediaType !== mediaType) return false;
      if (year !== "all") {
        const py = effectiveDate(p).date.slice(0, 4);
        if (py !== year) return false;
      }
      if (!q) return true;
      return [p.caption, p.story, p.fileName, p.photoDate, p.photoLocation, p.createdAt, albumNames.get(p.albumId)].some(v => String(v || "").toLowerCase().includes(q));
    });
    return { albums, photos };
  },
  saveContinue(albumId, photoId = null){
    const fid = window.currentJoyfulnestUser?.familyId || window.currentJoyfulnestUser?.family_id;
    if (!fid || !albumId) return;
    try {
      localStorage.setItem("jn-mem-continue:" + fid, JSON.stringify({ albumId, photoId, at: Date.now() }));
    } catch {}
  },
  getContinue(){
    const fid = window.currentJoyfulnestUser?.familyId || window.currentJoyfulnestUser?.family_id;
    if (!fid) return null;
    try {
      const saved = JSON.parse(localStorage.getItem("jn-mem-continue:" + fid) || "null");
      if (!saved?.albumId) return null;
      const album = state.albums.find(a => a.id === saved.albumId);
      if (!album) return null;
      return { album, photoId: saved.photoId || null, at: saved.at || 0 };
    } catch {
      return null;
    }
  },
  async fetchPhotoMetadata(item){
    if (!item) return null;
    if (item.storageAdapter === "v2" && item.albumId && (!item.photoDate || !item.photoLocation)) {
      const key = item.albumId + ":" + item.id;
      if (metaAttempted.has(key)) return metaInFlight.get(key) || null;
      metaAttempted.add(key);
      const who = currentIdentity();
      const myEpoch = state.epoch;
      const job = (async () => {
        try {
          const res = await apiGet(
            "/family/photo-v2/metadata?scope=album&scopeId=" +
            encodeURIComponent(item.albumId) + "&photoId=" + encodeURIComponent(item.id)
          );
          if (myEpoch !== state.epoch || who !== currentIdentity()) return null;
          const m = res?.metadata;
          if (!m || typeof m !== "object") return null;
          if (m.photoDate) item.photoDate = m.photoDate;
          if (m.photoTime) item.photoTime = m.photoTime;
          if (m.placeName && !item.locationHidden) item.photoLocation = m.placeName;
          if (m.cameraMake) item.cameraMake = m.cameraMake;
          if (m.cameraModel) item.cameraModel = m.cameraModel;
          if (Number.isInteger(m.iso)) item.iso = m.iso;
          return m;
        } catch {
          return null;
        } finally {
          metaInFlight.delete(key);
        }
      })();
      metaInFlight.set(key, job);
      return job;
    }
    return {
      photoDate: item.photoDate,
      photoTime: item.photoTime,
      cameraMake: item.cameraMake,
      cameraModel: item.cameraModel,
      iso: item.iso,
      placeName: item.locationHidden ? "" : item.photoLocation
    };
  },
  async updatePhotoMetadata(item, patch){
    if (item.storageAdapter === "v2") {
      const edit = {};
      if (typeof patch.caption === "string") edit.caption = patch.caption.trim();
      if (typeof patch.story === "string") edit.story = patch.story.trim();
      if (typeof patch.photoLocation === "string" && patch.photoLocation.trim()) edit.placeName = patch.photoLocation.trim();
      if (typeof patch.locationHidden === "boolean") edit.hidden = patch.locationHidden;
      if (!Object.keys(edit).length) throw new Error("Nothing to update.");
      await apiMutate("/family/photo-v2/metadata-edit", "POST", {
        scope: "album",
        scopeId: item.albumId,
        photoId: item.id,
        edit
      });
      return;
    }
    await apiMutate("/memories/" + encodeURIComponent(item.id), "PATCH", patch);
  },
  async deletePhoto(item){
    if (!item || !item.canDelete || item.storageAdapter !== "legacy") {
      throw new Error("Deletion is not enabled for this photo record.");
    }
    await apiMutate("/memories/" + encodeURIComponent(item.id), "DELETE");
  }
};

window.JNMemoriesStore = store;
for (const ev of ["jn-session-change", "jn-session-expired", "pagehide"]) {
  window.addEventListener(ev, () => reset());
}
})();
