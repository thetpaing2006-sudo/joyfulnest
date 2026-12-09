/**
 * Converts the existing Joyfulnest Album API shape into an automatically
 * composed Memory Book. Album metadata remains the single source of truth.
 */
import { createMemoryBookManifest } from "./manifest.js";
import { chooseMemoryBookCoverTemplate } from "./cover-templates.js";

const LAYOUTS=Object.freeze({
  1:[{layout:"single-hero",count:1},{layout:"full-bleed",count:1}],
  2:[{layout:"two-up-horizontal",count:2},{layout:"two-up-vertical",count:2},{layout:"two-up",count:2}],
  3:[{layout:"three-up-feature-left",count:3},{layout:"three-up-feature-top",count:3},{layout:"three-up",count:3}],
  4:[{layout:"four-grid",count:4}]
});
function text(value){return String(value??"").trim();}
function hash(value){
  let result=2166136261;
  for(const character of String(value)){result^=character.charCodeAt(0);result=Math.imul(result,16777619);}
  return result>>>0;
}
function mediaKind(item){
  const value=text(item?.mediaType||item?.media_type).toLowerCase();
  const mime=text(item?.mimeType||item?.mime_type).toLowerCase();
  if(value==="image"||mime.startsWith("image/"))return "image";
  if(value==="video"||mime.startsWith("video/"))return "video";
  return "";
}
function hasVideoPoster(item){
  return item?.hasThumbnail===true||item?.hasThumbnail===1||item?.hasThumbnail==="1"||
    Boolean(item?.thumbnailDriveFileId||item?.thumbnail_drive_file_id);
}
function chooseAutomaticLayout(seed,pageIndex,remaining){
  const counts=remaining>=4?[4,3,3,2]:remaining===3?[3,2]:remaining===2?[2]:[1];
  const pageHash=hash(seed+"|photo-page|"+pageIndex);
  const count=counts[pageHash%counts.length];
  const options=LAYOUTS[count];
  return options[Math.floor(pageHash/options.length)%options.length];
}

/** @param {{album:object,media:object[],totalMedia?:number}} source */
export function buildMemoryBookManifestFromAlbum(source={},options={}){
  const album=source.album&&typeof source.album==="object"?source.album:{};
  if(source.truncated)throw new RangeError("The album source was truncated. Load the complete album before building its Memory Book.");
  const albumId=text(album.id);
  if(!albumId)throw new TypeError("The album source is missing its album ID.");
  const generatedAt=text(options.generatedAt)||new Date().toISOString();
  const config=album.bookConfig&&typeof album.bookConfig==="object"?album.bookConfig:{};
  const requestedLanguage=String(options.language||config.language||"my").toLowerCase();
  const language=requestedLanguage==="en"?"en":"my";
  const base=(Array.isArray(source.media)?source.media:[])
    .filter(item=>item&&typeof item==="object")
    .filter(item=>!item.moderationStatus||item.moderationStatus==="approved")
    .slice()
    .sort((a,b)=>text(a.createdAt||a.created_at).localeCompare(text(b.createdAt||b.created_at))||text(a.id).localeCompare(text(b.id)));
  const byId=new Map(base.map(item=>[text(item.id),item]).filter(([id])=>id));
  const ordered=[],seen=new Set();
  for(const id of Array.isArray(config.photoOrder)?config.photoOrder:[]){
    const key=text(id),item=byId.get(key);
    if(item&&!seen.has(key)){ordered.push(item);seen.add(key);}
  }
  for(const item of base){
    const key=text(item.id);
    if(key&&!seen.has(key)){ordered.push(item);seen.add(key);}
  }

  const excludedMedia=[],photos=[];
  for(const item of ordered){
    const kind=mediaKind(item);
    if(kind==="image"){
      photos.push({id:item.id,caption:item.caption||"",photoDate:item.photoDate||item.photo_date||null,
        mimeType:item.mimeType||item.mime_type||"image/jpeg",mediaType:"image",renderMode:"original",order:photos.length});
    }else if(kind==="video"&&hasVideoPoster(item)){
      photos.push({id:item.id,caption:item.caption||"",photoDate:item.photoDate||item.photo_date||null,
        mimeType:"image/jpeg",mediaType:"video",renderMode:"video-poster",order:photos.length});
    }else{
      excludedMedia.push({id:text(item.id),reason:kind==="video"?"video-poster-not-available":"unsupported-media-type"});
    }
  }

  const pages=[];
  let cursor=0,pageIndex=0;
  const seed=albumId+"|"+photos.map(photo=>photo.id).join("|");
  while(cursor<photos.length){
    const remaining=photos.length-cursor;
    const spec=chooseAutomaticLayout(seed,pageIndex,remaining);
    const selected=photos.slice(cursor,cursor+spec.count);
    pages.push({id:"photo-page-"+(pageIndex+1),type:"photos",layout:spec.layout,photoIds:selected.map(photo=>photo.id)});
    cursor+=selected.length;
    pageIndex++;
  }

  const coverTemplate=chooseMemoryBookCoverTemplate(seed+"|cover");
  const allowedThemes=new Set(["linen","heirloom","scrapbook","editorial","botanical"]);
  const selectedTheme=allowedThemes.has(String(options.theme||""))?String(options.theme):coverTemplate.theme;
  const coverPhotoId=photos[0]?.id||null;
  const albumNotes=text(album.aboutNotes||album.about_notes||album.story||album.description).slice(0,240);
  const manifest=createMemoryBookManifest({
    albumId,
    title:text(album.name)||"Family Memories",
    momentDate:album.momentDate||album.moment_date||null,
    story:"",
    theme:selectedTheme,
    language,
    generatedAt,
    cover:{
      style:selectedTheme,
      theme:selectedTheme,
      format:"automatic",
      templateId:coverTemplate.id,
      notes:albumNotes,
      subtitle:"",
      photoId:coverPhotoId
    },
    photos,
    pages
  });
  return Object.freeze({manifest,includedMediaCount:photos.length,excludedMedia:Object.freeze(excludedMedia)});
}
