/**
 * Joyfulnest Memory Book V2 — canonical manifest contract.
 * Pure functions only: no DOM, network, Drive access, or global state.
 * Stores stable media references and presentation metadata, never media bytes,
 * OAuth tokens, or public Drive URLs.
 */
export const MEMORY_BOOK_MANIFEST_VERSION = 1;
export const MEMORY_BOOK_LAYOUTS = Object.freeze([
  "single-hero","two-up","two-up-horizontal","two-up-vertical",
  "three-up","three-up-feature-left","three-up-feature-top",
  "four-grid","full-bleed","story"
]);
const ALLOWED_LAYOUTS = new Set(MEMORY_BOOK_LAYOUTS);
const MAX_PHOTOS = 500;
const MAX_PAGES = 600;

function cleanText(value, limit = 5000) {
  return String(value ?? "").replace(/\u0000/g, "").trim().slice(0, limit);
}
function cleanDate(value) {
  const raw = cleanText(value, 32);
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y,m,d] = raw.split("-").map(Number);
    const date = new Date(Date.UTC(y,m-1,d));
    return date.getUTCFullYear()===y && date.getUTCMonth()===m-1 && date.getUTCDate()===d ? raw : null;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
function stableId(value, label) {
  const id = cleanText(value,160);
  if (!id) throw new TypeError(label + " requires a stable ID.");
  return id;
}
function cleanPhoto(photo,index) {
  if (!photo || typeof photo!=="object") throw new TypeError("Every Memory Book photo must be an object.");
  const order = photo.order==null ? index : Number(photo.order);
  if (!Number.isSafeInteger(order) || order<0) throw new TypeError("Photo order must be a non-negative integer.");
  const mediaType = photo.mediaType === "video" ? "video" : "image";
  const renderMode = mediaType === "video" ? photo.renderMode : "original";
  if (mediaType === "video" && renderMode !== "video-poster") {
    throw new TypeError("Video memories require an approved poster image before they can be placed in a PDF.");
  }
  return Object.freeze({
    id:stableId(photo.id,"Every Memory Book photo"),
    caption:cleanText(photo.caption,1200),
    photoDate:cleanDate(photo.photoDate),
    mimeType:cleanText(photo.mimeType,100),
    mediaType,
    renderMode,
    source:"family-drive",
    order
  });
}
function cleanPage(page,index,photoIds) {
  if (!page || typeof page!=="object") throw new TypeError("Every Memory Book page must be an object.");
  const layout=ALLOWED_LAYOUTS.has(page.layout)?page.layout:null;
  if (!layout) throw new TypeError("Unsupported Memory Book layout: "+String(page.layout));
  const type=page.type==="story" || layout==="story" ? "story":"photos";
  const ids=(Array.isArray(page.photoIds)?page.photoIds:[]).map(id=>stableId(id,"Page photo reference"));
  if (new Set(ids).size!==ids.length) throw new TypeError("A page cannot contain the same photo more than once.");
  if (type==="story" && ids.length) throw new TypeError("Story pages cannot contain photo references.");
  const expectedPhotoCount = {"single-hero":1,"two-up":2,"two-up-horizontal":2,"two-up-vertical":2,"three-up":3,"three-up-feature-left":3,"three-up-feature-top":3,"four-grid":4,"full-bleed":1,"story":0}[layout];
  if (ids.length !== expectedPhotoCount) throw new TypeError("Layout " + layout + " requires exactly " + expectedPhotoCount + " photo reference(s).");
  if (type === "story" && layout !== "story") throw new TypeError("Story pages must use the story layout.");
  if (type !== "story" && layout === "story") throw new TypeError("Story layout must use the story page type.");
  for (const id of ids) if (!photoIds.has(id)) throw new TypeError("A page references a photo outside this album: "+id);
  return Object.freeze({id:cleanText(page.id,160)||"page-"+(index+1),type,layout,photoIds:Object.freeze(ids),heading:cleanText(page.heading,240),body:cleanText(page.body,5000)});
}

/** Create a normalized immutable manifest. Supply generatedAt for reproducible builds. */
export function createMemoryBookManifest(input={}) {
  const albumId=stableId(input.albumId,"A Memory Book manifest");
  const rawPhotos=Array.isArray(input.photos)?input.photos:[];
  const rawPages=Array.isArray(input.pages)?input.pages:[];
  if (rawPhotos.length>MAX_PHOTOS) throw new RangeError("A Memory Book supports at most "+MAX_PHOTOS+" photos.");
  if (rawPages.length>MAX_PAGES) throw new RangeError("A Memory Book supports at most "+MAX_PAGES+" pages.");
  const photos=rawPhotos.map(cleanPhoto).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  const photoIds=new Set(photos.map(photo=>photo.id));
  if (photoIds.size!==photos.length) throw new TypeError("Photo IDs must be unique within an album.");
  const pages=rawPages.map((page,index)=>cleanPage(page,index,photoIds));
  const pageIds=new Set(pages.map(page=>page.id));
  if (pageIds.size!==pages.length) throw new TypeError("Page IDs must be unique within an album.");
  const used=pages.flatMap(page=>page.photoIds);
  if (new Set(used).size!==used.length) throw new TypeError("A photo can appear on only one page in a Memory Book.");
  return Object.freeze({
    schemaVersion:MEMORY_BOOK_MANIFEST_VERSION,
    albumId,
    title:cleanText(input.title,160)||"Family Memories",
    momentDate:cleanDate(input.momentDate),
    story:cleanText(input.story,5000),
    theme:cleanText(input.theme,80)||"linen",
    language:input.language==="my"?"my":"en",
    cover:Object.freeze({style:cleanText(input.cover?.style,80)||"classic",theme:cleanText(input.cover?.theme,80)||cleanText(input.cover?.style,80)||"classic",format:cleanText(input.cover?.format,80)||"classic-frame",notes:cleanText(input.cover?.notes,1200),subtitle:cleanText(input.cover?.subtitle,240),photoId:input.cover?.photoId?stableId(input.cover.photoId,"Cover photo"):null}),
    photos:Object.freeze(photos),
    pages:Object.freeze(pages),
    generatedAt:cleanDate(input.generatedAt)||new Date().toISOString()
  });
}

export function validateMemoryBookManifest(manifest) {
  const errors=[];
  if (!manifest || typeof manifest!=="object") return ["Manifest is missing."];
  if (manifest.schemaVersion!==MEMORY_BOOK_MANIFEST_VERSION) errors.push("Unsupported manifest schema version.");
  if (!cleanText(manifest.albumId,160)) errors.push("Album ID is missing.");
  if (!Array.isArray(manifest.photos)) errors.push("Photos must be an array.");
  if (!Array.isArray(manifest.pages)) errors.push("Pages must be an array.");
  const photos=Array.isArray(manifest.photos)?manifest.photos:[];
  const pages=Array.isArray(manifest.pages)?manifest.pages:[];
  if (photos.length>MAX_PHOTOS) errors.push("Photo limit exceeded.");
  if (pages.length>MAX_PAGES) errors.push("Page limit exceeded.");
  const ids=photos.map(photo=>photo?.id), known=new Set(ids);
  if (known.size!==ids.length || ids.some(id=>!cleanText(id,160))) errors.push("Photo IDs must be present and unique.");
  for (const photo of photos) {
    if (!photo || !["image","video"].includes(photo.mediaType || "image")) errors.push("Photo media type is unsupported.");
    if (photo?.mediaType === "video" && photo?.renderMode !== "video-poster") errors.push("Video media must use an approved video poster.");
    if (photo?.source && photo.source !== "family-drive") errors.push("Memory Book media must remain in the family Drive.");
  }
  const pageIds=new Set(), used=new Set();
  for (const page of pages) {
    if (!page || !ALLOWED_LAYOUTS.has(page.layout)) { errors.push("Page has an unsupported layout: "+String(page?.id||"unknown")); continue; }
    if (!cleanText(page.id,160) || pageIds.has(page.id)) errors.push("Page IDs must be present and unique.");
    pageIds.add(page.id);
    if (!Array.isArray(page.photoIds)) { errors.push("Page photo references must be an array."); continue; }
    const expectedPhotoCount = { "single-hero":1, "two-up":2, "two-up-horizontal":2, "two-up-vertical":2, "three-up":3, "three-up-feature-left":3, "three-up-feature-top":3, "four-grid":4, "full-bleed":1, "story":0 }[page.layout];
    if (page.photoIds.length !== expectedPhotoCount) {
      errors.push("Page " + String(page.id || "unknown") + " must contain exactly " + expectedPhotoCount + " photo reference(s) for layout " + page.layout + ".");
    }
    if (page.type === "story" && page.layout !== "story") errors.push("Story pages must use the story layout.");
    if (page.type !== "story" && page.layout === "story") errors.push("Story layout must use the story page type.");
    for (const id of page.photoIds) {
      if (!known.has(id)) errors.push("Page references an unknown photo: "+String(id));
      if (used.has(id)) errors.push("Photo appears more than once in the page sequence: "+String(id));
      used.add(id);
    }
  }
  if (manifest.cover?.photoId && !known.has(manifest.cover.photoId)) errors.push("Cover references an unknown photo.");
  return [...new Set(errors)];
}
export function buildMemoryBookPageSequence(manifest) {
  const errors=validateMemoryBookManifest(manifest);
  if (errors.length) throw new TypeError(errors.join(" "));
  return Object.freeze([
    Object.freeze({id:"front-cover",type:"cover"}),
    Object.freeze({id:"front-endpaper",type:"endpaper"}),
    ...manifest.pages,
    Object.freeze({id:"back-endpaper",type:"endpaper"}),
    Object.freeze({id:"back-cover",type:"back-cover"})
  ]);
}
