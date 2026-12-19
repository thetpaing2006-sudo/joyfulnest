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
function parseLinks(raw){
 try{
  const arr=JSON.parse(raw);if(!normalizeHubPhotos(arr))return null;
  const seen=new Set();
  for(const p of arr){if(!validId(p.photoId)||seen.has(p.photoId))return null;seen.add(p.photoId);}
  return arr.map(({photoId,memoryId,caption})=>({photoId,memoryId,caption:caption??""}));
 }catch{return null;}
}
// A bounded batch reads link envelopes and approved media in the active family only.
export async function attachVisibleHubPhotos(db,session,posts){
 if(!posts.length)return posts;
 const rows=await db.prepare(`SELECT key,value_json FROM app_settings
  WHERE family_id=? AND scope='family' AND key IN (SELECT value FROM json_each(?))`)
  .bind(session.family_id,JSON.stringify(posts.map(p=>keyPrefix+p.id))).all();
 const links=new Map((rows.results||[]).map(x=>[x.key.slice(keyPrefix.length),parseLinks(x.value_json)]));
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
