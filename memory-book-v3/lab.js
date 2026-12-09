import {
  planIntelligentMemoryBook,
  getMemoryBookV3Theme,
  getMemoryBookV3Fonts,
  MEMORY_BOOK_V3_PAGE
} from "./layout-engine.js";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const albumId = params.get("album");
const state = { pages: [], currentPage: 0, photos: [], urls: [], theme: "linen", font: "JNNotoSansMyanmar", language: "my", selectedPhotoId: "" };

function setStatus(message, error = false) {
  $("status").textContent = message;
  $("status").classList.toggle("error", error);
}
function supportedMedia(item) {
  const type = String(item.mediaType || "").toLowerCase();
  const mime = String(item.mimeType || "").toLowerCase();
  return type === "image" || mime.startsWith("image/") ||
    (type === "video" && Boolean(item.hasThumbnail));
}
async function detectFocalPoint(image) {
  if ("FaceDetector" in window) {
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 8 });
      const faces = await detector.detect(image);
      if (faces.length) {
        const weighted = faces.map(face => { const b = face.boundingBox; const area = Math.max(1, b.width * b.height); return { x: (b.x + b.width / 2) / image.naturalWidth, y: (b.y + b.height / 2) / image.naturalHeight, weight: area }; });
        const total = weighted.reduce((sum, face) => sum + face.weight, 0);
        return { x: weighted.reduce((sum, face) => sum + face.x * face.weight, 0) / total, y: weighted.reduce((sum, face) => sum + face.y * face.weight, 0) / total };
      }
    } catch { /* Safe center crop fallback. */ }
  }
  return { x: 0.5, y: 0.5 };
}
async function loadPhoto(item, index) {
  const base = "/api/memories/" + encodeURIComponent(item.id);
  let response = await fetch(base + "/thumbnail", {
    credentials: "same-origin", cache: "no-store", headers: { Accept: "image/*" }
  });
  if (!response.ok && String(item.mediaType || "").toLowerCase() !== "video") {
    response = await fetch(base + "/content", {
      credentials: "same-origin", cache: "no-store", headers: { Accept: "image/*" }
    });
  }
  if (!response.ok) throw new Error("A private album image could not be read (" + response.status + ").");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) throw new Error("The album item did not return a supported image.");
  const url = URL.createObjectURL(blob);
  state.urls.push(url);
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  const focalPoint = await detectFocalPoint(image);
  return {
    id: item.id,
    width: image.naturalWidth || 1,
    height: image.naturalHeight || 1,
    focalX: focalPoint.x,
    focalY: focalPoint.y,
    caption: item.caption || sessionStorage.getItem("jn-v3-caption-draft:" + albumId + ":" + item.id) || "",
    photoDate: item.photoDate || "",
    order: index,
    url,
    image
  };
}
function updateFontOptions() {
  const fonts = getMemoryBookV3Fonts(state.language);
  const select = $("font");
  select.replaceChildren();
  for (const font of fonts) {
    const option = document.createElement("option");
    option.value = font.family;
    option.textContent = font.label;
    select.append(option);
  }
  const preferredFont = state.language === "en" ? "DM Serif Display" : "JNNotoSansMyanmar";
  state.font = fonts.find(font => font.family === preferredFont)?.family || fonts[0]?.family || "sans-serif";
  select.value = state.font;
  applyFont();
}
async function applyFont() {
  const font = getMemoryBookV3Fonts(state.language).find(item => item.family === state.font);
  try {
    if (font?.src && "FontFace" in window) {
      const face = new FontFace(font.family, 'url("' + font.src + '")');
      await face.load();
      document.fonts.add(face);
    }
    document.documentElement.style.setProperty("--book-font", '"' + state.font.replace(/["\\]/g, "") + '", "Noto Sans Myanmar", sans-serif');
    renderCurrentPage();
  } catch (error) {
    setStatus("The selected font could not be loaded. Please choose another font.", true);
  }
}
function applyTheme() {
  const theme = getMemoryBookV3Theme(state.theme);
  const root = document.documentElement;
  root.style.setProperty("--paper", theme.paper);
  root.style.setProperty("--ink", theme.ink);
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--muted", theme.muted);
  document.body.dataset.texture = theme.texture;
  renderCurrentPage();
}
function makePhotoCard(placement, photo) {
  const box = document.createElement("figure");
  box.className = "photo-slot";
  const geometry = placement.box;
  box.style.left = (geometry.x / MEMORY_BOOK_V3_PAGE.width * 100) + "%";
  box.style.top = (geometry.y / MEMORY_BOOK_V3_PAGE.height * 100) + "%";
  box.style.width = (geometry.width / MEMORY_BOOK_V3_PAGE.width * 100) + "%";
  box.style.height = (geometry.height / MEMORY_BOOK_V3_PAGE.height * 100) + "%";
  box.dataset.frame = geometry.frameStyle || "gallery";
  box.style.setProperty("--photo-tilt", (geometry.rotation || 0) + "deg");
  box.dataset.photoId = photo.id;
  box.tabIndex = 0;
  box.setAttribute("role", "button");
  box.setAttribute("aria-label", "Edit caption for this photo");
  box.addEventListener("click", () => selectCaptionPhoto(photo.id));
  box.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); selectCaptionPhoto(photo.id); } });
  if (state.selectedPhotoId === photo.id) box.classList.add("is-selected");
  const image = document.createElement("img");
  image.src = photo.url;
  image.alt = photo.caption || "Family memory";
  image.style.objectFit = geometry.fit === "cover" ? "cover" : "contain";
  image.style.objectPosition = geometry.objectPosition || "50% 50%";
  box.append(image);
  return box;
}
function makeCaption(placement, photo) {
  const text = String(photo?.caption || "").trim();
  if (!placement.caption || !text) return null;
  const caption = document.createElement("p");
  caption.className = "caption sticky-note";
  caption.dataset.photoId = placement.photoId;
  caption.textContent = text;
  const tilt = [...String(placement.photoId || "")].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3 - 1;
  caption.style.setProperty("--note-tilt", (tilt * 0.7) + "deg");
  caption.style.left = (placement.caption.x / MEMORY_BOOK_V3_PAGE.width * 100) + "%";
  caption.style.top = (placement.caption.y / MEMORY_BOOK_V3_PAGE.height * 100) + "%";
  caption.style.width = (placement.caption.width / MEMORY_BOOK_V3_PAGE.width * 100) + "%";
  caption.style.height = (placement.caption.height / MEMORY_BOOK_V3_PAGE.height * 100) + "%";
  return caption;
}
function renderCurrentPage() {
  const stage = $("book-stage");
  const page = state.pages[state.currentPage];
  if (!page) return;
  const sheet = document.createElement("article");
  sheet.className = "book-page layout-" + page.family;
  sheet.dataset.layout = page.layout;
  const folio = document.createElement("div");
  folio.className = "folio";
  folio.textContent = String(state.currentPage + 1).padStart(2, "0") + " / " + String(state.pages.length).padStart(2, "0");
  sheet.append(folio);
  for (const placement of page.placements) {
    const photo = state.photos.find(item => item.id === placement.photoId);
    if (photo) sheet.append(makePhotoCard(placement, photo));
    const caption = makeCaption(placement, photo);
    if (caption) sheet.append(caption);
  }
  const ornament = document.createElement("div");
  ornament.className = "page-ornament";
  ornament.textContent = "✦";
  sheet.append(ornament);
  stage.replaceChildren(sheet);
  $("page-label").textContent = "Page " + (state.currentPage + 1) + " of " + state.pages.length;
  $("previous").disabled = state.currentPage <= 0;
  $("next").disabled = state.currentPage >= state.pages.length - 1;
  $("page-count").textContent = state.pages.length + " pages";
  sheet.querySelectorAll(".photo-slot").forEach(slot => slot.classList.toggle("is-selected", slot.dataset.photoId === state.selectedPhotoId));
}
function refreshCaptionEditor() {
  const select = $("caption-photo");
  if (!select) return;
  const previous = state.selectedPhotoId;
  select.replaceChildren();
  state.photos.forEach((photo, index) => {
    const option = document.createElement("option");
    option.value = photo.id;
    option.textContent = "Photo " + (index + 1) + (photo.caption ? " · caption added" : " · no caption");
    select.append(option);
  });
  if (!state.photos.some(photo => photo.id === previous)) state.selectedPhotoId = state.photos[0]?.id || "";
  select.value = state.selectedPhotoId;
  const photo = state.photos.find(item => item.id === state.selectedPhotoId);
  $("caption-text").value = photo?.caption || "";
  $("caption-length").textContent = String(($("caption-text").value || "").length) + " / 500";
  $("save-caption").disabled = !photo;
}
function selectCaptionPhoto(photoId) {
  state.selectedPhotoId = photoId;
  refreshCaptionEditor();
  renderCurrentPage();
}
function saveCaptionDraft() {
  const photo = state.photos.find(item => item.id === state.selectedPhotoId);
  if (!photo) return;
  const caption = $("caption-text").value.trim().slice(0, 500);
  photo.caption = caption;
  try {
    const key = "jn-v3-caption-draft:" + albumId + ":" + photo.id;
    if (caption) sessionStorage.setItem(key, caption);
    else sessionStorage.removeItem(key);
  } catch (error) {
    setStatus("This browser could not keep the caption draft for this session.", true);
    return;
  }
  refreshCaptionEditor();
  renderCurrentPage();
  setStatus("Caption draft saved in this browser preview only. It has not been written to your family album.");
}
async function initialize() {
  if (!albumId) {
    setStatus("Open this Design Lab from an album so the album is already selected.", true);
    return;
  }
  try {
    setStatus("Reading your album's approved photos and captions…");
    const response = await fetch("/api/memory-albums/" + encodeURIComponent(albumId) + "/v2-source", {
      credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
    });
    const source = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(source.error || "The selected album could not be loaded.");
    if (source.truncated) throw new Error("This album is too large for a complete preview. No partial book was created.");
    const media = (source.media || []).filter(supportedMedia);
    if (!media.length) throw new Error("This album does not contain approved photos or video thumbnails yet.");
    $("album-title").textContent = source.album?.name || "Family Memories";
    $("photo-count").textContent = String(media.length);
    setStatus("Loading private thumbnails to understand each photo's shape…");
    const loaded = [];
    const failures = [];
    for (let i = 0; i < media.length; i += 4) {
      const batch = media.slice(i, i + 4);
      const results = await Promise.all(batch.map((item, j) => loadPhoto(item, i + j).catch(error => {
        failures.push({ id: item.id, error });
        return null;
      })));
      loaded.push(...results.filter(Boolean));
    }
    if (!loaded.length) throw new Error("No album thumbnails could be loaded.");
    state.photos = loaded;
    state.selectedPhotoId = loaded[0]?.id || "";
    refreshCaptionEditor();
    const plan = planIntelligentMemoryBook(loaded);
    state.pages = plan.pages;
    $("open-full-book").disabled = false;
    updateFontOptions();
    applyTheme();
    state.currentPage = 0;
    renderCurrentPage();
    const note = failures.length ? " " + failures.length + " photo(s) could not be previewed." : "";
    setStatus("V3 composed " + loaded.length + " photos into " + plan.pages.length + " pages across " + plan.layoutFamilies.length + " layout families." + note);
  } catch (error) {
    console.error("Memory Book V3 Design Lab failed", error);
    setStatus(error?.message || "The V3 design preview could not be prepared.", true);
    $("book-stage").innerHTML = '<div class="loading">Design preview unavailable</div>';
  }
}
$("previous").addEventListener("click", () => {
  if (state.currentPage > 0) { state.currentPage--; renderCurrentPage(); }
});
$("next").addEventListener("click", () => {
  if (state.currentPage < state.pages.length - 1) { state.currentPage++; renderCurrentPage(); }
});
$("theme").addEventListener("change", event => { state.theme = event.target.value; applyTheme(); });
$("language").addEventListener("change", event => { state.language = event.target.value; updateFontOptions(); });
$("font").addEventListener("change", event => { state.font = event.target.value; applyFont(); });
$("caption-photo").addEventListener("change", event => selectCaptionPhoto(event.target.value));
$("caption-text").addEventListener("input", event => {
  if (event.target.value.length > 500) event.target.value = event.target.value.slice(0, 500);
  $("caption-length").textContent = String(event.target.value.length) + " / 500";
});
$("save-caption").addEventListener("click", saveCaptionDraft);
$("open-full-book").addEventListener("click", () => {
  if (!state.pages.length || !albumId) return;
  try {
    sessionStorage.setItem("jn-v3-book-settings:" + albumId, JSON.stringify({
      theme: state.theme, language: state.language, font: state.font
    }));
  } catch { /* The viewer still opens with its default book style. */ }
  location.assign("/memory-book-v3/viewer.html?album=" + encodeURIComponent(albumId));
});
window.addEventListener("pagehide", () => state.urls.forEach(url => URL.revokeObjectURL(url)));
initialize();
