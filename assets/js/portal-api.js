(function (root) {
  "use strict";

  const API_ROOT = "/api";

  class JoyfulnestApiError extends Error {
    constructor(message, status, payload) {
      super(message || "Joyfulnest request failed.");
      this.name = "JoyfulnestApiError";
      this.status = status || 0;
      this.payload = payload || null;
    }
  }

  let sessionExpired = false;

  function expireSession() {
    if (sessionExpired) return;
    sessionExpired = true;
    root.dispatchEvent(new Event("jn-session-expired"));
    root.location.replace("/");
  }

  const pendingReads = new Map();
  let readGeneration = 0;
  let sessionGeneration = 0;

  function invalidateSessionContext(){
    sessionGeneration++;
    invalidatePendingReads();
  }

  function invalidatePendingReads() {
    readGeneration++;
    pendingReads.clear();
  }

  if (typeof root.addEventListener === "function") {
    root.addEventListener("jn-session-change", invalidateSessionContext);
    root.addEventListener("jn-session-expired", invalidateSessionContext);
  }

  async function request(path, options) {
    const config = options || {};
    const method = String(config.method || "GET").toUpperCase();

    const presenceOnly =
      method === "POST" &&
      (
        (path === "/family/presence" &&
         typeof config.body?.active === "boolean" &&
         Object.keys(config.body).length === 1) ||
        (path === "/family/appearance" &&
         config.body?.action === "presence" &&
         Object.keys(config.body).length === 1)
      );

    if (presenceOnly) {
      return executeRequest(path, options);
    }

    if (method !== "GET") {
      invalidatePendingReads();
      try {
        return await executeRequest(path, options);
      } finally {
        invalidatePendingReads();
      }
    }

    const user = root.currentJoyfulnestUser;
    const allowed =
      path === "/family/members" ||
      path === "/memory-albums" ||
      path === "/memories" ||
      /^[/]memories[?]offset=[0-9]+$/.test(path) ||
      /^[/]family[/]home[?]date=[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(path);

    const eligible =
      !sessionExpired &&
      user?.id &&
      user?.familyId &&
      allowed &&
      !config.signal &&
      !config.headers &&
      !config.body &&
      Object.keys(config).every(key => key === "method");

    if (!eligible) return executeRequest(path, options);

    const generation = readGeneration;
    const userId = user.id;
    const familyId = user.familyId;
    const role = user.role;
    const key = JSON.stringify([
      generation, userId, familyId, role, path
    ]);

    let pending = pendingReads.get(key);

    if (!pending) {
      pending = executeRequest(path, options);
      pendingReads.set(key, pending);
    }

    try {
      const payload = await pending;
      const current = root.currentJoyfulnestUser;

      if (
        sessionExpired ||
        generation !== readGeneration ||
        current?.id !== userId ||
        current?.familyId !== familyId ||
        current?.role !== role
      ) {
        throw new JoyfulnestApiError(
          "Request context changed.", 409, null
        );
      }

      return payload == null
        ? payload
        : JSON.parse(JSON.stringify(payload));
    } finally {
      if (pendingReads.get(key) === pending) {
        pendingReads.delete(key);
      }
    }
  }

  async function executeRequest(path, options) {
    if (sessionExpired) {
      throw new JoyfulnestApiError(
        "Please sign in again.", 401, null
      );
    }

    const requestUser = root.currentJoyfulnestUser;
    const requestUserId = requestUser?.id;
    const requestFamily = requestUser?.familyId;
    const requestRole = requestUser?.role;
    const requestSessionGeneration = sessionGeneration;
    const protectedRequest =
      !path.startsWith("/auth/") ||
      path === "/auth/me" ||
      path.startsWith("/auth/notifications") ||
      path.startsWith("/auth/invitation-inbox");

    const config = options || {};
    const headers = new Headers(config.headers || {});
    let body = config.body;
    if (body && typeof body === "object" && !(body instanceof FormData) &&
        !(body instanceof Blob) && !(body instanceof ArrayBuffer)) {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(body);
    }
    const response = await fetch(API_ROOT + path, {
      method: config.method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers,
      body,
      signal: config.signal
    });
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : null;
    if (
      protectedRequest &&
      requestUserId &&
      (
        sessionExpired ||
        requestSessionGeneration !== sessionGeneration ||
        root.currentJoyfulnestUser?.id !== requestUserId ||
        root.currentJoyfulnestUser?.familyId !== requestFamily ||
        root.currentJoyfulnestUser?.role !== requestRole
      )
    ) {
      throw new JoyfulnestApiError(
        "Request context changed.", 409, null
      );
    }
    if (!response.ok) {
      if (
        response.status === 401 &&
        protectedRequest &&
        requestUserId &&
        requestSessionGeneration === sessionGeneration &&
        root.currentJoyfulnestUser?.id === requestUserId &&
        root.currentJoyfulnestUser?.familyId === requestFamily &&
        root.currentJoyfulnestUser?.role === requestRole
      ) {
        expireSession();
      }
      throw new JoyfulnestApiError(
        payload && payload.error ? payload.error : "Joyfulnest request failed (" + response.status + ").",
        response.status,
        payload
      );
    }
    return payload;
  }

  function normalizePhoto(photo) {
    const item = photo || {};
    return {
      ...item,
      id: String(item.id || ""),
      albumId: item.albumId || null,
      fileName: item.fileName || "",
      caption: item.caption || "",
      photoDate: item.photoDate || null,
      createdAt: item.createdAt || null,
      mimeType: item.mimeType || "",
      mediaType: item.mediaType || (String(item.mimeType || "").startsWith("video/") ? "video" : "image"),
      contentUrl: item.contentUrl || item.legacyContentUrl || "",
      thumbnailUrl: item.thumbnailUrl || item.legacyThumbnailUrl || item.contentUrl || "",
      viewerUrl: item.viewerUrl || item.contentUrl || "",
      isVideo: item.mediaType === "video" || String(item.mimeType || "").startsWith("video/")
    };
  }

  function normalizeFamilyMember(member) {
    const item = member || {};
    const displayName = item.displayName || item.name || "Family member";
    const initials = displayName.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
    return {
      ...item,
      id: String(item.id || ""),
      name: displayName,
      displayName,
      role: item.role || "member",
      status: item.status || "active",
      initials
    };
  }

  function normalizeFamilyHubPost(post) {
    const item = post || {};
    return {
      ...item,
      id: String(item.id || ""),
      body: String(item.body || ""),
      authorId: String(item.authorId || ""),
      authorName: String(item.authorName || "Family member"),
      createdAt: item.createdAt || null,
      updatedAt: item.updatedAt || null
    };
  }

  function normalizeAlbum(album, photos) {
    const item = album || {};
    const albumPhotos = (photos || []).filter(photo => photo.albumId === item.id).map(normalizePhoto);
    return {
      ...item,
      id: String(item.id || ""),
      title: item.name || "",
      name: item.name || "",
      year: item.momentDate ? String(item.momentDate).slice(0, 4) : "",
      momentDate: item.momentDate || null,
      dateLabel: item.momentDate || "",
      location: item.location || "",
      story: item.story || item.aboutNotes || item.description || "",
      aboutNotes: item.aboutNotes || item.story || "",
      photoCount: albumPhotos.length,
      photos: albumPhotos,
      bookStyle: item.bookStyle || "classic",
      bookConfig: item.bookConfig || null,
      preparation: item.preparation || null,
      createdAt: item.createdAt || null,
      updatedAt: item.updatedAt || null
    };
  }

  const api = {
    request,
    expireSession,
    normalizePhoto,
    normalizeFamilyMember,
    normalizeFamilyHubPost,
    normalizeAlbum,
    getCurrentUser: options => request("/auth/me", options),
    getFamilyHome: (date,{memoryFrame=false}={}) => request("/family/home?date="+encodeURIComponent(date)+(memoryFrame?"&frame=2":"")),
    getMemoryFrame: date => request("/family/home?date="+encodeURIComponent(date)+"&frame=2&frameOnly=1"),
    listFamilyMembers: async () => {
      const result = await request("/family/members");
      return (result.members || []).map(normalizeFamilyMember);
    },
    listFamilyHubPosts: async (postId,signal) => {
      const result = await request("/family/hub/posts"+(postId?"?postId="+encodeURIComponent(postId):""),{signal});
      return (result.posts || []).map(normalizeFamilyHubPost);
    },
    createFamilyHubPost: (body,audience="family") => request("/family/hub/posts", {
      method: "POST",
      body: { body: String(body || "").trim(), audience }
    }),
    login: credentials => request("/auth/login", { method: "POST", body: credentials }),
    logout: () => request("/auth/logout", { method: "POST" }),
    listMemories: async ({fresh=false}={}) => {
      const user=root.currentJoyfulnestUser;
      const userId=user?.id;
      const familyId=user?.familyId;
      const role=user?.role;
      const generation=readGeneration;

      function verifyMemoryContext(){
        const current=root.currentJoyfulnestUser;
        if(sessionExpired ||
           generation!==readGeneration ||
           current?.id!==userId ||
           current?.familyId!==familyId ||
           current?.role!==role){
          throw new JoyfulnestApiError(
            "Request context changed.",409,null
          );
        }
      }

      const photos=[];let offset=0;
      do {
        verifyMemoryContext();
        const result=await request("/memories"+(offset?"?offset="+offset:"")+(fresh?(offset?"&":"?")+"fresh=1":""));
        verifyMemoryContext();
        photos.push(...(result.memories||[]).map(normalizePhoto));
        offset=Number.isSafeInteger(result.nextOffset)&&result.nextOffset>offset?result.nextOffset:null;
      } while(offset!==null);
      return [...new Map(photos.map(photo=>[photo.id,photo])).values()];
    },
    listAlbums: async (photos) => {
      const result = await request("/memory-albums");
      return (result.albums || []).map(album => normalizeAlbum(album, photos || []));
    },
    createAlbum: data => request("/memory-albums", {
      method: "POST",
      body: {
        name: data.name,
        momentDate: data.momentDate,
        location: data.location || "",
        aboutNotes: data.story || "",
        bookStyle: data.bookStyle || "classic"
      }
    }),
    updateAlbum: (id, data) => request("/memory-albums/" + encodeURIComponent(id), {
      method: "PATCH",
      body: {
        ...(Object.prototype.hasOwnProperty.call(data, "name") ? { name: data.name } : {}),
        ...(Object.prototype.hasOwnProperty.call(data, "momentDate") ? { momentDate: data.momentDate } : {}),
        ...(Object.prototype.hasOwnProperty.call(data, "location") ? { location: data.location } : {}),
        ...(Object.prototype.hasOwnProperty.call(data, "story") ? { aboutNotes: data.story } : {})
      }
    }),
    deleteAlbum: id => request("/memory-albums/" + encodeURIComponent(id), { method: "DELETE" }),
    updateMemory: (id, data) => request("/memories/" + encodeURIComponent(id), { method: "PATCH", body: data }),
    deleteMemory: id => request("/memories/" + encodeURIComponent(id), { method: "DELETE" }),
    getDriveStatus: () => request("/drive/status"),
    getDriveAuthorization: () => request("/drive/connect")
  };

  root.JoyfulnestAPI = Object.freeze(api);
  root.JoyfulnestApiError = JoyfulnestApiError;
})(window);
