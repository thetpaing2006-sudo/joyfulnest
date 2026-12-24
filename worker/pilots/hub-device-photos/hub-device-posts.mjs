// JN-V8-004C2C. Internal publication/visibility contract, not active Worker entrypoint.
import {buildDevicePhotoPlan,reserveDevicePhotos,sealDeviceBatch} from './hub-device-photos.mjs';
import {HUB_PHOTO_LIMITS as L} from './hub-device-photo-policy.mjs';
import {normalizeMemoryIntent,readMemoryIntent} from './hub-device-memory-intent.mjs';
import {rejectRepeatedPhotoHashes,requireSharedClaims,sharedAlbumReferenceStatements} from './hub-device-shared-media.mjs';
import {insertProvisionedAlbum,commitProvisionedAlbum} from './hub-device-new-album.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const require=(condition,status,message)=>{if(!condition)fail(status,message);};
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
async function actor(db,s){
 require(s&&id(s.family_id)&&id(s.user_id),401,'Unauthorized');
 const row=await db.prepare("SELECT m.role FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND m.user_id=? AND m.status='active' AND u.status='active'").bind(s.family_id,s.user_id).first();
 require(row&&row.role===s.role,403,'Active membership required');return s;
}
const member=s=>require(s.role!=='guest',403,'Device upload requires family membership');
const photoData=p=>({photoId:p.id,caption:p.caption,mediaType:'image',source:'device'});
async function rows(db,b){
 return (await db.prepare('SELECT id,position,caption,sha256,bytes,width,height,state FROM hub_device_photos WHERE batch_id=? AND family_id=? ORDER BY position').bind(b.id,b.family_id).all()).results||[];
}
const samePlan=(a,b)=>a.length===b.length&&a.every((p,i)=>['position','caption','sha256','bytes','width','height'].every(k=>p[k]===b[i][k]));
// Request payload is bound to actual bytes before any Drive operations. At most two
// concurrent uploads; failed reservations remain resumable under the same requestId.
export async function prepareDeviceBatch(db,session,{requestId,photos,memories},runtime){
 const s=await actor(db,session);member(s);
 require(id(requestId),400,'Invalid request ID');
 const intent=normalizeMemoryIntent(memories);
 require(runtime.memoryRouting||intent.mode==='off',503,'Save to Memories unavailable');
 require(runtime.sharedMedia!==true||runtime.memoryRouting,503,'Shared media service unavailable');
 require(await runtime.canPost(s)===true,403,'Posting restricted');
 require(await runtime.checkWriteAllowed(s.family_id)===true,409,'Family recovery/write lock');
 let plan;try{plan=await buildDevicePhotoPlan(photos);}catch{fail(400,'Invalid compressed photos');}
 if(runtime.sharedMedia===true)rejectRepeatedPhotoHashes(plan.photos);
 const previous=await db.prepare('SELECT * FROM hub_device_batches WHERE family_id=? AND user_id=? AND request_id=?').bind(s.family_id,s.user_id,requestId).first();
 let b,items;
 if(previous){
  b=previous;items=await rows(db,b);
  require(samePlan(items,plan.photos),409,'Reservation payload changed');
  if(runtime.memoryRouting)await runtime.memoryRouting.validatePinned(s,memories,b,await readMemoryIntent(db,s.family_id,b.id),{allowCommittedNew:typeof runtime.newAlbumProvisioner==='function'});
  if(runtime.sharedMedia===true)await requireSharedClaims(db,b,items);
  require(b.state==='sealed'||(b.state==='reserved'&&b.expires_at>runtime.clock().toISOString()),409,'Reservation unavailable');
  if(b.state==='sealed')return {batchId:b.id,photos:items.map(photoData),reused:true};
 }else{
  // Account is selected server-side only for NEW batches; retries use original account.
  const memoryIntent=runtime.memoryRouting?await runtime.memoryRouting.plan(s,memories,plan.totalBytes):undefined;
  const a=memoryIntent?memoryIntent.drive_account_id:await runtime.selectDriveAccount(s.family_id,plan.totalBytes);require(a===null||id(a),503,'Drive account unavailable');
  const r=await reserveDevicePhotos(db,s,{requestId,driveAccountId:a,photos,memoryIntent,sharedMedia:runtime.sharedMedia===true},runtime.clock());
  b={id:r.batchId,family_id:s.family_id,user_id:s.user_id,drive_account_id:a};items=r.photos;
 }
 let offset=0,error=null;
 async function next(){
  while(error===null&&offset<items.length){
   const i=offset++;
   try{
    const result=await runtime.drive.upload(s,{batchId:b.id,photoId:items[i].id,bytes:photos[i].bytes});
    require(result?.verified===true,502,'Photo not verified');
   }catch(e){error=e;}
  }
 }
 await Promise.all(Array.from({length:Math.min(L.concurrency,items.length)},next));
 if(error){if(error.moderationStatus)throw error;fail(503,'Photo preparation failed. Retry the same batch.');}
 // Album changes during the upload cannot silently seal a stale ON intent.
 if(runtime.memoryRouting&&intent.mode!=='off')await runtime.memoryRouting.validatePinned(s,memories,b,await readMemoryIntent(db,s.family_id,b.id));
 require(await runtime.checkWriteAllowed(s.family_id)===true,409,'Family recovery/write lock');
 require(await sealDeviceBatch(db,s,b.id,runtime.clock())===true,409,'Batch not fully verified');
 return {batchId:b.id,photos:items.map(photoData),reused:!!previous};
}
async function published(db,s,batchId){
 return db.prepare("SELECT l.post_id,l.payload_hash,p.deleted_at FROM hub_device_posts l JOIN family_hub_posts p ON p.id=l.post_id AND p.family_id=l.family_id WHERE l.batch_id=? AND l.family_id=? AND p.author_user_id=?").bind(batchId,s.family_id,s.user_id).first();
}
export async function publishDevicePost(db,session,{batchId,body,audience},runtime){
 const s=await actor(db,session);member(s);
 require(id(batchId)&&typeof body==='string'&&body.length<=5000&&['family','guests'].includes(audience),400,'Invalid post');
 require(await runtime.canPost(s)===true,403,'Posting restricted');
 require(await runtime.checkWriteAllowed(s.family_id)===true,409,'Family recovery/write lock');
 const payload=await digest(JSON.stringify({body:body.trim(),audience}));
 const retry=async()=>{
  const old=await published(db,s,batchId);
  if(!old)return null;
  require(!old.deleted_at&&old.payload_hash===payload,409,'Post already published or removed');
  return {postId:old.post_id,reused:true};
 };
 const old=await retry();if(old)return old;
 const b=await db.prepare("SELECT * FROM hub_device_batches WHERE id=? AND family_id=? AND user_id=? AND state='sealed'").bind(batchId,s.family_id,s.user_id).first();
 require(b,404,'Verified batch not found');
 let memoryIntent;
 require(runtime.sharedMedia!==true||runtime.memoryRouting,503,'Shared media service unavailable');
 if(runtime.memoryRouting){
  memoryIntent=await readMemoryIntent(db,s.family_id,b.id);
  require(memoryIntent&&(memoryIntent.mode==='off'||(runtime.sharedMedia===true&&(memoryIntent.mode==='existing'||(memoryIntent.mode==='new'&&typeof runtime.newAlbumProvisioner==='function')))),503,'Memories publication not ready');
  if(memoryIntent.mode==='existing')await runtime.memoryRouting.validatePinned(s,{saveToMemories:true,albumId:memoryIntent.album_id},b,memoryIntent);
 }
 const photoRows=await rows(db,b);
 require(photoRows.length===b.photo_count&&photoRows.every(p=>p.state==='verified'),409,'Incomplete photo batch');
 if(runtime.sharedMedia===true)await requireSharedClaims(db,b,photoRows);
 const postId=crypto.randomUUID();
 try{
  let provisioned;
  if(memoryIntent?.mode==='new'){
   await runtime.memoryRouting.validatePinned(s,{saveToMemories:true,albumName:memoryIntent.album_name},b,memoryIntent);
   provisioned=await runtime.newAlbumProvisioner(s,b,memoryIntent);
   require(await runtime.canPost(s)===true,403,'Posting restricted');
  }
  require(await runtime.checkWriteAllowed(s.family_id)===true,409,'Family recovery/write lock');
  const now=runtime.clock().toISOString();
  await db.batch([
   db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,updated_at) VALUES(?,?,?,?,'family',?,?)").bind(postId,s.family_id,s.user_id,body.trim(),now,now),
   ...(provisioned?[insertProvisionedAlbum(db,b,memoryIntent,provisioned,now)]:[]),
   ...(runtime.sharedMedia===true&&memoryIntent?.mode!=='off'&&memoryIntent?sharedAlbumReferenceStatements(db,b,memoryIntent,photoRows,provisioned):[]),
   db.prepare("INSERT INTO hub_device_posts(post_id,family_id,batch_id,payload_hash) VALUES(?,?,?,?)").bind(postId,s.family_id,batchId,payload),
   ...(provisioned?[commitProvisionedAlbum(db,b,provisioned)]:[]),
   ...(audience==='guests'?[db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,'true','family',?,?,?)").bind('hub.audience.'+postId,s.family_id,s.user_id,now)]:[]),
   db.prepare("INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,?,?,'family_post',?,?,?)").bind(crypto.randomUUID(),s.family_id,s.user_id,postId,now,now)
  ]);
 }catch(e){
  // A concurrent successful request can win the unique batch link. Never publish twice.
  const r=await retry();if(r)return r;throw e;
 }
 return {postId,reused:false};
}
// The public list never receives storage IDs, account IDs, hashes or original bytes.
// Use with the existing Worker post list, which retains legacy filters and pagination.
export async function attachDevicePosts(db,session,posts){
 const s=await actor(db,session);require(Array.isArray(posts)&&posts.length<=100&&posts.every(p=>id(p.id)),400,'Invalid post list');
 if(!posts.length)return posts;
 const {results=[]}=await db.prepare(`SELECT l.post_id,p.id,p.position,p.caption,p.state,b.photo_count,b.state AS batch_state,
 h.deleted_at,h.visibility,au.key AS shared,m.status AS author_status,u.status AS user_status,t.batch_id AS target
 FROM hub_device_posts l JOIN family_hub_posts h ON h.id=l.post_id AND h.family_id=l.family_id
 JOIN hub_device_batches b ON b.id=l.batch_id AND b.family_id=l.family_id
 LEFT JOIN hub_device_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
 LEFT JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 LEFT JOIN family_members m ON m.family_id=h.family_id AND m.user_id=h.author_user_id
 LEFT JOIN users u ON u.id=h.author_user_id
 LEFT JOIN app_settings au ON au.key='hub.audience.'||h.id AND au.family_id=h.family_id AND au.scope='family' AND au.value_json='true'
 WHERE l.family_id=? AND l.post_id IN(SELECT value FROM json_each(?)) ORDER BY l.post_id,p.position`).bind(s.family_id,JSON.stringify(posts.map(p=>p.id))).all();
 const map=new Map();for(const r of results){if(!map.has(r.post_id))map.set(r.post_id,[]);map.get(r.post_id).push(r);}
 return posts.flatMap(p=>{
  const hits=map.get(p.id);if(!hits)return [p];
  const x=hits[0];
  if(x.deleted_at||x.visibility!=='family'||x.author_status!=='active'||x.user_status!=='active'||(s.role==='guest'&&!x.shared)||!x.target||x.batch_state!=='sealed'||hits.length!==x.photo_count||hits.some((r,i)=>!r.id||r.state!=='verified'||r.position!==i))return [];
  return [{...p,photos:hits.map(photoData)}];
 });
}
// Reauthorize every media request, including guest audience and deleted/disabled author.
export async function readDevicePostPhoto(db,session,{postId,photoId},runtime){
 const s=await actor(db,session);require(id(postId)&&id(photoId),400,'Invalid photo');
 const p=await db.prepare(`SELECT p.*,b.state AS batch_state,b.drive_account_id,t.root_folder_id,t.folder_id
 FROM hub_device_posts l JOIN family_hub_posts h ON h.id=l.post_id AND h.family_id=l.family_id
 JOIN hub_device_batches b ON b.id=l.batch_id AND b.family_id=l.family_id
 JOIN hub_device_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
 JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 JOIN family_members m ON m.family_id=h.family_id AND m.user_id=h.author_user_id AND m.status='active'
 JOIN users u ON u.id=h.author_user_id AND u.status='active'
 WHERE l.family_id=? AND l.post_id=? AND p.id=? AND h.deleted_at IS NULL AND h.visibility='family' AND b.state='sealed' AND p.state='verified'
 AND (?=0 OR EXISTS(SELECT 1 FROM app_settings a WHERE a.key='hub.audience.'||h.id AND a.scope='family' AND a.family_id=h.family_id AND a.value_json='true'))`).bind(s.family_id,postId,photoId,s.role==='guest'?1:0).first();
 require(p,404,'Photo not found');
 const data=await runtime.drive.readVerifiedPhoto({id:p.batch_id,family_id:p.family_id,state:p.batch_state,drive_account_id:p.drive_account_id},p);
 // Re-check access after potentially slow Drive delivery, before returning bytes.
 const visible=await attachDevicePosts(db,s,[{id:postId}]);
 require(visible[0]?.photos?.some(x=>x.photoId===photoId),404,'Photo not found');
 return new Response(data,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});
}
