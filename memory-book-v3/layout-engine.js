/**
 * Joyfulnest Memory Book V3 — intelligent photo composition engine.
 *
 * Pure deterministic layout planning. No DOM, network, Drive identifiers,
 * media bytes, PDF dependencies, or external services.
 *
 * The planner evaluates multiple editorial compositions for each consecutive
 * photo group, then uses dynamic programming to choose a balanced page sequence.
 */
export const MEMORY_BOOK_V3_VERSION = "3.1.0";
export const MEMORY_BOOK_V3_PAGE = Object.freeze({ width: 432, height: 576 });
export const MEMORY_BOOK_V3_THEMES = Object.freeze({
  linen: { paper: "#f5f1e8", ink: "#263b32", accent: "#9a784b", muted: "#7b8077", texture: "linen" },
  botanical: { paper: "#f0f2e8", ink: "#30483a", accent: "#718a68", muted: "#788477", texture: "botanical" },
  editorial: { paper: "#f7f7f3", ink: "#273a35", accent: "#9b7651", muted: "#747e79", texture: "cotton" },
  heirloom: { paper: "#eee5d5", ink: "#51432f", accent: "#a17c49", muted: "#887963", texture: "deckle" },
  scrapbook: { paper: "#f7eddd", ink: "#624936", accent: "#b77d5c", muted: "#947b65", texture: "paper-fiber" }
});
export const MEMORY_BOOK_V3_FONTS = Object.freeze({
  my: Object.freeze([
    { id: "masterpiece-round", label: "Masterpiece Uni Round", family: "JNStudioMasterpiece", src: "/assets/fonts/MasterpieceUniRound/MasterpieceUniRound.ttf", script: "my" },
    { id: "noto-sans-myanmar", label: "Noto Sans Myanmar", family: "JNNotoSansMyanmar", src: "/assets/fonts/NotoSansMyanmar/NotoSansMyanmar-Regular.ttf", script: "my" },
    { id: "padauk", label: "Padauk", family: "JNPadauk", src: "/assets/fonts/Padauk/padauk-book.ttf", script: "my" },
    { id: "myanmar3", label: "Myanmar3", family: "JNMyanmar3", src: "/assets/fonts/Myanmar3/mm3-multi-os.ttf", script: "my" }
  ]),
  en: Object.freeze([
    { id: "dm-serif", label: "DM Serif Display", family: "DM Serif Display", script: "en" },
    { id: "inter", label: "Inter", family: "Inter", script: "en" },
    { id: "georgia", label: "Georgia", family: "Georgia", script: "en" }
  ])
});

const TEMPLATES = Object.freeze([
  {
    id: "hero-portrait", count: 1, family: "hero", weight: 1.08,
    slots: [{ x: 0.13, y: 0.13, w: 0.74, h: 0.66, caption: { x: 0.13, y: 0.82, w: 0.74, h: 0.08 }, fit: "contain" }]
  },
  {
    id: "hero-landscape", count: 1, family: "hero", weight: 1.02,
    slots: [{ x: 0.075, y: 0.18, w: 0.85, h: 0.52, caption: { x: 0.12, y: 0.75, w: 0.76, h: 0.1 }, fit: "cover" }]
  },
  {
    id: "two-up-balanced", count: 2, family: "pair", weight: 0.88,
    slots: [
      { x: 0.075, y: 0.18, w: 0.39, h: 0.48, caption: { x: 0.075, y: 0.68, w: 0.39, h: 0.1 }, fit: "contain" },
      { x: 0.535, y: 0.18, w: 0.39, h: 0.48, caption: { x: 0.535, y: 0.68, w: 0.39, h: 0.1 }, fit: "contain" }
    ]
  },
  {
    id: "two-up-stacked", count: 2, family: "pair", weight: 0.91,
    slots: [
      { x: 0.13, y: 0.105, w: 0.74, h: 0.31, caption: { x: 0.13, y: 0.425, w: 0.74, h: 0.065 }, fit: "cover" },
      { x: 0.13, y: 0.535, w: 0.74, h: 0.31, caption: { x: 0.13, y: 0.855, w: 0.74, h: 0.065 }, fit: "cover" }
    ]
  },
  {
    id: "feature-left", count: 3, family: "triptych", weight: 0.78,
    slots: [
      { x: 0.075, y: 0.14, w: 0.49, h: 0.69, caption: { x: 0.075, y: 0.845, w: 0.49, h: 0.07 }, fit: "contain" },
      { x: 0.605, y: 0.14, w: 0.32, h: 0.30, caption: { x: 0.605, y: 0.45, w: 0.32, h: 0.06 }, fit: "cover" },
      { x: 0.605, y: 0.53, w: 0.32, h: 0.30, caption: { x: 0.605, y: 0.84, w: 0.32, h: 0.06 }, fit: "cover" }
    ]
  },
  {
    id: "feature-top", count: 3, family: "triptych", weight: 0.8,
    slots: [
      { x: 0.075, y: 0.12, w: 0.85, h: 0.43, caption: { x: 0.075, y: 0.565, w: 0.85, h: 0.07 }, fit: "cover" },
      { x: 0.075, y: 0.68, w: 0.39, h: 0.22, caption: { x: 0.075, y: 0.91, w: 0.39, h: 0.05 }, fit: "contain" },
      { x: 0.535, y: 0.68, w: 0.39, h: 0.22, caption: { x: 0.535, y: 0.91, w: 0.39, h: 0.05 }, fit: "contain" }
    ]
  },
  {
    id: "four-grid", count: 4, family: "grid", weight: 0.72,
    slots: [
      { x: 0.075, y: 0.14, w: 0.39, h: 0.30, caption: { x: 0.075, y: 0.45, w: 0.39, h: 0.07 }, fit: "contain" },
      { x: 0.535, y: 0.14, w: 0.39, h: 0.30, caption: { x: 0.535, y: 0.45, w: 0.39, h: 0.07 }, fit: "contain" },
      { x: 0.075, y: 0.57, w: 0.39, h: 0.30, caption: { x: 0.075, y: 0.88, w: 0.39, h: 0.07 }, fit: "contain" },
      { x: 0.535, y: 0.57, w: 0.39, h: 0.30, caption: { x: 0.535, y: 0.88, w: 0.39, h: 0.07 }, fit: "contain" }
    ]
  },
  {
    id: "mosaic-hero", count: 4, family: "mosaic", weight: 0.69,
    slots: [
      { x: 0.075, y: 0.13, w: 0.39, h: 0.52, caption: { x: 0.075, y: 0.66, w: 0.39, h: 0.06 }, fit: "cover" },
      { x: 0.535, y: 0.13, w: 0.39, h: 0.32, caption: { x: 0.535, y: 0.46, w: 0.39, h: 0.055 }, fit: "contain" },
      { x: 0.075, y: 0.75, w: 0.39, h: 0.20, caption: { x: 0.075, y: 0.955, w: 0.39, h: 0.04 }, fit: "contain" },
      { x: 0.535, y: 0.535, w: 0.39, h: 0.32, caption: { x: 0.535, y: 0.865, w: 0.39, h: 0.055 }, fit: "cover" }
    ]
  }
]);

function safeText(value, limit = 1200) {
  return String(value ?? "").replace(/\u0000/g, "").trim().slice(0, limit);
}
function photoMeta(photo, index) {
  const width = Number(photo?.width || photo?.pixelWidth || 0);
  const height = Number(photo?.height || photo?.pixelHeight || 0);
  const ratio = width > 0 && height > 0 ? width / height : 1;
  return Object.freeze({
    id: safeText(photo?.id || "photo-" + index, 160),
    width, height, ratio,
    caption: safeText(photo?.caption, 1200),
    focalX: Math.min(1, Math.max(0, Number(photo?.focalX ?? 0.5))),
    focalY: Math.min(1, Math.max(0, Number(photo?.focalY ?? 0.5))),
    date: safeText(photo?.photoDate || photo?.date, 48),
    order: Number.isFinite(Number(photo?.order)) ? Number(photo.order) : index
  });
}
function slotAspect(slot, page) {
  return (slot.w * page.width) / (slot.h * page.height);
}
function imageFitCost(photo, slot, page) {
  const target = slotAspect(slot, page);
  const ratio = photo.ratio > 0 ? photo.ratio : 1;
  const mismatch = Math.abs(Math.log(ratio / target));
  const coverPenalty = slot.fit === "cover" ? mismatch * 0.32 : mismatch * 0.16;
  const extreme = ratio > 2.4 || ratio < 0.42 ? 0.18 : 0;
  return coverPenalty + extreme;
}
function captionCost(photo, slot) {
  if (!photo.caption) return 0;
  const capacity = Math.max(1, slot.caption?.w || slot.w);
  const estimate = photo.caption.length / (capacity * 54);
  return estimate > 1 ? (estimate - 1) * 0.42 : 0.035;
}
function evaluateTemplate(photos, template, page) {
  let score = template.weight;
  for (let i = 0; i < photos.length; i++) {
    const slot = template.slots[i];
    score += imageFitCost(photos[i], slot, page);
    score += captionCost(photos[i], slot);
  }
  const ratios = photos.map(photo => photo.ratio).filter(value => value > 0);
  if (ratios.length > 1) {
    const mean = ratios.reduce((sum, value) => sum + Math.log(value), 0) / ratios.length;
    const variance = ratios.reduce((sum, value) => sum + Math.pow(Math.log(value) - mean, 2), 0) / ratios.length;
    score += Math.min(0.16, variance * 0.025);
  }
  if (photos.length === 1 && photos[0].caption.length > 100) score += 0.08;
  return score;
}
function materializePage(photos, template, page, index) {
  const margin = 0;
  const body = { x: 0, y: 0, width: page.width, height: page.height };
  const placements = photos.map((photo, slotIndex) => {
    const slot = template.slots[slotIndex];
    const box = {
      x: Math.round((body.x + slot.x * body.width) * 100) / 100,
      y: Math.round((body.y + slot.y * body.height) * 100) / 100,
      width: Math.round(slot.w * body.width * 100) / 100,
      height: Math.round(slot.h * body.height * 100) / 100,
      fit: slot.fit
    };
    const caption = slot.caption ? {
      x: Math.round(slot.caption.x * body.width * 100) / 100,
      y: Math.round(slot.caption.y * body.height * 100) / 100,
      width: Math.round(slot.caption.w * body.width * 100) / 100,
      height: Math.round(slot.caption.h * body.height * 100) / 100
    } : null;
    const mismatch = Math.abs(Math.log((photo.ratio || 1) / slotAspect(slot, page)));
    const fit = mismatch > 0.95 ? "contain" : "cover";
    const frameStyle = template.family === "hero" ? "gallery" : (photo.ratio > 1.25 ? "landscape-mat" : photo.ratio < 0.82 ? "portrait-mat" : "square-mat");
    const tiltSeed = [...photo.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const rotation = template.family === "mosaic" || template.family === "triptych" ? ((tiltSeed % 5) - 2) * 0.65 : 0;
    box.fit = fit;
    box.objectPosition = Math.round(photo.focalX * 100) + "% " + Math.round(photo.focalY * 100) + "%";
    box.frameStyle = frameStyle;
    box.rotation = rotation;
    return Object.freeze({ photoId: photo.id, box: Object.freeze(box), caption: caption && Object.freeze(caption), captionText: photo.caption });
  });
  return Object.freeze({
    id: "v3-page-" + (index + 1),
    layout: template.id,
    family: template.family,
    photoIds: Object.freeze(photos.map(photo => photo.id)),
    placements: Object.freeze(placements),
    score: Number(evaluateTemplate(photos, template, page).toFixed(4))
  });
}

/**
 * Choose page compositions globally rather than greedily.
 * The dynamic-programming state considers the previous layout family to avoid
 * repetitive consecutive pages. Input order is preserved exactly.
 */
export function planIntelligentMemoryBook(photosInput, options = {}) {
  const photos = (Array.isArray(photosInput) ? photosInput : []).map(photoMeta);
  const page = {
    width: Number(options.pageSize?.width || MEMORY_BOOK_V3_PAGE.width),
    height: Number(options.pageSize?.height || MEMORY_BOOK_V3_PAGE.height)
  };
  if (!(page.width >= 200 && page.height >= 200 && page.width <= 1200 && page.height <= 1200)) {
    throw new TypeError("V3 page dimensions must be between 200 and 1200 points.");
  }
  if (photos.length > 500) throw new RangeError("V3 supports at most 500 photos per album.");
  if (new Set(photos.map(photo => photo.id)).size !== photos.length) throw new TypeError("V3 photo IDs must be unique.");
  if (!photos.length) return Object.freeze({ version: MEMORY_BOOK_V3_VERSION, pages: Object.freeze([]), photoCount: 0, layoutFamilies: Object.freeze([]) });

  const states = new Map();
  states.set("0|start", { cost: 0, pages: [], lastFamily: "start" });
  for (let index = 0; index < photos.length; index++) {
    const current = [...states.entries()].filter(([key]) => Number(key.split("|")[0]) === index);
    for (const [, state] of current) {
      for (const template of TEMPLATES) {
        const end = index + template.count;
        if (end > photos.length) continue;
        const group = photos.slice(index, end);
        let score = evaluateTemplate(group, template, page);
        if (state.lastFamily === template.family) score += 0.13;
        if (state.lastFamily !== "start" && state.lastFamily !== template.family) score -= 0.025;
        const total = state.cost + score;
        const key = end + "|" + template.family;
        const existing = states.get(key);
        if (!existing || total < existing.cost) {
          states.set(key, {
            cost: total,
            lastFamily: template.family,
            pages: [...state.pages, { index, group, template }]
          });
        }
      }
    }
  }
  const finals = [...states.entries()].filter(([key]) => Number(key.split("|")[0]) === photos.length);
  if (!finals.length) throw new Error("V3 could not compose the album into pages.");
  finals.sort((a, b) => a[1].cost - b[1].cost);
  const selected = finals[0][1];
  const pages = selected.pages.map((entry, index) => materializePage(entry.group, entry.template, page, index));
  const placedIds = pages.flatMap(item => item.photoIds);
  if (placedIds.length !== photos.length || new Set(placedIds).size !== photos.length) {
    throw new Error("V3 composition did not place every photo exactly once.");
  }
  return Object.freeze({
    version: MEMORY_BOOK_V3_VERSION,
    pages: Object.freeze(pages),
    photoCount: photos.length,
    layoutFamilies: Object.freeze([...new Set(pages.map(item => item.family))]),
    score: Number(selected.cost.toFixed(4))
  });
}

export function getMemoryBookV3Theme(themeId = "linen") {
  return MEMORY_BOOK_V3_THEMES[String(themeId).toLowerCase()] || MEMORY_BOOK_V3_THEMES.linen;
}
export function getMemoryBookV3Fonts(language = "my") {
  return MEMORY_BOOK_V3_FONTS[language === "en" ? "en" : "my"].map(font => ({ ...font }));
}
