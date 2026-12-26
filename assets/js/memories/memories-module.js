/* MEM-001 / MEM-002: Unified Memories Module Frontend.
 * Single authoritative renderer inside #memoriesPage (#jnMemoriesV2Root).
 * Zero MutationObserver DOM reinserts, zero competing Legacy/V2 galleries.
 */
(()=>{
"use strict";
const isMM = () => /^my/i.test(document.documentElement.lang);
const T = (en, my) => isMM() ? my : en;

const ICONS = {
  library: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  albums: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M9 5v5"/>',
  timeline: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  more: '<circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  play: '<path d="m9 7 8 5-8 5V7Z" fill="currentColor" stroke="none"/>'
};

function svg(key){
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "1.75");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = ICONS[key] || "";
  return s;
}

function el(tag, cls, text){
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function formatMonthLabel(ym){
  if (!/^\d{4}-\d{2}$/.test(ym)) return T("Undated", "ရက်စွဲမရှိ");
  try {
    return new Intl.DateTimeFormat(isMM() ? "my-MM" : "en-US", { month: "long", year: "numeric" })
      .format(new Date(ym + "-15T12:00:00"));
  } catch { return ym; }
}

function formatDateLabel(ymd){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return T("Date unknown", "ရက်စွဲမသိ");
  try {
    return new Intl.DateTimeFormat(isMM() ? "my-MM" : "en-US", { dateStyle: "medium" })
      .format(new Date(ymd + "T12:00:00"));
  } catch { return ymd; }
}

function retryUrl(url, attempt){
  if (!url || attempt <= 0) return url;
  const sep = url.includes("?") ? "&" : "?";
  return url + sep + "retry=" + attempt;
}

const ui = {
  tab: "library",          // library | albums | timeline
  albumId: null,
  albumMode: "classic",    // classic | editorial | book
  bookSpread: 0,
  search: "",
  year: "all",
  mediaType: "all",        // all | image | video
  mounted: false,
  root: null,
  stage: null,
  nav: null
};

function store(){ return window.JNMemoriesStore; }
function pageEl(){ return document.getElementById("memoriesPage"); }

function syncUrl(replace = false){
  const hash = ui.albumId
    ? "#family/memories/album/" + encodeURIComponent(ui.albumId)
    : ui.tab === "albums" ? "#family/memories" : "#family/memories/" + ui.tab;
  if (location.hash === hash) return;
  try {
    if (replace) history.replaceState(null, "", hash);
    else history.pushState(null, "", hash);
  } catch {}
}

function formatTimeLabel(t){
  if (typeof t !== "string" || !/^\d{1,2}:\d{2}/.test(t)) return "";
  const [hh, mm] = t.split(":").map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return "";
  try {
    return new Intl.DateTimeFormat(isMM() ? "my-MM" : "en-US", { hour: "numeric", minute: "2-digit" })
      .format(new Date(2026, 0, 1, hh, mm));
  } catch { return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`; }
}

function buildPhotoOverlay(item){
  const ov = el("div", "jn-mem-photo-overlay");
  if (item.caption) ov.append(el("p", "jn-mem-ov-caption", item.caption));
  if (item.story) ov.append(el("p", "jn-mem-ov-story", item.story));
  const locText = !item.locationHidden && item.photoLocation ? item.photoLocation : "";
  const dateText = item.photoDate ? formatDateLabel(item.photoDate) : "";
  const timeText = formatTimeLabel(item.photoTime);
  if (locText || dateText || timeText) {
    if (item.caption || item.story) ov.append(el("div", "jn-mem-ov-divider"));
    if (locText) ov.append(el("p", "jn-mem-ov-line is-loc", locText));
    if (dateText) ov.append(el("p", "jn-mem-ov-line", dateText));
    if (timeText) ov.append(el("p", "jn-mem-ov-line", timeText));
  }
  return ov;
}

function createMediaTile(item, allItems, idx, album = null, { compact = false, albumOverlay = false } = {}){
  const tile = el("button", (albumOverlay ? "jn-mem-tile jn-mem-photo-card" : "jn-mem-tile") + " is-loading");
  tile.type = "button";
  tile.setAttribute("aria-label", item.caption || (item.mediaType === "video" ? T("Play video", "ဗီဒီယိုဖွင့်ရန်") : T("View photo", "ဓာတ်ပုံကြည့်ရန်")));

  let attempts = 0;
  const mountMedia = () => {
    tile.classList.remove("is-error");
    tile.classList.add("is-loading");
    tile.replaceChildren();
    if (item.mediaType === "video") {
      const v = document.createElement("video");
      v.muted = true;
      v.preload = "metadata";
      v.playsInline = true;
      v.src = retryUrl(item.contentUrl || item.legacyContentUrl, attempts);
      v.onloadeddata = () => tile.classList.remove("is-loading");
      v.onerror = () => showTileError();
      const badge = el("span", "jn-mem-video-badge");
      badge.append(svg("play"));
      tile.append(v, badge);
    } else {
      const im = document.createElement("img");
      im.alt = item.caption || "";
      im.loading = "lazy";
      im.decoding = "async";
      const src = retryUrl(item.thumbnailUrl || item.viewerUrl || item.contentUrl, attempts);
      im.onload = () => {
        tile.classList.remove("is-loading");
        const w = im.naturalWidth, h = im.naturalHeight;
        if (w && h) tile.dataset.orient = w > h * 1.15 ? "landscape" : h > w * 1.15 ? "portrait" : "square";
      };
      im.onerror = () => {
        if (item.viewerUrl && im.src !== new URL(item.viewerUrl, location.origin).href && attempts === 0) {
          im.src = item.viewerUrl;
        } else {
          showTileError();
        }
      };
      im.src = src;
      tile.append(im);
    }
    if (albumOverlay) {
      tile.append(buildPhotoOverlay(item));
    } else if (!compact && item.caption) {
      tile.append(el("span", "jn-mem-tile-caption", item.caption));
    }
  };

  const showTileError = () => {
    tile.classList.remove("is-loading");
    tile.classList.add("is-error");
    tile.replaceChildren();
    tile.append(el("span", "", T("Unavailable", "မရနိုင်ပါ")));
    const retry = el("button", "jn-mem-tile-retry", T("Retry", "ပြန်စမ်း"));
    retry.type = "button";
    retry.onclick = (e) => {
      e.stopPropagation();
      attempts++;
      mountMedia();
    };
    tile.append(retry);
  };

  tile.onclick = () => {
    if (tile.classList.contains("is-error")) return;
    window.JNMemoriesViewer?.open({
      items: allItems,
      startIndex: idx,
      album: album || store()?.getAlbumById(item.albumId) || null,
      onChanged: () => {
        void store()?.loadOverview({ fresh: true }).then(() => {
          if (ui.albumId) void store()?.loadAlbum(ui.albumId, { fresh: true });
          render();
        }).catch(() => {});
      }
    });
  };

  mountMedia();
  return tile;
}

function createAlbumCard(album){
  const card = el("button", "jn-mem-album-card");
  card.type = "button";
  const cover = el("div", "jn-mem-album-cover");
  const coverUrl = store()?.getAlbumCoverUrl(album);
  if (coverUrl) {
    const im = document.createElement("img");
    im.alt = album.name || "";
    im.loading = "lazy";
    im.decoding = "async";
    im.onerror = () => {
      cover.replaceChildren(el("span", "jn-mem-album-cover-placeholder", "✿"));
    };
    im.src = coverUrl;
    cover.append(im);
  } else {
    cover.append(el("span", "jn-mem-album-cover-placeholder", "✿"));
  }
  const photos = Number(album.photoCount ?? 0);
  const videos = Number(album.videoCount ?? 0);
  const total = Number(album.totalCount ?? (photos + videos));
  cover.append(el("span", "jn-mem-album-count-pill", String(total)));

  const body = el("div", "jn-mem-album-body");
  body.append(el("div", "jn-mem-album-title", album.name || T("Untitled album", "အမည်မဲ့ အယ်လ်ဘမ်")));
  const metaParts = [];
  const dateText = album.momentDate
    ? album.momentDate.slice(0, 7)
    : album.latestDate
      ? (album.earliestDate && album.earliestDate !== album.latestDate
        ? album.earliestDate.slice(0, 4) + "–" + album.latestDate.slice(0, 4)
        : album.latestDate.slice(0, 7))
      : "";
  if (dateText) metaParts.push(dateText);
  if (photos > 0) metaParts.push(`${photos} ${T(photos === 1 ? "photo" : "photos", "ပုံ")}`);
  if (videos > 0) metaParts.push(`${videos} ${T(videos === 1 ? "video" : "videos", "ဗီဒီယို")}`);
  if (!metaParts.length) metaParts.push(T("Empty album", "ဓာတ်ပုံ မရှိသေးပါ"));
  const meta = el("div", "jn-mem-album-meta");
  meta.textContent = metaParts.join(" · ");
  body.append(meta);
  if (album.aboutNotes || album.story) {
    body.append(el("p", "jn-mem-album-story", album.aboutNotes || album.story));
  }

  card.append(cover, body);
  card.onclick = () => openAlbum(album.id);
  return card;
}

function renderFeaturedHero(){
  const s = store()?.state;
  const hero = el("section", "jn-mem-hero");
  const slide = s?.memoryFrame?.slides?.[0] || null;
  const featAlbum = s?.featured || (slide ? store()?.getAlbumById(slide.albumId) : null) || s?.albums?.[0] || null;
  const bgUrl = featAlbum ? store()?.getAlbumCoverUrl(featAlbum) : (s?.library?.[0]?.viewerUrl || s?.library?.[0]?.thumbnailUrl || null);

  if (bgUrl) {
    const bg = document.createElement("img");
    bg.className = "jn-mem-hero-bg";
    bg.src = bgUrl;
    bg.alt = "";
    bg.onerror = () => bg.remove();
    hero.append(bg);
  }
  hero.append(el("p", "jn-mem-kicker", T("FEATURED MEMORY", "ရွေးချယ်ထားသော အမှတ်တရ")));
  hero.append(el("h2", "", featAlbum?.name || slide?.albumName || T("Every moment, kept close.", "အမှတ်တရတိုင်းကို ထာဝရ သိမ်းထားမည်။")));
  const subtitle = slide?.caption || featAlbum?.aboutNotes || featAlbum?.story || T("Your family's photographs, stories and moving moments in one quiet home.", "မိသားစု၏ ဓာတ်ပုံ၊ ပုံပြင်နှင့် ဗီဒီယိုများကို တစ်နေရာတည်းတွင် သိမ်းဆည်းထားပါသည်။");
  hero.append(el("p", "", subtitle));

  const actions = el("div", "jn-mem-hero-actions");
  if (featAlbum) {
    const openBtn = el("button", "jn-mem-btn is-primary", T("Open album", "အယ်လ်ဘမ် ဖွင့်ရန်"));
    openBtn.type = "button";
    openBtn.onclick = () => openAlbum(featAlbum.id);
    actions.append(openBtn);
  }
  if (featAlbum && Number(featAlbum.totalCount ?? featAlbum.photoCount ?? 0) > 0) {
    const bookBtn = el("button", "jn-mem-btn is-ghost", T("Memory Book", "စာအုပ် ဖတ်ရန်"));
    bookBtn.type = "button";
    bookBtn.onclick = () => openAlbum(featAlbum.id, { mode: "book" });
    actions.append(bookBtn);
  }
  hero.append(actions);
  return hero;
}

function renderToolbar(){
  const bar = el("div", "jn-mem-stage-toolbar");
  const searchBox = el("div", "jn-mem-search-box");
  searchBox.append(svg("search"));
  const input = el("input", "jn-mem-search-input");
  input.type = "search";
  input.value = ui.search;
  input.placeholder = T("Search albums, captions, dates, places…", "အယ်လ်ဘမ်၊ ပုံစာ၊ ရက်စွဲ၊ တည်နေရာ ရှာရန်…");
  input.setAttribute("aria-label", T("Search memories", "အမှတ်တရ ရှာရန်"));
  let debounce = null;
  input.oninput = () => {
    ui.search = input.value;
    clearTimeout(debounce);
    debounce = setTimeout(() => renderStageBody(), 140);
  };
  searchBox.append(input);
  bar.append(searchBox);

  const years = store()?.getLibraryYears() || [];
  if (years.length > 0 && !ui.albumId) {
    const chips = el("div", "jn-mem-year-chips");
    chips.setAttribute("role", "group");
    chips.setAttribute("aria-label", T("Filter by year", "နှစ်အလိုက် စစ်ရန်"));
    for (const y of ["all", ...years]) {
      const btn = el("button", "jn-mem-chip" + (ui.year === y ? " is-active" : ""), y === "all" ? T("All years", "နှစ်အားလုံး") : y);
      btn.type = "button";
      btn.onclick = () => { ui.year = y; render(); };
      chips.append(btn);
    }
    bar.append(chips);
  }
  return bar;
}

function renderNav(){
  ui.nav.replaceChildren();
  const brand = el("div", "jn-mem-brand-strip");
  const titleWrap = el("div");
  titleWrap.append(
    el("p", "jn-mem-kicker", T("FAMILY ARCHIVE", "မိသားစု မှတ်တမ်း")),
    (() => {
      const h = el("h1");
      h.innerHTML = isMM() ? "အမှတ်တရ<em>များ</em>" : "Our <em>Memories</em>";
      return h;
    })()
  );
  const storageBtn = el("button", "jn-mem-storage-pill");
  storageBtn.type = "button";
  const oldStorage = document.getElementById("openDriveSettings");
  const isConnected = !!oldStorage?.classList.contains("is-connected");
  const oldLabel = isConnected
    ? T("Storage · Connected", "သိုလှောင်မှု · ချိတ်ဆက်ပြီး")
    : T("Storage · Not connected", "သိုလှောင်မှု · မချိတ်ရသေး");
  const dot = el("span", "jn-mem-storage-dot" + (isConnected ? " is-ok" : ""));
  storageBtn.append(dot, el("span", "", oldLabel));
  storageBtn.onclick = () => oldStorage?.click();
  brand.append(titleWrap, storageBtn);
  ui.nav.append(brand);

  const tabs = el("nav", "jn-mem-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", T("Memories sections", "အမှတ်တရ ကဏ္ဍများ"));
  const defs = [
    ["library", T("Library", "စာကြည့်တိုက်")],
    ["albums", T("Albums", "အယ်လ်ဘမ်")],
    ["timeline", T("Timeline", "အချိန်မှတ်တမ်း")]
  ];
  for (const [key, label] of defs) {
    const btn = el("button", "jn-mem-tab" + (((ui.albumId && key === "albums") || (!ui.albumId && ui.tab === key)) ? " is-active" : ""));
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String((ui.albumId && key === "albums") || (!ui.albumId && ui.tab === key)));
    btn.append(svg(key), el("span", "", label));
    btn.onclick = () => {
      ui.albumId = null;
      ui.tab = key;
      syncUrl();
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
    tabs.append(btn);
  }
  ui.nav.append(tabs);

  const actions = el("div", "jn-mem-rail-actions");
  const addMem = el("button", "jn-mem-btn is-primary");
  addMem.type = "button";
  addMem.append(svg("plus"), el("span", "", T("Add Memory", "အမှတ်တရ ထည့်ရန်")));
  addMem.onclick = () => triggerAddMemory(ui.albumId);

  const newAlb = el("button", "jn-mem-btn is-ghost", T("+ New Album", "+ အယ်လ်ဘမ်အသစ်"));
  newAlb.type = "button";
  newAlb.onclick = () => {
    if (typeof window.showAlbumEditor === "function") window.showAlbumEditor(null, { origin: "memories" });
    else document.getElementById("createMemoryAlbum")?.click();
  };
  actions.append(addMem, newAlb);
  ui.nav.append(actions);
}

function triggerAddMemory(albumId = null){
  if (albumId) {
    const album = store()?.getAlbumById(albumId);
    if (album && typeof window.openMemoryComposerForAlbum === "function") {
      window.openMemoryComposerForAlbum(album);
      return;
    }
  }
  const addBtn = document.getElementById("openMemoryUpload") || document.getElementById("jnMobileAddMemory");
  if (addBtn) {
    addBtn.click();
    return;
  }
  const note = document.getElementById("memoryUploadNote");
  if (note) note.hidden = false;
}

function renderLoadingState(){
  const box = el("div", "jn-mem-empty");
  box.append(el("strong", "", T("Loading your memories…", "အမှတ်တရများ ဖွင့်နေပါသည်…")));
  return box;
}

function renderErrorState(message, onRetry){
  const box = el("div", "jn-mem-empty");
  box.append(
    el("strong", "", T("Could not load memories", "အမှတ်တရများ ရယူ၍မရပါ")),
    el("p", "", message || "")
  );
  const btn = el("button", "jn-mem-btn is-primary", T("Retry", "ပြန်ကြိုးစားရန်"));
  btn.type = "button";
  btn.onclick = onRetry;
  box.append(btn);
  return box;
}

function renderLibraryView(host){
  const s = store().state;
  const searching = ui.search.trim() !== "" || ui.year !== "all" || ui.mediaType !== "all";
  if (searching) {
    const { albums, photos } = store().search(ui.search, { year: ui.year, mediaType: ui.mediaType });
    const head = el("div", "jn-mem-section-head");
    head.append(
      el("h3", "", T("Search results", "ရှာဖွေမှု ရလဒ်များ")),
      el("span", "jn-mem-section-meta", `${albums.length} ${T("albums", "အယ်လ်ဘမ်")} · ${photos.length} ${T("items", "ခု")}`)
    );
    host.append(head);
    if (!albums.length && !photos.length) {
      const empty = el("div", "jn-mem-empty");
      empty.append(el("strong", "", T("No matching memories", "ကိုက်ညီသော အမှတ်တရ မတွေ့ပါ")), el("p", "", T("Try another word or clear filters.", "အခြားစာလုံးဖြင့် ပြန်ရှာကြည့်ပါ။")));
      host.append(empty);
      return;
    }
    if (albums.length) {
      const ag = el("div", "jn-mem-album-grid");
      for (const a of albums) ag.append(createAlbumCard(a));
      host.append(ag);
    }
    if (photos.length) {
      const pg = el("div", "jn-mem-grid");
      photos.forEach((p, i) => pg.append(createMediaTile(p, photos, i)));
      host.append(pg);
    }
    return;
  }

  host.append(renderFeaturedHero());

  // Continue Remembering (only shown if verified against current authorized inventory)
  const cont = store().getContinue();
  if (cont?.album) {
    const sec = el("section", "jn-mem-section");
    const head = el("div", "jn-mem-section-head");
    head.append(el("h3", "", T("Continue remembering", "ဆက်လက်ကြည့်ရှုရန်")));
    sec.append(head);
    const card = createAlbumCard(cont.album);
    card.style.maxWidth = "340px";
    sec.append(card);
    host.append(sec);
  }

  // On This Day (reuses /api/memories/on-this-day)
  if (s.onThisDay.length) {
    const sec = el("section", "jn-mem-section");
    const head = el("div", "jn-mem-section-head");
    head.append(el("h3", "", T("On this day", "ယနေ့ရက်စွဲမှ အမှတ်တရများ")), el("span", "jn-mem-section-meta", String(s.onThisDay.length)));
    const rail = el("div", "jn-mem-hrail");
    s.onThisDay.forEach((item, i) => rail.append(createMediaTile(item, s.onThisDay, i, null, { compact: true })));
    sec.append(head, rail);
    host.append(sec);
  }

  // Albums preview
  if (s.albums.length) {
    const sec = el("section", "jn-mem-section");
    const head = el("div", "jn-mem-section-head");
    head.append(el("h3", "", T("Album Library", "အယ်လ်ဘမ် စုစည်းမှု")));
    const viewAll = el("button", "jn-mem-btn is-ghost", T("View all", "အားလုံးကြည့်ရန်"));
    viewAll.type = "button";
    viewAll.style.width = "auto";
    viewAll.onclick = () => { ui.tab = "albums"; syncUrl(); render(); };
    head.append(viewAll);
    const grid = el("div", "jn-mem-album-grid");
    for (const a of s.albums.slice(0, 8)) grid.append(createAlbumCard(a));
    sec.append(head, grid);
    host.append(sec);
  }

  // Unified Library Grid
  const sec = el("section", "jn-mem-section");
  const head = el("div", "jn-mem-section-head");
  head.append(
    el("h3", "", T("Recently added", "မကြာသေးမီက ထည့်ထားသည်များ")),
    el("span", "jn-mem-section-meta", `${s.library.length} / ${s.libraryTotal}`)
  );
  const filterGrp = el("div", "jn-mem-year-chips");
  for (const [k, label] of [["all", T("All", "အားလုံး")], ["image", T("Photos", "ဓာတ်ပုံ")], ["video", T("Videos", "ဗီဒီယို")]]) {
    const b = el("button", "jn-mem-chip" + (ui.mediaType === k ? " is-active" : ""), label);
    b.type = "button";
    b.onclick = () => { ui.mediaType = k; renderStageBody(); };
    filterGrp.append(b);
  }
  head.append(filterGrp);
  sec.append(head);

  if (!s.library.length) {
    const empty = el("div", "jn-mem-empty");
    empty.append(
      el("strong", "", T("Your family story starts here", "သင့်မိသားစု ပုံပြင်လေး ဒီကနေ စပါပြီ")),
      el("p", "", T("Add your first photo or video to begin building your archive.", "ပထမဆုံး ဓာတ်ပုံ သို့မဟုတ် ဗီဒီယိုကို ထည့်သွင်းလိုက်ပါ။"))
    );
    const cta = el("button", "jn-mem-btn is-primary", T("Add Memory", "အမှတ်တရ ထည့်ရန်"));
    cta.type = "button";
    cta.onclick = () => triggerAddMemory();
    empty.append(cta);
    sec.append(empty);
  } else {
    const grid = el("div", "jn-mem-grid");
    s.library.forEach((p, i) => grid.append(createMediaTile(p, s.library, i)));
    sec.append(grid);
    if (s.libraryNextOffset !== null) {
      const moreWrap = el("div", "jn-mem-load-more");
      const moreBtn = el("button", "jn-mem-btn", T("Load more memories", "နောက်ထပ် ထပ်ကြည့်ရန်"));
      moreBtn.type = "button";
      moreBtn.style.width = "auto";
      moreBtn.onclick = async () => {
        moreBtn.disabled = true;
        await store().loadMoreLibrary();
        renderStageBody();
      };
      moreWrap.append(moreBtn);
      sec.append(moreWrap);
    }
  }
  host.append(sec);
}

function renderAlbumsView(host){
  const { albums } = store().search(ui.search, { year: ui.year });
  const head = el("div", "jn-mem-section-head");
  head.append(
    el("h3", "", T("Album Library", "အယ်လ်ဘမ် စုစည်းမှု")),
    el("span", "jn-mem-section-meta", `${albums.length} ${T(albums.length === 1 ? "album" : "albums", "အယ်လ်ဘမ်")}`)
  );
  host.append(head);
  if (!albums.length) {
    const empty = el("div", "jn-mem-empty");
    empty.append(el("strong", "", T("No albums yet", "အယ်လ်ဘမ် မရှိသေးပါ")), el("p", "", T("Create an album to gather related family photos.", "မိသားစုဓာတ်ပုံများကို စုစည်းရန် အယ်လ်ဘမ်တစ်ခု ဖန်တီးပါ။")));
    const cta = el("button", "jn-mem-btn is-primary", T("New Album", "အယ်လ်ဘမ်အသစ်"));
    cta.type = "button";
    cta.onclick = () => window.showAlbumEditor?.(null, { origin: "memories" });
    empty.append(cta);
    host.append(empty);
    return;
  }
  const grid = el("div", "jn-mem-album-grid");
  for (const a of albums) grid.append(createAlbumCard(a));
  host.append(grid);
}

function renderTimelineView(host){
  const { photos } = store().search(ui.search, { year: ui.year, mediaType: ui.mediaType });
  if (!photos.length) {
    const empty = el("div", "jn-mem-empty");
    empty.append(el("strong", "", T("Nothing on this timeline", "ဤအချိန်မှတ်တမ်းတွင် ပုံမရှိပါ")));
    host.append(empty);
    return;
  }
  const groups = store().getTimelineGroups(photos);
  for (const yGroup of groups) {
    const ySec = el("section", "jn-mem-timeline-year");
    ySec.append(el("h3", "jn-mem-timeline-year-label", yGroup.year === "undated" ? T("Undated", "ရက်စွဲမရှိ") : yGroup.year));
    for (const mGroup of yGroup.months) {
      ySec.append(el("h4", "jn-mem-timeline-month-label", formatMonthLabel(mGroup.month)));
      for (const dGroup of mGroup.days) {
        const dLabel = el("div", "jn-mem-timeline-day-label");
        dLabel.append(el("span", "", dGroup.date === "undated" ? T("Taken date not recorded", "ရိုက်ကူးရက် မသိသေး") : formatDateLabel(dGroup.date)));
        const grid = el("div", "jn-mem-grid");
        dGroup.items.forEach((p, i) => grid.append(createMediaTile(p, photos, photos.indexOf(p))));
        ySec.append(dLabel, grid);
      }
    }
    host.append(ySec);
  }
}

function renderEditorialMode(host, items, album){
  const grid = el("div", "jn-mem-editorial");
  items.forEach((item, i) => {
    const posInSpread = i % 5;
    const cls = posInSpread === 0 ? "is-feature" : posInSpread === 1 ? "is-companion" : posInSpread >= 3 ? "is-wide" : "";
    const fig = el("figure", "jn-mem-ed-card " + cls);
    const frame = el("div", "jn-mem-ed-frame");
    if (item.mediaType === "video") {
      const v = document.createElement("video");
      v.muted = true; v.preload = "metadata"; v.playsInline = true;
      v.src = item.contentUrl || item.legacyContentUrl || "";
      frame.append(v);
    } else {
      const im = document.createElement("img");
      im.alt = item.caption || "";
      im.loading = "lazy"; im.decoding = "async";
      im.onload = () => {
        if (im.naturalWidth && im.naturalHeight) {
          fig.dataset.orient = im.naturalHeight > im.naturalWidth * 1.08 ? "portrait" : "landscape";
        }
      };
      im.src = item.viewerUrl || item.thumbnailUrl || item.contentUrl || "";
      frame.append(im);
    }
    fig.append(frame);
    if (item.caption || item.story || item.photoDate) {
      const cap = el("figcaption", "jn-mem-ed-caption");
      cap.append(el("strong", "", item.caption || album?.name || ""));
      if (item.story) cap.append(el("p", "jn-mem-ed-story", item.story));
      if (item.photoDate) cap.append(el("span", "", item.photoDate));
      fig.append(cap);
    }
    fig.onclick = () => window.JNMemoriesViewer?.open({ items, startIndex: i, album });
    grid.append(fig);
  });
  host.append(grid);
}

function renderBookMode(host, items, album){
  const book = el("div", "jn-mem-book");
  const pages = [
    { kind: "cover", title: album.name, text: album.aboutNotes || album.story || T("A Joyfulnest Family Keepsake", "Joyfulnest မိသားစု အမှတ်တရစာအုပ်") },
    ...items.map((item, idx) => ({ kind: "photo", item, idx }))
  ];
  const spreadSize = 2;
  const maxSpread = Math.max(0, Math.ceil(pages.length / spreadSize) - 1);
  ui.bookSpread = Math.max(0, Math.min(maxSpread, ui.bookSpread));

  const spread = el("div", "jn-mem-book-spread" + (spreadSize === 2 ? " is-two" : ""));
  const slice = pages.slice(ui.bookSpread * spreadSize, ui.bookSpread * spreadSize + spreadSize);
  for (const p of slice) {
    const pg = el("div", "jn-mem-book-page");
    if (p.kind === "cover") {
      pg.append(el("p", "jn-mem-kicker", T("MEMORY BOOK", "အမှတ်တရ စာအုပ်")), el("h3", "", p.title), el("p", "", p.text));
      if (album.momentDate) pg.append(el("small", "", formatDateLabel(album.momentDate)));
    } else {
      const item = p.item;
      if (item.mediaType === "video") {
        const v = document.createElement("video");
        v.controls = true; v.playsInline = true;
        v.src = item.contentUrl || item.legacyContentUrl || "";
        pg.append(v);
      } else {
        const im = document.createElement("img");
        im.alt = item.caption || "";
        im.src = item.viewerUrl || item.thumbnailUrl || item.contentUrl || "";
        im.onclick = () => window.JNMemoriesViewer?.open({ items, startIndex: p.idx, album });
        pg.append(im);
      }
      if (item.caption) pg.append(el("p", "", item.caption));
      if (item.photoDate) pg.append(el("small", "", formatDateLabel(item.photoDate)));
    }
    spread.append(pg);
  }
  book.append(spread);

  const controls = el("div", "jn-mem-book-controls");
  const prev = el("button", "jn-mem-btn is-ghost", T("← Previous", "← ယခင်"));
  prev.type = "button"; prev.style.width = "auto"; prev.disabled = ui.bookSpread === 0;
  prev.onclick = () => { ui.bookSpread--; renderStageBody(); };
  const status = el("span", "jn-mem-section-meta", `${ui.bookSpread + 1} / ${maxSpread + 1}`);
  const next = el("button", "jn-mem-btn is-ghost", T("Next →", "နောက် →"));
  next.type = "button"; next.style.width = "auto"; next.disabled = ui.bookSpread >= maxSpread;
  next.onclick = () => { ui.bookSpread++; renderStageBody(); };
  controls.append(prev, status, next);

  if (album.preparation?.activeManifest && typeof window.openMemoryBook === "function") {
    const pdfBtn = el("button", "jn-mem-btn is-primary", T("Open PDF Book", "PDF စာအုပ် ဖွင့်ရန်"));
    pdfBtn.type = "button"; pdfBtn.style.width = "auto";
    pdfBtn.onclick = () => window.openMemoryBook(album);
    controls.append(pdfBtn);
  }
  book.append(controls);
  host.append(book);
}

function renderAlbumDetailView(host){
  const s = store()?.state;
  const targetId = ui.albumId;
  const album = store().getAlbumById(targetId);
  if (!album) {
    const pendingPage = targetId ? s?.albumPages?.get(targetId) : null;
    if (s?.loading || pendingPage?.loading || (!s?.libraryLoaded && !s?.error)) {
      host.append(renderLoadingState());
      return;
    }
    ui.albumId = null;
    renderAlbumsView(host);
    return;
  }
  const page = store().state.albumPages.get(album.id);
  const items = page?.items || [];

  const hero = el("header", "jn-mem-detail-hero");
  const bgUrl = store().getAlbumCoverUrl(album);
  if (bgUrl) {
    const bg = document.createElement("img");
    bg.className = "jn-mem-detail-hero-bg";
    bg.src = bgUrl; bg.alt = "";
    bg.onerror = () => bg.remove();
    hero.append(bg);
  }
  const top = el("div", "jn-mem-detail-top");
  const backBtn = el("button", "jn-mem-btn is-ghost");
  backBtn.type = "button";
  backBtn.style.width = "auto";
  backBtn.style.color = "#F6F0E4";
  backBtn.append(svg("back"), el("span", "", T("All albums", "အယ်လ်ဘမ်များ")));
  backBtn.onclick = () => {
    ui.albumId = null;
    ui.tab = "albums";
    syncUrl();
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const rightTop = el("div", "");
  rightTop.style.cssText = "display:flex;gap:8px;align-items:center";
  const addBtn = el("button", "jn-mem-btn is-primary");
  addBtn.type = "button";
  addBtn.style.width = "auto";
  addBtn.append(svg("plus"), el("span", "", T("Add Photos", "ဓာတ်ပုံ ထည့်ရန်")));
  addBtn.onclick = () => triggerAddMemory(album.id);

  const menu = el("details", "jn-mem-actions-menu");
  const sum = el("summary");
  sum.setAttribute("aria-label", T("Album actions", "အယ်လ်ဘမ် ရွေးချယ်စရာ"));
  sum.append(svg("more"));
  const pop = el("div", "jn-mem-actions-popover");
  const editItem = el("button", "", T("Edit album details", "အယ်လ်ဘမ် ပြင်ရန်"));
  editItem.type = "button";
  editItem.onclick = () => { menu.open = false; window.showAlbumEditor?.(album); };
  pop.append(editItem);
  if (typeof window.showAlbumEditor === "function") {
    const refreshItem = el("button", "", T("Refresh album", "ပြန်လည်ဖတ်ရန်"));
    refreshItem.type = "button";
    refreshItem.onclick = () => { menu.open = false; void store().loadAlbum(album.id, { fresh: true }).then(() => renderStageBody()); };
    pop.append(refreshItem);
  }
  menu.append(sum, pop);
  rightTop.append(addBtn, menu);
  top.append(backBtn, rightTop);

  const info = el("div", "jn-mem-detail-info");
  info.append(el("h2", "", album.name));
  if (album.aboutNotes || album.story) info.append(el("p", "", album.aboutNotes || album.story));
  const totalPhotos = Number(album.photoCount ?? items.filter(x => x.mediaType === "image").length);
  const totalVideos = Number(album.videoCount ?? items.filter(x => x.mediaType === "video").length);
  const stats = el("div", "jn-mem-detail-stats");
  stats.textContent = [
    album.momentDate ? formatDateLabel(album.momentDate) : "",
    `${totalPhotos} ${T(totalPhotos === 1 ? "photo" : "photos", "ပုံ")}`,
    totalVideos > 0 ? `${totalVideos} ${T(totalVideos === 1 ? "video" : "videos", "ဗီဒီယို")}` : "",
    album.location || ""
  ].filter(Boolean).join(" · ");
  info.append(stats);
  hero.append(top, info);
  host.append(hero);

  // 3 Presentation Modes bar
  const modeBar = el("div", "jn-mem-mode-bar");
  const group = el("div", "jn-mem-mode-group");
  group.setAttribute("role", "tablist");
  group.setAttribute("aria-label", T("Album presentation mode", "အယ်လ်ဘမ် ပြသမှုပုံစံ"));
  for (const [m, label] of [
    ["classic", T("Classic", "ပုံမှန်")],
    ["editorial", T("Editorial", "မဂ္ဂဇင်း")],
    ["book", T("Memory Book", "စာအုပ်")]
  ]) {
    const b = el("button", "jn-mem-mode-btn" + (ui.albumMode === m ? " is-active" : ""), label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(ui.albumMode === m));
    b.onclick = () => {
      ui.albumMode = m;
      renderStageBody();
    };
    group.append(b);
  }
  modeBar.append(group);
  if (page?.loaded) {
    modeBar.append(el("span", "jn-mem-section-meta", `${items.length} / ${page.total}`));
  }
  host.append(modeBar);

  if (!page) {
    host.append(renderLoadingState());
    void store()?.loadAlbum(album.id, { offset: 0, limit: 60, fresh: false }).finally(() => {
      if (ui.albumId === album.id) render();
    });
    return;
  }
  if (page.loading && !items.length) {
    host.append(renderLoadingState());
    return;
  }
  if (page.error && !items.length) {
    host.append(renderErrorState(page.error, () => {
      void store().loadAlbum(album.id, { fresh: true }).then(() => renderStageBody()).catch(() => renderStageBody());
    }));
    return;
  }
  if (!items.length) {
    const empty = el("div", "jn-mem-empty");
    empty.append(el("strong", "", T("This album is empty", "ဤအယ်လ်ဘမ်တွင် ဓာတ်ပုံ မရှိသေးပါ")), el("p", "", T("Add photos or videos to bring this chapter to life.", "ဤအယ်လ်ဘမ်အတွက် ဓာတ်ပုံ သို့မဟုတ် ဗီဒီယိုများ ထည့်ပါ။")));
    const cta = el("button", "jn-mem-btn is-primary", T("Add Photos", "ဓာတ်ပုံ ထည့်ရန်"));
    cta.type = "button";
    cta.onclick = () => triggerAddMemory(album.id);
    empty.append(cta);
    host.append(empty);
    return;
  }

  if (ui.albumMode === "editorial") renderEditorialMode(host, items, album);
  else if (ui.albumMode === "book") renderBookMode(host, items, album);
  else {
    const sorted = [...items].sort((a, b) => {
      if (a.photoDate && b.photoDate && a.photoDate !== b.photoDate) return b.photoDate.localeCompare(a.photoDate);
      if (a.photoDate && !b.photoDate) return -1;
      if (!a.photoDate && b.photoDate) return 1;
      return 0;
    });
    const grid = el("div", "jn-mem-album-photos");
    sorted.forEach((p, i) => grid.append(createMediaTile(p, sorted, i, album, { albumOverlay: true })));
    host.append(grid);
    // Gently backfill missing V2 EXIF/location metadata (2 concurrent, once per photo, saved in D1).
    const missing = sorted.filter(p => p.storageAdapter === "v2" && (!p.photoDate || !p.photoLocation));
    if (missing.length && store()?.fetchPhotoMetadata) {
      const myAlbum = album.id;
      let cursor = 0;
      const runWorker = async () => {
        while (cursor < missing.length && ui.albumId === myAlbum) {
          const item = missing[cursor++];
          const meta = await store().fetchPhotoMetadata(item);
          if (meta && ui.albumId === myAlbum && (meta.photoDate || meta.placeName)) {
            const tile = grid.children[sorted.indexOf(item)];
            const oldOv = tile?.querySelector(".jn-mem-photo-overlay");
            if (oldOv) oldOv.replaceWith(buildPhotoOverlay(item));
          }
        }
      };
      void runWorker();
      void runWorker();
    }
  }

  if (page.nextOffset !== null) {
    const moreWrap = el("div", "jn-mem-load-more");
    const moreBtn = el("button", "jn-mem-btn", T("Load more photos", "နောက်ထပ် ဓာတ်ပုံများ ကြည့်ရန်"));
    moreBtn.type = "button";
    moreBtn.style.width = "auto";
    moreBtn.onclick = async () => {
      moreBtn.disabled = true;
      await store().loadAlbum(album.id, { offset: page.nextOffset, limit: 48 });
      renderStageBody();
    };
    moreWrap.append(moreBtn);
    host.append(moreWrap);
  }
}

function renderStageBody(){
  if (!ui.stage) return;
  ui.stage.replaceChildren();
  const s = store()?.state;
  if (!s) return;
  if (s.loading && !s.libraryLoaded) {
    ui.stage.append(renderLoadingState());
    return;
  }
  if (s.error && !s.libraryLoaded) {
    ui.stage.append(renderErrorState(s.error, () => {
      void store().loadOverview({ fresh: true }).then(() => render()).catch(() => render());
    }));
    return;
  }
  if (ui.albumId) renderAlbumDetailView(ui.stage);
  else if (ui.tab === "albums") renderAlbumsView(ui.stage);
  else if (ui.tab === "timeline") renderTimelineView(ui.stage);
  else renderLibraryView(ui.stage);
}

function render(){
  if (!ui.mounted || !ui.root) return;
  renderNav();
  const toolbarHost = ui.root.querySelector(".jn-mem-toolbar-host");
  if (toolbarHost) {
    toolbarHost.replaceChildren();
    if (!ui.albumId) toolbarHost.append(renderToolbar());
  }
  renderStageBody();
}

function ensureMounted(){
  const page = pageEl();
  if (!page || ui.mounted) return;
  let root = document.getElementById("jnMemoriesV2Root");
  if (!root) {
    root = el("div");
    root.id = "jnMemoriesV2Root";
    page.prepend(root);
  }
  const nav = el("aside", "jn-mem-nav");
  const main = el("div", "jn-mem-stage");
  const toolbarHost = el("div", "jn-mem-toolbar-host");
  const stage = el("div", "jn-mem-stage");
  main.append(toolbarHost, stage);
  root.replaceChildren(nav, main);
  ui.root = root;
  ui.nav = nav;
  ui.stage = stage;
  ui.mounted = true;
  page.classList.add("jn-mem-v2-mounted");
}

function showMemoriesPageShell(){
  window.JoyfulnestRooms?.hide?.();
  for (const id of ["publicContent", "loginPage", "dashboard", "familyHubPage", "familyFinancePage", "familySettingsPage"]) {
    const node = document.getElementById(id);
    if (node) node.hidden = true;
  }
  const page = pageEl();
  if (page) page.hidden = false;
  // Never inherit Home iframe's body overflow:hidden lock on mobile Safari.
  document.body.style.overflow = "";
  document.documentElement.style.overflow = "";
  window.JoyfulnestSpace?.apply?.();
}

async function openAlbum(albumId, { photoId = null, mode = null, replace = false } = {}){
  const user = window.currentJoyfulnestUser;
  if (!user || user.role === "guest") return;
  ensureMounted();
  showMemoriesPageShell();
  ui.albumId = albumId;
  ui.tab = "albums";
  ui.bookSpread = 0;
  if (mode && ["classic", "editorial", "book"].includes(mode)) ui.albumMode = mode;
  syncUrl(replace);
  render();
  try {
    await Promise.allSettled([
      store().loadOverview({ fresh: false }),
      store().loadAlbum(albumId, { offset: 0, limit: 48, fresh: false })
    ]);
    if (ui.albumId !== albumId) return;
    const page = store().state.albumPages.get(albumId);
    store().saveContinue(albumId, photoId);
    render();
    if (photoId && page?.items?.length) {
      const idx = page.items.findIndex(x => x.id === photoId);
      if (idx >= 0) {
        window.JNMemoriesViewer?.open({
          items: page.items,
          startIndex: idx,
          album: store().getAlbumById(albumId)
        });
      }
    }
  } finally {
    if (ui.albumId === albumId) render();
  }
}

async function open(target = {}){
  const user = window.currentJoyfulnestUser;
  if (!user || user.role === "guest") return;
  ensureMounted();
  showMemoriesPageShell();
  if (target.albumId) {
    return openAlbum(target.albumId, { photoId: target.photoId || null, mode: target.mode || null, replace: !!target.restore });
  }
  ui.albumId = null;
  if (target.tab === "all") ui.tab = "library";
  else if (["library", "albums", "timeline"].includes(target.tab)) ui.tab = target.tab;
  else if (target.tab === "videos") { ui.tab = "library"; ui.mediaType = "video"; }
  else ui.tab = "library";
  if (target.year) ui.year = target.year;
  if (!target.restore) syncUrl();
  render();
  try {
    await store().loadOverview({ fresh: !!target.fresh });
  } catch {}
  render();
}

function handleHash(){
  const h = location.hash || "";
  if (!h.startsWith("#family/memories")) return false;
  const albumMatch = h.match(/^#family\/memories\/album\/([^/?#]+)/);
  if (albumMatch) {
    void openAlbum(decodeURIComponent(albumMatch[1]), { replace: true });
    return true;
  }
  const seg = h.replace("#family/memories", "").replace(/^\//, "");
  const tab = ["library", "albums", "timeline"].includes(seg) ? seg : "library";
  void open({ tab, restore: true });
  return true;
}

window.JNMemoriesApp = {
  open,
  openAlbum,
  refresh: async ({ albumId = null } = {}) => {
    const targetAlbumId = albumId || ui.albumId;
    try {
      const jobs = [store()?.loadOverview({ fresh: true })];
      if (targetAlbumId) jobs.push(store()?.loadAlbum(targetAlbumId, { offset: 0, limit: 48, fresh: true }));
      await Promise.allSettled(jobs);
    } finally {
      render();
    }
  },
  handleHash
};

// Re-render labels cleanly when language or theme changes without refetching data.
const docObs = new MutationObserver(() => {
  if (ui.mounted && pageEl() && !pageEl().hidden) render();
});
docObs.observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-theme"] });

window.addEventListener("popstate", () => {
  if (location.hash.startsWith("#family/memories")) handleHash();
});
window.addEventListener("jn-session-change", () => {
  ui.albumId = null;
  ui.search = "";
  ui.year = "all";
  ui.mediaType = "all";
  window.JNMemoriesViewer?.close?.();
  if (ui.mounted && ui.stage) ui.stage.replaceChildren();
});
window.addEventListener("jn-session-expired", () => {
  ui.albumId = null;
  window.JNMemoriesViewer?.close?.();
  if (ui.mounted && ui.stage) ui.stage.replaceChildren();
});
})();
