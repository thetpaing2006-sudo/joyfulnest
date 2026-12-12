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

  async function request(path, options) {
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
    if (!response.ok) {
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
    normalizePhoto,
    normalizeFamilyMember,
    normalizeFamilyHubPost,
    normalizeAlbum,
    getCurrentUser: options => request("/auth/me", options),
    getFamilyHome: date => request("/family/home?date="+encodeURIComponent(date)),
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
      const photos=[];let offset=0;
      do {
        const result=await request("/memories"+(offset?"?offset="+offset:"")+(fresh?(offset?"&":"?")+"fresh=1":""));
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
