/**
 * Converts the existing Joyfulnest Album API shape into the V2 book manifest.
 * This module is pure: it never fetches media or exposes Drive file IDs/URLs.
 */
import { createMemoryBookManifest } from "./manifest.js";

const OLD_STYLE_SEQUENCES = Object.freeze({
  classic:["single","two-vertical","three-feature-left"],
  scrapbook:["three-feature-top","two-horizontal","single"],
  editorial:["single","two-horizontal","three-feature-left"],
  botanical:["two-vertical","three-feature-top","single"],
  automatic:["single","two-horizontal","three-feature-left"]
});
const LAYOUTS = Object.freeze({
  single:{layout:"single-hero",count:1},
  "single-hero":{layout:"single-hero",count:1},
  "full-bleed":{layout:"full-bleed",count:1},
  "two-horizontal":{layout:"two-up-horizontal",count:2},
  "two-vertical":{layout:"two-up-vertical",count:2},
  "two-up":{layout:"two-up",count:2},
  "two-up-horizontal":{layout:"two-up-horizontal",count:2},
  "two-up-vertical":{layout:"two-up-vertical",count:2},
  "three-feature-left":{layout:"three-up-feature-left",count:3},
  "three-feature-top":{layout:"three-up-feature-top",count:3},
  "three-up":{layout:"three-up",count:3},
  "four-grid":{layout:"four-grid",count:4}
});

function text(value) {
  return String(value ?? "").trim();
}
function mediaKind(item) {
  const value=text(item?.mediaType || item?.media_type).toLowerCase();
  const mime=text(item?.mimeType || item?.mime_type).toLowerCase();
  if (value==="image" || mime.startsWith("image/")) return "image";
  if (value==="video" || mime.startsWith("video/")) return "video";
  return "";
}
function hasVideoPoster(item) {
  return item?.hasThumbnail===true || item?.hasThumbnail===1 ||
    item?.hasThumbnail==="1" || Boolean(item?.thumbnailDriveFileId || item?.thumbnail_drive_file_id);
}
function legacyLayout(style,index) {
  const sequence=OLD_STYLE_SEQUENCES[style] || OLD_STYLE_SEQUENCES.automatic;
  return sequence[index % sequence.length];
}
function chooseLayout(requested,style,pageIndex,remaining) {
  let spec=LAYOUTS[text(requested)] || LAYOUTS[legacyLayout(style,pageIndex)];
  if (!spec) spec=LAYOUTS.single;
  if (spec.count>remaining) {
    if (remaining>=4) return LAYOUTS["four-grid"];
    if (remaining===3) return LAYOUTS["three-up"];
    if (remaining===2) return LAYOUTS["two-up"];
    return LAYOUTS["single"];
  }
  return spec;
}

/**
 * @param {{album:object,media:object[],totalMedia?:number}} source
 * @param {{language?:"my"|"en",generatedAt?:string}} options
 * @returns {{manifest:object,excludedMedia:object[]}}
 */
export function buildMemoryBookManifestFromAlbum(source={},options={}) {
  const album=source.album && typeof source.album==="object" ? source.album : {};
  if (source.truncated) throw new RangeError("The album source was truncated. Load the complete album before building its Memory Book.");
  const albumId=text(album.id);
  if (!albumId) throw new TypeError("The album source is missing its album ID.");
  const rawMedia=Array.isArray(source.media) ? source.media : [];
  const config=album.bookConfig && typeof album.bookConfig==="object" ? album.bookConfig : {};
  const style=text(album.bookStyle || album.book_style || "automatic").toLowerCase();
  const base=rawMedia
    .filter(item=>item && typeof item==="object")
    .filter(item=>!item.moderationStatus || item.moderationStatus==="approved")
    .slice()
    .sort((a,b)=>text(a.createdAt || a.created_at).localeCompare(text(b.createdAt || b.created_at)) || text(a.id).localeCompare(text(b.id)));

  const byId=new Map(base.map(item=>[text(item.id),item]).filter(([id])=>id));
  const ordered=[];
  const seen=new Set();
  for (const id of Array.isArray(config.photoOrder) ? config.photoOrder : []) {
    const key=text(id);
    const item=byId.get(key);
    if (item && !seen.has(key)) { ordered.push(item); seen.add(key); }
  }
  for (const item of base) {
    const key=text(item.id);
    if (key && !seen.has(key)) { ordered.push(item); seen.add(key); }
  }

  const excludedMedia=[];
  const photos=[];
  for (const item of ordered) {
    const kind=mediaKind(item);
    if (kind==="image") {
      photos.push({
        id:item.id,
        caption:item.caption || "",
        photoDate:item.photoDate || item.photo_date || null,
        mimeType:item.mimeType || item.mime_type || "image/jpeg",
        mediaType:"image",
        renderMode:"original",
        order:photos.length
      });
    } else if (kind==="video" && hasVideoPoster(item)) {
      photos.push({
        id:item.id,
        caption:item.caption || "",
        photoDate:item.photoDate || item.photo_date || null,
        mimeType:"image/jpeg",
        mediaType:"video",
        renderMode:"video-poster",
        order:photos.length
      });
    } else {
      excludedMedia.push({
        id:text(item.id),
        reason:kind==="video" ? "video-poster-not-available" : "unsupported-media-type"
      });
    }
  }

  const pages=[];
  const story=text(album.story || album.aboutNotes || album.about_notes || album.description);
  if (story) {
    pages.push({
      id:"story-intro",
      type:"story",
      layout:"story",
      photoIds:[],
      heading:text(album.name) || "Family Memories",
      body:story
    });
  }

  const requestedLayouts=Array.isArray(config.pageLayouts) ? config.pageLayouts : [];
  let cursor=0;
  let pageIndex=0;
  while (cursor<photos.length) {
    const remaining=photos.length-cursor;
    const spec=chooseLayout(requestedLayouts[pageIndex],style,pageIndex,remaining);
    const selected=photos.slice(cursor,cursor+spec.count);
    pages.push({
      id:"photo-page-"+(pageIndex+1),
      type:"photos",
      layout:spec.layout,
      photoIds:selected.map(photo=>photo.id)
    });
    cursor+=selected.length;
    pageIndex++;
  }

  const coverPhotoId=photos.some(photo=>photo.id===config.coverPhotoId)
    ? config.coverPhotoId : (photos[0]?.id || null);
  const manifest=createMemoryBookManifest({
    albumId,
    title:text(album.name) || "Family Memories",
    momentDate:album.momentDate || album.moment_date || null,
    story,
    theme:style || "automatic",
    language:options.language==="my" ? "my" : "en",
    generatedAt:options.generatedAt,
    cover:{
      style:text(config.coverTheme || config.coverStyle) || "heirloom",
      theme:text(config.coverTheme || config.coverStyle) || "heirloom",
      format:text(config.coverFormat) || "classic-frame",
      notes:text(album.aboutNotes || album.about_notes || album.description || ""),
      subtitle:text(config.coverSubtitle || album.coverSubtitle || ""),
      photoId:coverPhotoId
    },
    photos,
    pages
  });
  return Object.freeze({
    manifest,
    includedMediaCount:photos.length,
    excludedMedia:Object.freeze(excludedMedia)
  });
}
