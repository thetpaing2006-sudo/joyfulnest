/* JN-V8-004B. Pilot-only ordered references to approved existing family photos.
   Never uploads media; live enablement requires recovery/merge/delete audit. */
export const hubPhotosEnabled=env=>env.HUB_MULTI_PHOTO_PILOT==="true";
const keyPrefix="hub.photos.";
const limit=9,captionLimit=300;
const validId=x=>typeof x==="string"&&x.length>0&&x.length<=128&&!/[\u0000-\u001f]/.test(x);
const validPhotoType=x=>x==="image"; // Same production family_media media_type as memory upload.
export function normalizeHubPhotos(value){
 if(!Array.isArray(value)||value.length<1||value.length>limit)return null;
 const seen=new Set(),out=[];
 for(const item of value){
  if(!item||!validId(item.memoryId)||seen.has(item.memoryId)||(item.caption!==undefined&&(typeof item.caption!=="string"||item.caption.length>captionLimit)))return null;
  seen.add(item.memoryId);out.push({memoryId:item.memoryId,caption:item.caption??""});
 }
 return out;
}
export async function prepareHubPhotoLinks(db,session,value){
 const requested=normalizeHubPhotos(value);if(!requested)return null;
 const rows=await db.prepare(`SELECT m.id,m.media_type AS mediaType
  FROM family_media m
  WHERE m.family_id=? AND m.moderation_status='approved' AND m.media_type='image'
  AND m.id IN (SELECT value FROM json_each(?))
  AND (?=0 OR EXISTS(SELECT 1 FROM app_settings a WHERE a.key='album.audience.'||m.album_id AND a.family_id=m.family_id AND a.scope='family' AND a.value_json='true'))`)
  .bind(session.family_id,JSON.stringify(requested.map(x=>x.memoryId)),session.role==="guest"?1:0).all();
 const byId=new Map((rows.results||[]).map(r=>[r.id,r]));
 if(requested.some(x=>!validPhotoType(byId.get(x.memoryId)?.mediaType)))return null;
 return requested.map(x=>({photoId:crypto.randomUUID(),...x,mediaType:"image"}));
}
export function hubPhotoLinksStatement(db,session,postId,photos,now){
 return db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,?,'family',?,?,?)")
 .bind(keyPrefix+postId,JSON.stringify(photos.map(({photoId,memoryId,caption})=>({photoId,memoryId,caption}))),session.family_id,session.user_id,now);
}
export function parseLinks(raw){
 try{
  const arr=JSON.parse(raw);if(!Array.isArray(arr)||arr.length<1||arr.length>limit)return null;
  const seen=new Set();
  for(const p of arr){if(!p||!validId(p.photoId)||!validId(p.memoryId)||typeof p.caption!=="string"||p.caption.length>captionLimit||seen.has(p.photoId))return null;seen.add(p.photoId);}
  return arr.map(({photoId,memoryId,caption})=>({photoId,memoryId,caption:caption??""}));
 }catch{return null;}
}
const HUB_PHOTOS_CACHE_TTL_MS=60000;
const hubPhotosCache=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
export function invalidateHubPhotosCache(familyId,postId=null){
 if(!familyId){hubPhotosCache.clear();return;}
 if(postId){hubPhotosCache.delete(familyId+":"+postId);return;}
 const p=familyId+":";
 for(const k of hubPhotosCache.keys()){if(k.startsWith(p))hubPhotosCache.delete(k);}
}
// A bounded batch reads link envelopes and approved media in the active family only.
export async function attachVisibleHubPhotos(db,session,posts){
 if(!posts.length)return posts;
 const useCache=inWorkersRuntime(),now=Date.now(),links=new Map(),missing=[];
 for(const p of posts){
  const ck=session.family_id+":"+p.id;
  if(useCache){
   const hit=hubPhotosCache.get(ck);
   if(hit&&hit.until>now){if(hit.value!==null)links.set(p.id,hit.value);continue;}
  }
  missing.push(p.id);
 }
 if(missing.length){
  const rows=await db.prepare(`SELECT key,value_json FROM app_settings
   WHERE family_id=? AND scope='family' AND key IN (SELECT value FROM json_each(?))`)
   .bind(session.family_id,JSON.stringify(missing.map(id=>keyPrefix+id))).all();
  const found=new Set();
  for(const x of rows.results||[]){
   const pid=x.key.slice(keyPrefix.length);
   const parsed=parseLinks(x.value_json);
   found.add(pid);
   links.set(pid,parsed);
   if(useCache)hubPhotosCache.set(session.family_id+":"+pid,{value:parsed,until:now+HUB_PHOTOS_CACHE_TTL_MS});
  }
  if(useCache){
   for(const pid of missing){if(!found.has(pid))hubPhotosCache.set(session.family_id+":"+pid,{value:null,until:now+HUB_PHOTOS_CACHE_TTL_MS});}
   if(hubPhotosCache.size>2000){for(const [k,v] of hubPhotosCache){if(v.until<=now)hubPhotosCache.delete(k);}}
  }
 }
 if(!links.size)return posts;
 const ids=[...new Set([...links.values()].flatMap(a=>(a||[]).map(p=>p.memoryId)))];
 let allowed=new Set();
 if(ids.length){
  const media=await db.prepare(`SELECT id FROM family_media
   WHERE family_id=? AND moderation_status='approved' AND media_type='image'
   AND id IN (SELECT value FROM json_each(?))`).bind(session.family_id,JSON.stringify(ids)).all();
  allowed=new Set((media.results||[]).map(x=>x.id));
 }
 const result=[];
 for(const p of posts){
  if(!links.has(p.id)){result.push(p);continue;}
  const link=links.get(p.id),photos=(link||[]).filter(x=>allowed.has(x.memoryId)).map(x=>({...x,mediaType:"image"}));
  // Match legacy linked-post behavior: guest sees nothing when a linked image is no longer approved.
  if(session.role==="guest"&&(!link||photos.length!==link.length))continue;
  result.push({...p,photos});
 }
 return result;
}
export function hubPhotoMediaId(post,photoId){
 if(typeof photoId!=="string"||!validId(photoId))return null;
 return post?.photos?.find(p=>p.photoId===photoId)?.memoryId||null;
}

// Recovery snapshots must retain ordered attachment IDs, captions and the exact audience.
// Old post rows without multi-photo links remain byte-compatible with version-1 manifests.
export async function withRecoveryHubPhotos(db,family,posts){
 if(!posts.length)return posts;
 const settings=await db.prepare(`SELECT p.key,p.value_json, l.value_json AS legacy_json,a.value_json AS audience_json
 FROM app_settings p
 LEFT JOIN app_settings l ON l.key='hub.memory.'||substr(p.key,12) AND l.family_id=p.family_id AND l.scope='family'
 LEFT JOIN app_settings a ON a.key='hub.audience.'||substr(p.key,12) AND a.family_id=p.family_id AND a.scope='family'
 WHERE p.family_id=? AND p.scope='family' AND p.key IN (SELECT value FROM json_each(?))`)
  .bind(family,JSON.stringify(posts.map(p=>keyPrefix+p.id))).all();
 const links=new Map();
 for(const row of settings.results||[]){
  const photos=parseLinks(row.value_json);
  if(!photos)throw Error("Invalid multi-photo recovery data");
  let legacy;try{legacy=JSON.parse(row.legacy_json);}catch{throw Error("Invalid legacy photo recovery data");}
  if(legacy!==photos[0].memoryId)throw Error("Multi-photo recovery primary mismatch");
  links.set(row.key.slice(keyPrefix.length),{photos,legacyMemoryId:legacy,audience:row.audience_json==='true'?'guests':'family'});
 }
 return posts.map(p=>links.has(p.id)?{...p,hubPhotoLinks:links.get(p.id)}:p);
}
// Duplicate-merge is part of the existing atomic memory deletion job. Preserve the
// identity of both photo slots (and their captions) even when bytes deduplicate.
export function remapHubPhotoLinksStatement(db,family,drop,keep,job){
 const safe="CASE WHEN json_valid(value_json) THEN value_json ELSE '[]' END";
 const ref="CASE WHEN j.type='object' THEN json_extract(j.value,'$.memoryId') END";
 return db.prepare(`UPDATE app_settings SET value_json=(
   SELECT json_group_array(json(item)) FROM (
    SELECT CASE WHEN ${ref}=? THEN json_set(j.value,'$.memoryId',?) ELSE j.value END AS item
    FROM json_each(${safe}) j ORDER BY CAST(j.key AS INTEGER)
   )
  )
  WHERE family_id=? AND scope='family' AND key LIKE 'hub.photos.%'
   AND json_type(${safe})='array'
   AND NOT EXISTS(SELECT 1 FROM json_each(${safe}) j WHERE j.type<>'object')
   AND EXISTS(SELECT 1 FROM json_each(${safe}) j WHERE ${ref}=?)
   AND EXISTS(SELECT 1 FROM memory_delete_jobs WHERE id=? AND family_id=?)`)
  .bind(drop,keep,family,drop,job,family);
}
