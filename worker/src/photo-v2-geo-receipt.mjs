// 08H.7.3: optional, local-only location enrichment AFTER confirmed publication.
// Never store GPS/place names in canonical tables, change the manifest, read
// the private supplement, expose location to guests or call any fallback API.
import {extractPhotoExif} from '../../assets/js/v8/photo-exif.mjs';
import {geoConfigured,geoCoordinate,requestGeoLocation} from './geo-client.mjs';
import {memoryIntelligenceEnabled,placeLookupEnabled} from './memory-metadata.js';
import {storagePolicy} from './storage-policy.js';
import {verifyPhotoV2Schema} from './photo-v2-schema-readiness.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const primary=x=>['owner','family_admin','parent','child'].includes(x);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
const ascii=e=>{if(e?.type!==2||e.raw.length!==e.count||e.raw.at(-1)!==0)return null;let end=e.raw.length;while(end>0&&e.raw[end-1]===0)end--;return String.fromCharCode(...e.raw.subarray(0,end)).trim()||null;};
const noControls=x=>typeof x==='string'&&x.length>0&&x.length<=250&&x.trim()===x&&!/[\u0000-\u001f\u007f]/.test(x);
// Reuse the bounded and validated TIFF reader, not a second EXIF parser.
// Coordinates from the canonical archive only; never from request fields,
// private supplements, arbitrary text tags or displayed/cache derivatives.
export function photoV2ArchiveGeoPoint(bytes){
 try{
  if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>2000000)return null;
  const exif=extractPhotoExif(bytes);
  if(exif.format!=='jpeg'||!exif.hasExif)return null;
  const {dirs:{gps},littleEndian}=exif.metadata;
  const get=tag=>gps.find(e=>e.tag===tag);
  if(get(9)&&ascii(get(9))!=='A')return null; // invalid/unknown measurement status
  if(get(18)&&!['WGS-84','WGS 84','WGS84'].includes(ascii(get(18))))return null;
  const dms=(refTag,valueTag,positive,negative,limit)=>{
   const ref=ascii(get(refTag)),e=get(valueTag);
   if(![positive,negative].includes(ref)||e?.type!==5||e.count!==3||e.raw.length!==24)return null;
   const d=new DataView(e.raw.buffer,e.raw.byteOffset,e.raw.byteLength),v=[];
   for(let i=0;i<3;i++){
    const n=d.getUint32(i*8+4,littleEndian);if(!n)return null;
    v.push(d.getUint32(i*8,littleEndian)/n);
   }
   const value=v[0]+v[1]/60+v[2]/3600;
   if(v[0]>limit||v[1]>=60||v[2]>=60||value>limit)return null;
   return ref===negative?-value:value;
  };
  const latitude=dms(1,2,'N','S',90),longitude=dms(3,4,'E','W',180);
  return geoCoordinate(latitude,longitude);
 }catch{return null;}
}
// Current session + primary membership, exact committed batch and active
// delivery scope. A stale/revoked/recovering actor gets no enrichment.
// This query never obtains Drive keys, EXIF sidecars or family secrets.
const PROOF=`SELECT p.id,p.position,p.archive_sha256,p.archive_bytes
 FROM photo_v2_batches b JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
 JOIN family_members m ON m.family_id=b.family_id AND m.user_id=b.user_id AND m.status='active'
 JOIN users u ON u.id=m.user_id AND u.status='active'
 JOIN sessions s ON s.family_id=m.family_id AND s.user_id=m.user_id
 WHERE b.family_id=? AND b.user_id=? AND m.role=? AND s.id=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND m.role IN ('owner','family_admin','parent','child')
 AND (SELECT count(*) FROM family_members x WHERE x.user_id=m.user_id AND x.role<>'guest' AND x.status IN ('active','suspended'))=1
 AND b.id=? AND b.request_id=? AND b.destination=? AND b.album_id IS ? AND b.post_id IS ? AND b.audience='family' AND b.photo_count=?
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks j WHERE j.family_id=b.family_id)
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=b.family_id)
 AND (m.role NOT IN ('parent','child') OR NOT EXISTS(SELECT 1 FROM app_settings z WHERE z.key='auth.permissions.'||b.family_id||'.'||b.user_id AND z.scope='platform'
  AND CASE WHEN json_valid(z.value_json) THEN COALESCE(json_type(z.value_json,'$.denied'),'null') NOT IN ('array','null')
     OR EXISTS(SELECT 1 FROM json_each(z.value_json,'$.denied') d WHERE d.value='memoryUpload' OR (b.destination='living' AND d.value='hubPost'))
     ELSE 1 END))
 AND EXISTS(SELECT 1 FROM photo_v2_private_folders r WHERE r.family_id=b.family_id AND r.drive_account_id IS b.drive_account_id AND r.folder_id=b.private_folder_id AND r.state='ready'
  AND ((r.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=r.family_id AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>''))
   OR (r.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=r.family_id AND c.id=r.drive_account_id AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>'')))
  AND (b.destination='memory' OR EXISTS(SELECT 1 FROM hub_device_folders h WHERE h.family_id=r.family_id AND h.drive_account_id IS r.drive_account_id AND h.root_folder_id=r.root_folder_id AND h.folder_id=b.archive_folder_id AND h.state='ready')))
 AND ((b.destination='memory' AND EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.id=b.album_id AND a.family_id=b.family_id AND a.drive_account_id IS b.drive_account_id AND a.drive_folder_id=b.archive_folder_id AND a.deletion_state='active'))
 OR (b.destination='living' AND EXISTS(SELECT 1 FROM family_hub_posts h WHERE h.id=b.post_id AND h.family_id=b.family_id AND h.author_user_id=b.user_id AND h.photo_batch_id=b.id AND h.visibility='family' AND h.deleted_at IS NULL
  AND NOT EXISTS(SELECT 1 FROM app_settings j WHERE j.key='hub.audience.'||h.id AND j.family_id=h.family_id AND j.scope='family' AND j.value_json='true'))))
 ORDER BY p.position LIMIT 10`;
export function safePhotoV2GeoPlaces(raw,photoIds){
 if(!Array.isArray(raw)||raw.length<1||raw.length>photoIds.length)return [];
 const seen=new Set(),out=[];
 for(const v of raw){
  if(!v||!photoIds.includes(v.photoId)||seen.has(v.photoId)||v.source!=='joyfulnest_geo'||!noControls(v.placeName))return [];
  seen.add(v.photoId);out.push({photoId:v.photoId,placeName:v.placeName,source:'joyfulnest_geo'});
 }
 return out;
}
// Only explicit LOCAL harness injection can activate this bridge. It accepts
// a sealed / confirmed result from the guarded storage executor, not an HTTP
// endpoint for arbitrary coordinates. No retry lookups, no implicit fetch.
export function createPhotoV2GeoReceipt({enabled=false,env,familyId,geoFetcher,budgetMs=1800}={}){
 if(enabled!==true||!id(familyId)||typeof env?.DB?.prepare!=='function'||typeof geoFetcher!=='function'||!Number.isInteger(budgetMs)||budgetMs<1||budgetMs>3000)throw Error('photo-v2-geo-disabled');
 const allowed=async()=>await memoryIntelligenceEnabled(env,familyId)&&await placeLookupEnabled(env,familyId)&&(await storagePolicy(env)).geoEnabled===1;
 async function proof(s,input,p){
  if(!await verifyPhotoV2Schema(env.DB))return null;
  const r=await env.DB.prepare(PROOF).bind(familyId,s.user_id,s.role,s.session_id,p.batchId,input.requestId,input.destination,input.albumId,p.postId,p.photoIds.length).all();
  if(r?.success===false||!Array.isArray(r?.results)||r.results.length!==p.photoIds.length||
     !r.results.every((x,i)=>x.id===p.photoIds[i]&&x.position===i&&hash(x.archive_sha256)&&Number.isSafeInteger(x.archive_bytes)&&x.archive_bytes>0&&x.archive_bytes<=2000000))return null;
  return r.results;
 }
 return Object.freeze({async enrich(s,input,outcome){
  // Enrichment is entirely optional; failure must not change the durable
  // publication receipt, retry identity, provider assets or success status.
  try{
   const p=outcome?.publication,photos=input?.photos;
   if(!geoConfigured(env)||s?.family_id!==familyId||!id(s.user_id)||!id(s.session_id)||!primary(s.role)||
      input?.version!==2||input.audience!=='family'||!id(input.requestId)||
      !['memory','living'].includes(input.destination)||(input.destination==='memory'?!id(input.albumId):input.albumId!==null)||
      outcome?.state!=='sealed'||p?.published!==true||p.reused===true||!id(p.batchId)||
      (input.destination==='memory'?p.postId!==null:!id(p.postId))||
      !Array.isArray(photos)||photos.length<1||photos.length>9||!Array.isArray(p.photoIds)||p.photoIds.length!==photos.length||
      !p.photoIds.every(id)||new Set(p.photoIds).size!==photos.length)return [];
   if(!await allowed())return [];
   const before=await proof(s,input,p);if(!before)return [];
   const points=[];
   for(let i=0;i<photos.length;i++){
    const blob=photos[i]?.archive,row=before[i];
    if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size!==row.archive_bytes)return [];
    const bytes=new Uint8Array(await blob.arrayBuffer());
    if(bytes.length!==row.archive_bytes||await digest(bytes)!==row.archive_sha256)return [];
    points.push(photoV2ArchiveGeoPoint(bytes));
   }
   if(!points.some(Boolean))return [];
   // Recheck after hashing/parsing, before disclosing any rounded point.
   const equal=rows=>rows!==null&&JSON.stringify(rows)===JSON.stringify(before);
   if(!await allowed()||!equal(await proof(s,input,p)))return [];
   const controller=new AbortController(),tasks=new Map();
   const unique=points.filter(Boolean);
   for(const pt of unique)if(!tasks.has(pt.coordKey)){
    // requestGeoLocation retains its own 7s cap; the receipt has a smaller
    // batch-wide deadline. No continuation or late result is exposed.
    tasks.set(pt.coordKey,requestGeoLocation(env,pt.latitude,pt.longitude,(url,opts)=>{
     if(controller.signal.aborted)throw Error('geo-receipt-timeout');
     return geoFetcher(url,{...opts,signal:controller.signal});
    }).then(r=>r.status==='resolved'&&r.place?.source==='joyfulnest_geo'?r.place.name:null));
   }
   let timer,results;
   try{
    results=await Promise.race([Promise.all([...tasks].map(async([k,v])=>[k,await v])),new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null);},budgetMs);})]);
   }finally{clearTimeout(timer);controller.abort();}
   if(!results||!await allowed()||!equal(await proof(s,input,p)))return [];
   const places=new Map(results);
   return safePhotoV2GeoPlaces(points.flatMap((pt,i)=>{
    const r=pt&&places.get(pt.coordKey);
    return noControls(r)?[{photoId:p.photoIds[i],placeName:r,source:'joyfulnest_geo'}]:[];
   }),p.photoIds);
  }catch{return [];}
 }});
}
