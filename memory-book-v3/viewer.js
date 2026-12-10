import {
  planIntelligentMemoryBook,
  getMemoryBookV3Theme,
  getMemoryBookV3Fonts,
  MEMORY_BOOK_V3_PAGE
} from "./layout-engine.js";

const $ = id => document.getElementById(id);
const albumId = new URLSearchParams(location.search).get("album");
const state = {
  albumTitle: "မိသားစုအမှတ်တရများ",
  storyText: "",
  storyParagraphs: [],
  photos: [],
  pages: [],
  spreads: [],
  urls: [],
  view: "cover",
  spreadIndex: 0,
  mobilePageIndex: 0,
  turnFromMobilePageIndex: null,
  pendingMobilePageIndex: null,
  coverTransition: null,
  theme: "linen",
  language: "my",
  font: "JNStudioMasterpiece",
  direction: "next"
};

function setStatus(message, error = false) {
  $("viewer-status").textContent = message;
  $("viewer-status").classList.toggle("error", error);
}
function isMobile() {
  return window.matchMedia("(max-width: 700px)").matches;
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
        const weighted = faces.map(face => {
          const b = face.boundingBox;
          const area = Math.max(1, b.width * b.height);
          return {
            x: (b.x + b.width / 2) / image.naturalWidth,
            y: (b.y + b.height / 2) / image.naturalHeight,
            weight: area
          };
        });
        const total = weighted.reduce((sum, face) => sum + face.weight, 0);
        return {
          x: weighted.reduce((sum, face) => sum + face.x * face.weight, 0) / total,
          y: weighted.reduce((sum, face) => sum + face.y * face.weight, 0) / total
        };
      }
    } catch { /* Use a centered crop when face detection is unavailable. */ }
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
  if (!response.ok) throw new Error("Photo " + (index + 1) + " could not be loaded (" + response.status + ").");
  const blob = await response.blob();
  if (!blob.type.startsWith("image/")) throw new Error("Photo " + (index + 1) + " is not a supported image.");
  const url = URL.createObjectURL(blob);
  state.urls.push(url);
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  const focalPoint = await detectFocalPoint(image);
  let draft = "";
  try {
    draft = sessionStorage.getItem("jn-v3-caption-draft:" + albumId + ":" + item.id) || "";
  } catch { /* The source caption remains available without session storage. */ }
  return {
    id: item.id,
    width: image.naturalWidth || 1,
    height: image.naturalHeight || 1,
    focalX: focalPoint.x,
    focalY: focalPoint.y,
    caption: item.caption || draft,
    photoDate: item.photoDate || "",
    order: index,
    url,
    image
  };
}
async function applyBookStyle() {
  let saved = {};
  try {
    saved = JSON.parse(sessionStorage.getItem("jn-v3-book-settings:" + albumId) || "{}");
  } catch { saved = {}; }
  state.theme = saved.theme || "linen";
  state.language = saved.language === "en" ? "en" : "my";
  const fonts = getMemoryBookV3Fonts(state.language);
  const preferredFont = state.language === "en" ? "DM Serif Display" : "JNNotoSansMyanmar";
  const savedFont = saved.font === "JNStudioMasterpiece" ? preferredFont : saved.font;
  state.font = fonts.some(font => font.family === savedFont) ? savedFont : (fonts.find(font => font.family === preferredFont)?.family || fonts[0]?.family || "sans-serif");
  const theme = getMemoryBookV3Theme(state.theme);
  const root = document.documentElement;
  root.style.setProperty("--paper", theme.paper);
  root.style.setProperty("--ink", theme.ink);
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--muted", theme.muted);
  document.body.dataset.texture = theme.texture;
  const font = fonts.find(item => item.family === state.font);
  if (font?.src && "FontFace" in window) {
    try {
      const face = new FontFace(font.family, 'url("' + font.src + '")');
      await face.load();
      document.fonts.add(face);
    } catch { /* Browser fallback fonts are used if the selected font is unavailable. */ }
  }
  root.style.setProperty("--book-font", '"' + state.font.replace(/["\\]/g, "") + '", "JNNotoSansMyanmar", sans-serif');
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
  image.alt = photo.caption || "Family memory";
  image.loading = "eager";
  image.decoding = "async";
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
  caption.textContent = text;
  const tilt = [...String(placement.photoId || "")].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3 - 1;
  caption.style.setProperty("--note-tilt", (tilt * 0.7) + "deg");
  caption.style.left = (placement.caption.x / MEMORY_BOOK_V3_PAGE.width * 100) + "%";
  caption.style.top = (placement.caption.y / MEMORY_BOOK_V3_PAGE.height * 100) + "%";
  caption.style.width = (placement.caption.width / MEMORY_BOOK_V3_PAGE.width * 100) + "%";
  caption.style.height = (placement.caption.height / MEMORY_BOOK_V3_PAGE.height * 100) + "%";
  return caption;
}
function renderPageElement(page, pageIndex) {
  const sheet = document.createElement("article");
  sheet.className = "book-page page-" + (pageIndex % 2 === 0 ? "right" : "left") + " layout-" + page.family;
  sheet.dataset.layout = page.layout;
  for (const placement of page.placements) {
    const photo = state.photos.find(item => item.id === placement.photoId);
    if (!photo) continue;
    sheet.append(makePhotoCard(placement, photo));
    const caption = makeCaption(placement, photo);
    if (caption) sheet.append(caption);
  }
  const folio = document.createElement("div");
  folio.className = "folio";
  folio.textContent = String(pageIndex + 2).padStart(2, "0");
  sheet.append(folio);
  const ornament = document.createElement("div");
  ornament.className = "page-ornament";
  ornament.textContent = "✦";
  sheet.append(ornament);
  return sheet;
}
function renderStoryPage() {
  const page = document.createElement("article");
  const paragraphs = state.storyParagraphs;
  const length = state.storyText.length;
  const density = length > 620 || paragraphs.length > 5 ? "long" :
    length > 260 || paragraphs.length > 2 ? "medium" : "short";
  page.className = "book-page story-page story-" + density;
  page.dataset.storyDensity = density;

  const inner = document.createElement("div");
  inner.className = "story-inner";
  const kicker = document.createElement("div");
  kicker.className = "story-kicker";
  kicker.textContent = state.language === "en" ? "THE STORY BEHIND THESE MOMENTS" : "အမှတ်တရများရဲ့ နောက်ကွယ်က ဇာတ်လမ်း";
  const title = document.createElement("h2");
  title.className = "story-title";
  title.textContent = state.albumTitle;
  const rule = document.createElement("div");
  rule.className = "story-rule";
  const copy = document.createElement("div");
  copy.className = "story-copy";
  paragraphs.forEach((paragraph, index) => {
    const p = document.createElement("p");
    p.textContent = paragraph;
    if (index === 0 && density === "medium") p.classList.add("story-lead");
    copy.append(p);
  });
  if (!paragraphs.length) {
    const note = document.createElement("p");
    note.className = "story-note";
    note.textContent = state.language === "en"
      ? "A collection of moments kept close."
      : "တန်ဖိုးထားသိမ်းဆည်းထားတဲ့ အမှတ်တရလေးများ။";
    copy.append(note);
  }
  inner.append(kicker, title, rule, copy);
  page.append(inner);
  const folio = document.createElement("div");
  folio.className = "folio";
  folio.textContent = "01";
  page.append(folio);
  const ornament = document.createElement("div");
  ornament.className = "page-ornament";
  ornament.textContent = "✦";
  page.append(ornament);
  return page;
}
function makeBlankPage() {
  const page = document.createElement("article");
  page.className = "book-page blank-page";
  const mark = document.createElement("div");
  mark.className = "endpaper-mark";
  mark.textContent = "✦";
  page.append(mark);
  return page;
}
function balancePhotoPageParity() {
  // Story is one physical leaf. An odd number of photo pages lets every
  // remaining spread finish with a photo on both sides.
  if (!state.pages.length || state.pages.length % 2 === 1) return;

  const sourceIndex = [...state.pages.keys()].reverse()
    .find(index => (state.pages[index].placements || []).length > 1);

  if (sourceIndex !== undefined) {
    const sourcePage = state.pages[sourceIndex];
    const moved = sourcePage.placements.pop();
    const photo = state.photos.find(item => item.id === moved.photoId);
    const placement = {
      photoId: moved.photoId,
      box: { x: 54, y: 72, width: 324, height: 408, frameStyle: "gallery", rotation: 0, fit: "contain", objectPosition: "50% 50%" },
      caption: photo?.caption ? { x: 62, y: 492, width: 308, height: 48 } : null
    };
    state.pages.splice(sourceIndex + 1, 0, {
      family: "hero",
      layout: "closing-single",
      placements: [placement]
    });
    return;
  }

  // If every existing page is a single-photo page, combine the final two
  // photos into a balanced pair rather than duplicating a photograph.
  if (state.pages.length >= 2) {
    const previous = state.pages[state.pages.length - 2].placements[0];
    const last = state.pages[state.pages.length - 1].placements[0];
    const pair = [previous, last].map((item, index) => {
      const photo = state.photos.find(entry => entry.id === item.photoId);
      const x = index === 0 ? 34 : 222;
      return {
        photoId: item.photoId,
        box: { x, y: 112, width: 176, height: 270, frameStyle: "gallery", rotation: 0, fit: "contain", objectPosition: "50% 50%" },
        caption: photo?.caption ? { x, y: 395, width: 176, height: 68 } : null
      };
    });
    state.pages.splice(state.pages.length - 2, 2, {
      family: "pair",
      layout: "closing-pair",
      placements: pair
    });
  }
}
function buildSpreads() {
  const spreads = [];
  if (!state.pages.length) return spreads;
  spreads.push({ left: -1, right: 0 });
  for (let index = 1; index < state.pages.length; index += 2) {
    spreads.push({ left: index, right: index + 1 < state.pages.length ? index + 1 : null });
  }
  return spreads;
}
function renderCover() {
  const cover = document.createElement("section");
  cover.className = "book-cover";
  const fallback = document.createElement("div");
  fallback.className = "cover-fallback";
  cover.append(fallback);
  const photo = state.photos[0];
  if (photo) {
    const image = document.createElement("img");
    image.className = "cover-photo";
    image.src = photo.url;
    image.alt = "";
    image.style.objectPosition = (photo.focalX * 100) + "% " + (photo.focalY * 100) + "%";
    cover.append(image);
  }
  const copy = document.createElement("div");
  copy.className = "cover-copy";
  const brand = document.createElement("div");
  brand.className = "cover-brand";
  brand.textContent = "JOYFULNEST · FAMILY MEMORIES";
  const title = document.createElement("div");
  title.className = "cover-title";
  title.textContent = state.albumTitle;
  const rule = document.createElement("div");
  rule.className = "cover-rule";
  const subtitle = document.createElement("div");
  subtitle.className = "cover-subtitle";
  subtitle.textContent = state.language === "en" ? "A collection of family memories" : "မိသားစုရဲ့ အဖိုးတန်အမှတ်တရများ";
  const count = document.createElement("div");
  count.className = "cover-count";
  count.textContent = state.photos.length + " PHOTOGRAPHS  ·  " + state.pages.length + " PAGES";
  copy.append(brand, title, rule, subtitle, count);
  cover.append(copy);
  return cover;
}
function renderBackCover() {
  const cover = document.createElement("section");
  cover.className = "back-cover";
  const copy = document.createElement("div");
  copy.className = "back-cover-copy";
  copy.append(document.createTextNode("JOYFULNEST"));
  const small = document.createElement("span");
  small.textContent = "KEEP YOUR MEMORIES CLOSE";
  copy.append(small);
  cover.append(copy);
  return cover;
}
function appendPageFace(container, pageIndex, sideClass) {
  const page = pageIndex === null ? makeBlankPage() : pageIndex === -1 ? renderStoryPage() : renderPageElement(state.pages[pageIndex], pageIndex);
  page.classList.add("turn-face", sideClass);
  container.append(page);
}
function makeTurningSheet(frontIndex, backIndex, direction, mobile = false, onComplete = null) {
  const sheet = document.createElement("div");
  sheet.className = "turning-sheet " + (mobile ? "mobile-turn " : "desktop-turn ") +
    (direction === "next" ? "turn-forward" : "turn-backward");
  sheet.setAttribute("aria-hidden", "true");
  appendPageFace(sheet, frontIndex, "front-face");
  appendPageFace(sheet, backIndex, "back-face");
  sheet.style.animationPlayState = "paused";
  sheet.addEventListener("animationend", event => {
    if (event.target !== sheet) return;
    sheet.remove();
    onComplete?.();
  }, { once: true });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (sheet.isConnected) sheet.style.animationPlayState = "running";
  }));
  return sheet;
}
function renderDesktopSpread(direction) {
  const spread = state.spreads[state.spreadIndex];
  const book = document.createElement("div");
  book.className = "book-open" + (direction ? " is-turning" : "");
  const left = document.createElement("div");
  left.className = "book-leaf left";
  left.append(spread.left === null ? makeBlankPage() : spread.left === -1 ? renderStoryPage() : renderPageElement(state.pages[spread.left], spread.left));
  const right = document.createElement("div");
  right.className = "book-leaf right";
  right.append(spread.right === null ? makeBlankPage() : renderPageElement(state.pages[spread.right], spread.right));
  book.append(left, right);
  if (direction === "next" && state.spreadIndex > 0) {
    const previousSpread = state.spreads[state.spreadIndex - 1];
    if (previousSpread) book.append(makeTurningSheet(previousSpread.right, spread.left, "next"));
  } else if (direction === "prev" && state.spreadIndex < state.spreads.length - 1) {
    const followingSpread = state.spreads[state.spreadIndex + 1];
    if (followingSpread) book.append(makeTurningSheet(followingSpread.left, spread.right, "prev"));
  }
  $("book-stage").replaceChildren(book);
}
function mobileSheetPageIndex(index) {
  return index === 0 ? -1 : index - 1;
}
function renderMobilePage(direction) {
  const pageIndex = state.pendingMobilePageIndex ?? state.mobilePageIndex;
  // During a backward turn, keep the departing page underneath the sheet.
  // The target page is revealed only by the turning sheet's reverse face.
  const visiblePageIndex = direction === "prev" && state.pendingMobilePageIndex !== null
    ? state.mobilePageIndex
    : pageIndex;
  const book = document.createElement("div");
  book.className = "book-open" + (direction ? " is-turning" : "");
  const leaf = document.createElement("div");
  leaf.className = "book-leaf mobile-visible";
  leaf.append(visiblePageIndex === 0 ? renderStoryPage() : renderPageElement(state.pages[visiblePageIndex - 1], visiblePageIndex - 1));
  book.append(leaf);

  if (direction === "next" && pageIndex > 0) {
    // The previously visible leaf turns away; its reverse reveals the new page.
    book.append(makeTurningSheet(
      mobileSheetPageIndex(pageIndex - 1),
      mobileSheetPageIndex(pageIndex),
      "next",
      true
    ));
  } else if (direction === "prev" && state.pendingMobilePageIndex !== null) {
    // Keep the logical page index unchanged while the old page remains on the
    // reverse face. Commit the target only after the physical leaf finishes.
    const departingPageIndex = state.mobilePageIndex;
    book.append(makeTurningSheet(
      mobileSheetPageIndex(departingPageIndex),
      mobileSheetPageIndex(pageIndex),
      "prev",
      true,
      () => {
        state.mobilePageIndex = pageIndex;
        state.pendingMobilePageIndex = null;
        renderViewer();
      }
    ));
  }
  state.turnFromMobilePageIndex = null;
  $("book-stage").replaceChildren(book);
}
function currentPagePosition() {
  if (isMobile()) return state.mobilePageIndex;
  const spread = state.spreads[state.spreadIndex];
  return spread?.left === -1 ? 0 : (spread?.left ?? 0) + 1;
}
function renderCoverTransition(mode) {
  const mobile = isMobile();
  const enteringBack = mode === "back-close" || mode === "back-open";
  const pageIndex = mobile
    ? (enteringBack ? state.pages.length - 1 : -1)
    : (enteringBack
        ? (state.spreads[state.spreads.length - 1]?.right ?? state.spreads[state.spreads.length - 1]?.left ?? 0)
        : (state.spreads[0]?.right ?? 0));
  const book = document.createElement("div");
  book.className = "book-open is-turning";
  if (mobile) {
    const leaf = document.createElement("div");
    leaf.className = "book-leaf mobile-visible";
    leaf.append(pageIndex === -1 ? renderStoryPage() : renderPageElement(state.pages[pageIndex], pageIndex));
    book.append(leaf);
  } else {
    const spread = enteringBack ? state.spreads[state.spreads.length - 1] : state.spreads[0];
    const left = document.createElement("div");
    left.className = "book-leaf left";
    left.append(spread.left === -1 ? renderStoryPage() : spread.left == null ? makeBlankPage() : renderPageElement(state.pages[spread.left], spread.left));
    const right = document.createElement("div");
    right.className = "book-leaf right";
    right.append(spread.right == null ? makeBlankPage() : renderPageElement(state.pages[spread.right], spread.right));
    book.append(left, right);
  }
  const cover = enteringBack ? renderBackCover() : renderCover();
  const sheet = document.createElement("div");
  sheet.className = "cover-turn-sheet " + (mobile ? "mobile-cover-turn " : "desktop-cover-turn ") +
    ((mode === "front-close" || mode === "back-close") ? "cover-reverse" : "cover-forward");
  sheet.setAttribute("aria-hidden", "true");
  cover.classList.add("turn-face", "front-face");
  sheet.append(cover);
  appendPageFace(sheet, pageIndex, "back-face");
  sheet.addEventListener("animationend", event => {
    if (event.target === sheet) sheet.remove();
  }, { once: true });
  book.append(sheet);
  $("book-stage").replaceChildren(book);
}
function renderViewer(direction) {
  if (state.coverTransition) {
    renderCoverTransition(state.coverTransition);
    state.coverTransition = null;
  } else if (state.view === "cover") {
    $("book-stage").replaceChildren(renderCover());
  } else if (state.view === "back") {
    $("book-stage").replaceChildren(renderBackCover());
  } else if (isMobile()) {
    renderMobilePage(direction);
  } else {
    renderDesktopSpread(direction);
  }
  const isCover = state.view === "cover";
  const isBack = state.view === "back";
  $("previous").disabled = isCover || state.pendingMobilePageIndex !== null;
  $("next").disabled = isBack || state.pendingMobilePageIndex !== null;
  if (isCover) {
    $("page-label").textContent = "မျက်နှာဖုံး";
    $("next").innerHTML = "<b>စာအုပ်ဖွင့်ကြည့်ရန်</b><span>→</span>";
    $("progress-fill").style.width = "0%";
  } else if (isBack) {
    $("page-label").textContent = "နောက်ဖုံး";
    $("next").innerHTML = "<b>ပြီးပါပြီ</b><span>✓</span>";
    $("progress-fill").style.width = "100%";
  } else if (isMobile()) {
    $("page-label").textContent = "စာမျက်နှာ " + (state.mobilePageIndex + 1) + " / " + (state.pages.length + 1);
    $("next").innerHTML = state.mobilePageIndex === state.pages.length
      ? "<b>နောက်ဖုံးသို့</b><span>→</span>" : "<b>ရှေ့ဆက်ရန်</b><span>→</span>";
    $("progress-fill").style.width = ((state.mobilePageIndex + 1) / (state.pages.length + 2) * 100) + "%";
  } else {
    $("page-label").textContent = "မျက်နှာနှစ်ဖက် " + (state.spreadIndex + 1) + " / " + state.spreads.length;
    $("next").innerHTML = state.spreadIndex === state.spreads.length - 1
      ? "<b>နောက်ဖုံးသို့</b><span>→</span>" : "<b>ရှေ့ဆက်ရန်</b><span>→</span>";
    $("progress-fill").style.width = ((state.spreadIndex + 1) / (state.spreads.length + 1) * 100) + "%";
  }
  $("previous").innerHTML = "<span>←</span><b>နောက်ပြန်</b>";
}
function goNext() {
  if (!state.pages.length || state.pendingMobilePageIndex !== null) return;
  if (state.view === "cover") {
    state.view = "pages";
    state.spreadIndex = 0;
    state.mobilePageIndex = 0;
    state.coverTransition = "front-open";
  } else if (state.view === "pages" && isMobile()) {
    if (state.mobilePageIndex < state.pages.length) state.mobilePageIndex++;
    else { state.view = "back"; state.coverTransition = "back-close"; }
  } else if (state.view === "pages") {
    if (state.spreadIndex < state.spreads.length - 1) state.spreadIndex++;
    else { state.view = "back"; state.coverTransition = "back-close"; }
  }
  state.direction = "next";
  renderViewer("next");
}
function goPrevious() {
  if (!state.pages.length || state.pendingMobilePageIndex !== null) return;
  if (state.view === "back") {
    state.view = "pages";
    state.coverTransition = "back-open";
    if (isMobile()) state.mobilePageIndex = state.pages.length;
    else state.spreadIndex = state.spreads.length - 1;
  } else if (state.view === "pages" && isMobile()) {
    if (state.mobilePageIndex > 0) {
      state.pendingMobilePageIndex = state.mobilePageIndex - 1;
    } else { state.view = "cover"; state.coverTransition = "front-close"; }
  } else if (state.view === "pages") {
    if (state.spreadIndex > 0) state.spreadIndex--;
    else { state.view = "cover"; state.coverTransition = "front-close"; }
  }
  state.direction = "prev";
  renderViewer("prev");
}
function onViewportChange() {
  if (state.view !== "pages") return;
  if (isMobile()) {
    state.mobilePageIndex = currentPagePosition();
  } else {
    const page = state.mobilePageIndex;
    state.spreadIndex = page <= 1 ? 0 : 1 + Math.floor((page - 2) / 2);
  }
  renderViewer();
}
async function initialize() {
  if (!albumId) throw new Error("Open this book from one selected family album.");
  setStatus("အယ်လ်ဘမ်ရဲ့ ဓာတ်ပုံများကို ဖတ်နေပါတယ်…");
  await applyBookStyle();
  const response = await fetch("/api/memory-albums/" + encodeURIComponent(albumId) + "/v2-source", {
    credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
  });
  const source = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(source.error || "The selected album could not be loaded.");
  if (source.truncated) throw new Error("ဓာတ်ပုံအားလုံးကို မရရှိသေးသောကြောင့် စာအုပ်အပြည့်အစုံကို မပြသနိုင်ပါ။");
  const media = (source.media || []).filter(supportedMedia);
  if (!media.length) throw new Error("ဒီအယ်လ်ဘမ်မှာ ပြသနိုင်တဲ့ ဓာတ်ပုံမရှိသေးပါ။");
  state.albumTitle = source.album?.name || "မိသားစုအမှတ်တရများ";
  const storySource = String(source.album?.story || source.album?.description || source.album?.summary || "").trim();
  state.storyText = storySource;
  state.storyParagraphs = storySource
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map(part => part.replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean);
  $("album-title").textContent = state.albumTitle;
  setStatus(media.length + " ပုံကို အပြည့်အစုံ Render လုပ်နေပါတယ်…");
  const loaded = [];
  const failures = [];
  for (let index = 0; index < media.length; index += 4) {
    const batch = media.slice(index, index + 4);
    const results = await Promise.all(batch.map((item, offset) =>
      loadPhoto(item, index + offset).catch(error => {
        failures.push(error);
        return null;
      })
    ));
    loaded.push(...results.filter(Boolean));
  }
  if (failures.length) {
    throw new Error(failures.length + " ပုံကို မဖတ်နိုင်သေးပါ။ ပုံအားလုံး အောင်မြင်မှ စာအုပ်အပြည့်အစုံကို ဖွင့်ပေးပါမယ်။");
  }
  state.photos = loaded;
  const plan = planIntelligentMemoryBook(loaded);
  state.pages = plan.pages;
  balancePhotoPageParity();
  state.spreads = buildSpreads();
  if (!state.pages.length) throw new Error("စာအုပ်စာမျက်နှာများကို မဖန်တီးနိုင်ပါ။");
  $("viewer-status").textContent = loaded.length + " ပုံ · Story + " + state.pages.length + " Photo Pages · စာအုပ်အပြည့်အစုံ";
  $("next").disabled = false;
  renderViewer();
}
$("previous").addEventListener("click", goPrevious);
$("next").addEventListener("click", goNext);
$("fullscreen").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    setStatus("ဒီ Browser မှာ Full screen mode ကို မရနိုင်ပါ။", true);
  }
});
document.addEventListener("keydown", event => {
  if (event.key === "ArrowRight") { event.preventDefault(); goNext(); }
  if (event.key === "ArrowLeft") { event.preventDefault(); goPrevious(); }
  if (event.key === "Home") { event.preventDefault(); state.view = "cover"; renderViewer(); }
  if (event.key === "End" && state.pages.length) {
    event.preventDefault();
    state.view = "back";
    renderViewer();
  }
});
let swipeStart = null;
$("book-stage").addEventListener("pointerdown", event => { swipeStart = event.clientX; });
$("book-stage").addEventListener("pointerup", event => {
  if (swipeStart === null) return;
  const delta = event.clientX - swipeStart;
  swipeStart = null;
  if (Math.abs(delta) > 42) {
    if (delta < 0) goNext();
    else goPrevious();
  }
});
window.matchMedia("(max-width: 700px)").addEventListener?.("change", onViewportChange);
window.addEventListener("pagehide", () => state.urls.forEach(url => URL.revokeObjectURL(url)));
initialize().catch(error => {
  console.error("Memory Book full viewer failed", error);
  setStatus(error?.message || "စာအုပ်ကို ပြင်ဆင်ရာတွင် ပြဿနာရှိနေပါတယ်။", true);
  $("book-stage").innerHTML = '<div class="viewer-loading">စာအုပ်ကို ဖွင့်မရသေးပါ။</div>';
  $("previous").disabled = true;
  $("next").disabled = true;
});
