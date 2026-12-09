import { buildMemoryBookManifestFromAlbum } from "./adapter.js";
import { createMemoryBookDriveAssetLoader, renderMemoryBookPdf, validateMemoryBookPdfBytes, verifyMemoryBookPdfWithPdfJs } from "./renderer.js";

const $ = (selector) => document.querySelector(selector);
const albumSelect = $("#albumSelect");
const languageSelect = $("#languageSelect");
const themeSelect = $("#themeSelect");
const paperSelect = $("#paperSelect");
const generateButton = $("#generateButton");
const statusNode = $("#status");
const previewTitle = $("#previewTitle");
const photoCount = $("#photoCount");
const captionCount = $("#captionCount");
const videoCount = $("#videoCount");
const emptyState = $("#emptyState");
const pageView = $("#pageView");
const pageCanvas = $("#pageCanvas");
const renderOverlay = $("#renderOverlay");
const renderTitle = $("#renderTitle");
const renderStatus = $("#renderStatus");
const progressBar = $("#progressBar");
const previewControls = $("#previewControls");
const pageIndicator = $("#pageIndicator");
const downloadRow = $("#downloadRow");
const downloadPdf = $("#downloadPdf");
const bookSummary = $("#bookSummary");
const bookMeta = $("#bookMeta");

let albums = [];
let currentAlbumSource = null;
let currentRendered = null;
let currentBlobUrl = null;
let pdfDocument = null;
let currentPage = 1;
let pdfjsPromise = null;
let fontPromise = null;

function setStatus(message, isError = false) {
  statusNode.textContent = message;
  statusNode.classList.toggle("error", isError);
}
function getQueryAlbumId() {
  return new URLSearchParams(location.search).get("album") || "";
}
function titleFor(album) {
  return String(album?.name || album?.title || "Family Memories");
}
function setBusy(busy) {
  generateButton.disabled = busy || !albumSelect.value;
  generateButton.innerHTML = busy ? "<span>✦</span> Preparing your book…" : "<span>✦</span> Create my book preview";
}
function loadScript(src, test) {
  if (test()) return Promise.resolve();
  const existing = [...document.scripts].find(script => script.src === src);
  return new Promise((resolve, reject) => {
    const script = existing || document.createElement("script");
    script.async = true;
    script.src = src;
    script.onload = () => test() ? resolve() : reject(new Error("A required PDF component did not initialize."));
    script.onerror = () => reject(new Error("Could not load a PDF component. Check your internet connection and try again."));
    if (!existing) document.head.append(script);
  });
}
async function loadPdfLib() {
  await loadScript("https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js", () => Boolean(window.PDFLib?.PDFDocument));
  return window.PDFLib;
}
async function loadPdfJs() {
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = (async () => {
    await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js", () => Boolean(window.pdfjsLib?.getDocument));
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
    return window.pdfjsLib;
  })().catch(error => { pdfjsPromise = null; throw error; });
  return pdfjsPromise;
}
async function loadMyanmarFont() {
  if (fontPromise) return fontPromise;
  fontPromise = (async () => {
    const face = new FontFace("JNStudioMasterpiece", 'url("/assets/fonts/MasterpieceUniRound/MasterpieceUniRound.ttf")');
    const loaded = await face.load();
    document.fonts.add(loaded);
    await document.fonts.load('500 22px "JNStudioMasterpiece"', "မိသားစုအမှတ်တရများ · Joyfulnest");
    return "JNStudioMasterpiece";
  })().catch(error => { fontPromise = null; throw new Error("Myanmar font could not be loaded: " + (error?.message || "font error")); });
  return fontPromise;
}
function showOverlay(title, message) {
  renderOverlay.hidden = false;
  renderTitle.textContent = title;
  renderStatus.textContent = message;
  progressBar.style.width = "0%";
}
function hideOverlay() { renderOverlay.hidden = true; }
function updateStats(source) {
  const included = (source?.media || []).filter(item => {
    const type = String(item.mediaType || "").toLowerCase();
    const mime = String(item.mimeType || "").toLowerCase();
    return type === "image" || mime.startsWith("image/") || (type === "video" && Boolean(item.hasThumbnail));
  });
  photoCount.textContent = String(included.length);
  captionCount.textContent = String(included.filter(item => String(item.caption || "").trim()).length);
  videoCount.textContent = String(included.filter(item => String(item.mediaType || "").toLowerCase() === "video" && item.hasThumbnail).length);
}
function refreshGenerateState() {
  generateButton.disabled = !albumSelect.value;
}
async function fetchAlbums() {
  const response = await fetch("/api/memory-albums", { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) throw new Error("Please sign in to Joyfulnest first, then open Memory Book Studio again.");
  if (!response.ok) throw new Error(result.error || "Your album library could not be loaded.");
  return Array.isArray(result.albums) ? result.albums : [];
}
async function loadAlbumSource(albumId) {
  if (!albumId) { currentAlbumSource = null; updateStats({ media: [] }); refreshGenerateState(); return; }
  setStatus("Loading all approved photos and saved captions…");
  generateButton.disabled = true;
  const response = await fetch("/api/memory-albums/" + encodeURIComponent(albumId) + "/v2-source", {
    credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
  });
  const source = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(source.error || "The selected album could not be loaded.");
  if (source.truncated) throw new Error("This album has more than 500 approved items. The complete set must be loaded before a book can be made.");
  currentAlbumSource = source;
  updateStats(source);
  previewTitle.textContent = titleFor(source.album);
  setStatus("Album loaded. All approved photos and saved captions are ready.");
  refreshGenerateState();
}
async function initialize() {
  try {
    albums = await fetchAlbums();
    albumSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = albums.length ? "Select a family album…" : "No albums found";
    albumSelect.append(placeholder);
    for (const album of albums) {
      const option = document.createElement("option");
      option.value = album.id;
      option.textContent = titleFor(album);
      albumSelect.append(option);
    }
    const requested = getQueryAlbumId();
    if (requested && albums.some(album => album.id === requested)) albumSelect.value = requested;
    else if (albums.length === 1) albumSelect.value = albums[0].id;
    if (albumSelect.value) await loadAlbumSource(albumSelect.value);
    else {
      updateStats({ media: [] });
      setStatus(albums.length ? "Choose an album to see its photo and caption count." : "Create an album in Joyfulnest to begin.");
    }
    refreshGenerateState();
  } catch (error) {
    albumSelect.replaceChildren(new Option("Album library unavailable", ""));
    setStatus(error?.message || "Could not load albums.", true);
    generateButton.disabled = true;
  }
}
async function renderPage(pageNumber) {
  if (!pdfDocument) return;
  currentPage = Math.max(1, Math.min(pdfDocument.numPages, pageNumber));
  const page = await pdfDocument.getPage(currentPage);
  const boxWidth = Math.max(250, pageView.clientWidth || 360);
  const pixelRatio = Math.min(1.65, Math.max(1, window.devicePixelRatio || 1));
  const scale = Math.min(1.65, (boxWidth * pixelRatio) / 432);
  const viewport = page.getViewport({ scale });
  const context = pageCanvas.getContext("2d", { alpha: false });
  pageCanvas.width = Math.ceil(viewport.width);
  pageCanvas.height = Math.ceil(viewport.height);
  pageCanvas.style.aspectRatio = "3 / 4";
  await page.render({ canvasContext: context, viewport, background: "#ffffff" }).promise;
  pageIndicator.textContent = "Page " + currentPage + " of " + pdfDocument.numPages;
  $("#previousPage").disabled = currentPage <= 1;
  $("#nextPage").disabled = currentPage >= pdfDocument.numPages;
}
async function generateBook() {
  const albumId = albumSelect.value;
  if (!albumId) return;
  setBusy(true);
  showOverlay("Gathering your memories…", "Reading the complete album");
  try {
    if (!currentAlbumSource || currentAlbumSource.album?.id !== albumId) await loadAlbumSource(albumId);
    const language = languageSelect.value;
    const theme = themeSelect.value;
    const paperTexture = paperSelect.value;
    const adapted = buildMemoryBookManifestFromAlbum(currentAlbumSource, {
      language, theme, generatedAt: new Date().toISOString()
    });
    if (!adapted.includedMediaCount) throw new Error("This album has no approved photos or available video thumbnails yet.");
    renderStatus.textContent = "Loading PDF renderer and Myanmar font…";
    const [PDFLib, fontFamily] = await Promise.all([loadPdfLib(), language === "my" ? loadMyanmarFont() : Promise.resolve("Georgia")]);
    const loadAsset = createMemoryBookDriveAssetLoader();
    const rendered = await renderMemoryBookPdf({
      PDFLib,
      manifest: adapted.manifest,
      loadAsset,
      fontFamily,
      language,
      theme,
      paperTexture,
      stickyTexture: "paper-fiber",
      onProgress(progress) {
        renderTitle.textContent = "Designing your memory book…";
        renderStatus.textContent = "Rendering page " + progress.pageNumber + " of " + progress.totalPages;
        progressBar.style.width = Math.round(progress.pageNumber / progress.totalPages * 100) + "%";
      }
    });
    validateMemoryBookPdfBytes(rendered.bytes);
    renderStatus.textContent = "Checking the finished PDF…";
    const pdfjs = await loadPdfJs();
    const mobile = matchMedia("(max-width: 700px)").matches;
    if (!mobile) {
      const verification = await verifyMemoryBookPdfWithPdfJs(rendered.bytes, pdfjs, rendered.pageCount);
      if (!verification.valid) throw new Error("The generated PDF did not pass the PDF.js verification.");
    }
    const pdfData = rendered.bytes.slice();
    const task = pdfjs.getDocument({ data: pdfData });
    pdfDocument = await task.promise;
    if (pdfDocument.numPages !== rendered.pageCount) throw new Error("The PDF page count does not match the generated book.");
    if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
    const blob = new Blob([rendered.bytes], { type: "application/pdf" });
    currentBlobUrl = URL.createObjectURL(blob);
    downloadPdf.href = currentBlobUrl;
    downloadPdf.download = (titleFor(adapted.manifest).replace(/[^\p{L}\p{N}_ -]/gu, "").trim() || "joyfulnest-memory-book") + ".pdf";
    currentRendered = rendered;
    currentPage = 1;
    emptyState.hidden = true;
    pageView.hidden = false;
    previewControls.hidden = false;
    downloadRow.hidden = false;
    bookSummary.textContent = titleFor(adapted.manifest) + " · Ready";
    bookMeta.textContent = rendered.pageCount + " pages · " + adapted.includedMediaCount + " photos · " + Math.round(rendered.byteLength / 1024) + " KB PDF";
    previewTitle.textContent = titleFor(adapted.manifest);
    await renderPage(1);
    const excluded = adapted.excludedMedia.length ? " " + adapted.excludedMedia.length + " video/unsupported item(s) were not placed." : "";
    setStatus("Book preview ready. " + adapted.includedMediaCount + " album items included." + excluded);
  } catch (error) {
    console.error("Memory Book Studio failed", error);
    setStatus(error?.message || "The Memory Book could not be generated.", true);
  } finally {
    hideOverlay();
    setBusy(false);
  }
}

albumSelect.addEventListener("change", async () => {
  pdfDocument = null;
  currentAlbumSource = null;
  emptyState.hidden = false;
  pageView.hidden = true;
  previewControls.hidden = true;
  downloadRow.hidden = true;
  await loadAlbumSource(albumSelect.value).catch(error => setStatus(error.message || "Could not load this album.", true));
});
generateButton.addEventListener("click", generateBook);
$("#previousPage").addEventListener("click", () => renderPage(currentPage - 1).catch(error => setStatus(error.message, true)));
$("#nextPage").addEventListener("click", () => renderPage(currentPage + 1).catch(error => setStatus(error.message, true)));
window.addEventListener("resize", () => { if (pdfDocument && !pageView.hidden) renderPage(currentPage).catch(() => {}); });
window.addEventListener("beforeunload", () => { if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl); });
initialize();
