/**
 * Joyfulnest Memory Book V2 — manifest contract.
 * Pure functions only: no DOM, network, Drive access, or global state.
 */

export const MEMORY_BOOK_MANIFEST_VERSION = 1;

const ALLOWED_LAYOUTS = new Set([
  "single-hero",
  "two-up",
  "three-up",
  "four-grid",
  "full-bleed",
  "story"
]);

function cleanText(value, limit = 5000) {
  return String(value ?? "").replace(/\u0000/g, "").trim().slice(0, limit);
}

function cleanDate(value) {
  const raw = cleanText(value, 32);
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : raw;
}

function cleanPhoto(photo, index) {
  if (!photo || typeof photo !== "object" || !cleanText(photo.id, 160)) {
    throw new TypeError("Every Memory Book photo requires a stable media ID.");
  }
  return Object.freeze({
    id: cleanText(photo.id, 160),
    caption: cleanText(photo.caption, 1200),
    photoDate: cleanDate(photo.photoDate),
    source: "family-drive",
    order: Number.isFinite(Number(photo.order)) ? Number(photo.order) : index
  });
}

export function createMemoryBookManifest(input = {}) {
  const albumId = cleanText(input.albumId, 160);
  if (!albumId) throw new TypeError("A Memory Book manifest requires an album ID.");

  const photos = (Array.isArray(input.photos) ? input.photos : [])
    .map(cleanPhoto)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  const pages = (Array.isArray(input.pages) ? input.pages : []).map((page, index) => {
    const layout = ALLOWED_LAYOUTS.has(page?.layout) ? page.layout : "single-hero";
    const photoIds = Array.isArray(page?.photoIds)
      ? page.photoIds.map(id => cleanText(id, 160)).filter(Boolean)
      : [];
    const known = new Set(photos.map(photo => photo.id));
    if (photoIds.some(id => !known.has(id))) {
      throw new TypeError("A page references a photo that is not in this album manifest.");
    }
    return Object.freeze({
      id: cleanText(page?.id, 160) || "page-" + (index + 1),
      type: page?.type === "story" ? "story" : "photos",
      layout,
      photoIds: Object.freeze(photoIds),
      heading: cleanText(page?.heading, 240),
      body: cleanText(page?.body, 5000)
    });
  });

  return Object.freeze({
    schemaVersion: MEMORY_BOOK_MANIFEST_VERSION,
    albumId,
    title: cleanText(input.title, 160) || "Family Memories",
    momentDate: cleanDate(input.momentDate),
    story: cleanText(input.story, 5000),
    theme: cleanText(input.theme, 80) || "linen",
    language: input.language === "my" ? "my" : "en",
    photos: Object.freeze(photos),
    pages: Object.freeze(pages),
    updatedAt: new Date().toISOString()
  });
}

export function validateMemoryBookManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object") return ["Manifest is missing."];
  if (manifest.schemaVersion !== MEMORY_BOOK_MANIFEST_VERSION) errors.push("Unsupported manifest schema version.");
  if (!cleanText(manifest.albumId, 160)) errors.push("Album ID is missing.");
  if (!Array.isArray(manifest.photos)) errors.push("Photos must be an array.");
  if (!Array.isArray(manifest.pages)) errors.push("Pages must be an array.");
  const photoIds = new Set((manifest.photos || []).map(photo => photo?.id));
  for (const page of manifest.pages || []) {
    if (!ALLOWED_LAYOUTS.has(page?.layout)) errors.push("Page has an unsupported layout: " + String(page?.id || "unknown"));
    for (const id of page?.photoIds || []) {
      if (!photoIds.has(id)) errors.push("Page references an unknown photo: " + String(id));
    }
  }
  return errors;
}

export function buildMemoryBookPageSequence(manifest) {
  const errors = validateMemoryBookManifest(manifest);
  if (errors.length) throw new TypeError(errors.join(" "));
  return [
    { id: "front-cover", type: "cover" },
    { id: "front-endpaper", type: "endpaper" },
    ...manifest.pages,
    { id: "back-endpaper", type: "endpaper" },
    { id: "back-cover", type: "back-cover" }
  ];
}
