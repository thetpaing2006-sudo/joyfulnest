import {
  planIntelligentMemoryBook,
  getMemoryBookV3Theme,
  getMemoryBookV3Fonts,
  MEMORY_BOOK_V3_PAGE
} from "./layout-engine.js";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const albumId = params.get("album");
const state = { pages: [], currentPage: 0, photos: [], urls: [], theme: "linen", font: "JNStudioMasterpiece", language: "my" };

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
    caption: item.caption || sessionStorage.getItem("jn-v3-ai-caption:" + albumId + ":" + item.id) || "",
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
  state.font = fonts[0]?.family || "sans-serif";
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
  const image = document.createElement("img");
  image.src = photo.url;
  image.alt = placement.captionText || "Family memory";
  image.style.objectFit = geometry.fit === "cover" ? "cover" : "contain";
  image.style.objectPosition = geometry.objectPosition || "50% 50%";
  box.append(image);
  return box;
}
function makeCaption(placement) {
  if (!placement.caption || !placement.captionText) return null;
  const caption = document.createElement("p");
  caption.className = "caption";
  caption.textContent = placement.captionText;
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
    const caption = makeCaption(placement);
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
}
async function generateAICaptions() {
  const button = $("generate-captions");
  const candidates = state.photos.filter(photo => !String(photo.caption || "").trim()).slice(0, 20);
  if (!candidates.length) {
    setStatus("All preview photos already have captions. No AI request was made.");
    button.disabled = true;
    return;
  }
  if (!sessionStorage.getItem("jn-v3-ai-privacy-notice")) {
    const accepted = window.confirm(
      "AI caption testing sends each selected private photo to Cloudflare Workers AI for processing. Captions are shown only in this Preview session and are not saved to Google Drive or your family album. This experiment is limited to 20 photos per UTC day on a best-effort Preview guard. Workers AI usage counts toward your Cloudflare allowance; paid-plan overage may be billable. Continue?"
    );
    if (!accepted) return;
    sessionStorage.setItem("jn-v3-ai-privacy-notice", "1");
  }
  button.disabled = true;
  const originalLabel = "✨ Generate sample captions · up to 20";
  let completed = 0;
  let failed = 0;
  let limitReached = false;
  const errors = [];
  for (let i = 0; i < candidates.length; i++) {
    const photo = candidates[i];
    setStatus("AI caption test: " + (i + 1) + " of " + candidates.length + " photos…");
    try {
      const response = await fetch("/api/memory-book-v3/ai-caption", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ albumId, mediaId: photo.id, language: state.language })
      });
      const rawBody = await response.text();
      let result = {};
      try { result = rawBody ? JSON.parse(rawBody) : {}; }
      catch { result = { error: rawBody.slice(0, 500) || "The server returned a non-JSON response." }; }
      if (!response.ok) {
        const message = String(result.error || result.message || "Caption generation failed.");
        errors.push("Photo " + (i + 1) + " · HTTP " + response.status + ": " + message);
        failed++;
        if (response.status === 429) {
          limitReached = true;
          break;
        }
        // Stop immediately on an inference/server failure to avoid wasting
        // additional Workers AI usage while the model endpoint is unhealthy.
        if (response.status >= 500) {
          errors.push("Stopped remaining photo requests after the first server-side AI error to protect your usage.");
          break;
        }
        if (failed >= 3) break;
        continue;
      }
      photo.caption = String(result.caption || "").trim();
      if (!photo.caption) throw new Error("HTTP " + response.status + ": The AI returned an empty caption.");
      photo.captionSource = "ai-preview";
      sessionStorage.setItem("jn-v3-ai-caption:" + albumId + ":" + photo.id, photo.caption);
      completed++;
    } catch (error) {
      failed++;
      const message = error?.message || String(error);
      errors.push("Photo " + (i + 1) + ": " + message);
      console.warn("V3 preview caption failed for one photo", { photoId: photo.id, message });
      if (failed >= 3) break;
    }
  }
  const plan = planIntelligentMemoryBook(state.photos);
  state.pages = plan.pages;
  state.currentPage = 0;
  renderCurrentPage();

  if (completed && !failed) {
    button.textContent = "Captions generated in this preview";
    button.disabled = true;
    setStatus(completed + " AI caption(s) generated for preview only. Nothing was saved to Google Drive or the family album.");
    return;
  }

  button.textContent = originalLabel;
  button.disabled = limitReached;
  let summary = completed + " AI caption(s) generated for preview only. " + failed + " photo(s) failed.";
  if (limitReached) summary += " Today's Preview test limit has been reached; no more requests were sent.";
  summary += "\n\nError details:\n" + (errors.length ? errors.join("\n") : "No detailed error was returned.");
  summary += "\n\nFailed attempts may still count toward today's Preview test limit. Nothing was saved to Google Drive or the family album.";
  setStatus(summary, failed > 0);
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
    const plan = planIntelligentMemoryBook(loaded);
    state.pages = plan.pages;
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
$("generate-captions").addEventListener("click", generateAICaptions);
window.addEventListener("pagehide", () => state.urls.forEach(url => URL.revokeObjectURL(url)));
initialize();
