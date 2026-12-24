// C2B: internal adapter. Never import into production Worker until recovery locks,
// folder registry, moderation service, publication, cleanup and role UAT are wired.
import {buildDevicePhotoPlan,recordDeviceAllocation,verifyDevicePhoto} from './hub-device-photos.mjs';
import {HUB_PHOTO_LIMITS} from './hub-device-photo-policy.mjs';
const API='https://www.googleapis.com/drive/v3/files';
const UPLOAD='https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
const FIELDS='id,parents,trashed,mimeType,size,appProperties';
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const nowIso=clock=>clock().toISOString();
const member="EXISTS(SELECT 1 FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.user_id=? AND fm.role<>'guest' AND fm.status='active' AND u.status='active')";
const binding=(b,p)=>({joyfulnestPurpose:'hub-device-photo',familyId:b.family_id,batchId:b.id,photoId:p.id});
const equalProps=(a,b)=>!!a&&Object.keys(b).every(k=>a[k]===b[k]);
const sameTarget=(a,b)=>a.drive_account_id===b.drive_account_id&&a.root_folder_id===b.root_folder_id&&a.folder_id===b.folder_id;
const sameBytes=(a,b)=>a.sha256===b.sha256&&a.bytes===b.bytes&&a.width===b.width&&a.height===b.height;
async function boundedBytes(response,max){
 check(response.ok,'Drive photo readback unavailable');
 check(response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()==='image/webp','Invalid Drive readback MIME');
 const length=response.headers.get('content-length');
 if(length!==null)check(/^\d+$/.test(length)&&Number(length)<=max,'Oversized Drive readback');
 check(response.body,'Missing Drive readback');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;check(size<=max,'Oversized Drive readback');chunks.push(value);}
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 const out=new Uint8Array(size);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.length;}return out;
}
function multipart(meta,bytes){
 const boundary='jn_'+crypto.randomUUID().replaceAll('-','');
 // Random boundary cannot be derived from image bytes. Metadata contains no original filename.
 const enc=new TextEncoder(),head=enc.encode('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: image/webp\r\n\r\n'),tail=enc.encode('\r\n--'+boundary+'--\r\n');
 const body=new Uint8Array(head.length+bytes.length+tail.length);body.set(head);body.set(bytes,head.length);body.set(tail,head.length+bytes.length);
 return {body,contentType:'multipart/related; boundary='+boundary};
}
// Runtime dependencies are deliberately required, not defaulted to fetch.
// request receives explicit family scope and must call existing budgetedDriveFetch.
// resolveTarget uses server-owned account/folder registry and returns exact account, root, folder, token;
// it must never use the current active account as fallback.
export function createDeviceDriveAdapter({db,request,resolveTarget,checkWriteAllowed,checkCapacity,approvePhoto,clock=()=>new Date()}){
 check(db&&[request,resolveTarget,checkWriteAllowed,checkCapacity,approvePhoto,clock].every(x=>typeof x==='function'),'Missing required storage adapter dependency');
 async function activeBatch(session,batchId){
  check(session&&session.role!=='guest'&&[session.family_id,session.user_id,batchId].every(id),'Member required');
  const b=await db.prepare("SELECT * FROM hub_device_batches WHERE id=? AND family_id=? AND user_id=? AND state='reserved' AND expires_at>? AND "+member).bind(batchId,session.family_id,session.user_id,nowIso(clock),session.family_id,session.user_id).first();
  check(b,'Active reservation required');return b;
 }
 async function target(b){
  const resolved=await resolveTarget(b.family_id,b.drive_account_id);
  check(resolved&&resolved.drive_account_id===b.drive_account_id&&id(resolved.root_folder_id)&&id(resolved.folder_id)&&resolved.root_folder_id!==resolved.folder_id&&typeof resolved.token==='string'&&resolved.token.length>0,'Pinned Drive account/folder unavailable');
  const t=await db.prepare('SELECT * FROM hub_device_drive_targets WHERE batch_id=? AND family_id=?').bind(b.id,b.family_id).first();
  if(t)check(sameTarget(t,resolved),'Pinned Drive target changed');
  return {...resolved,pinned:!!t};
 }
 async function send(b,t,url,options={}){
  return request(b.family_id,url,{...options,headers:{Authorization:'Bearer '+t.token,...options.headers},signal:AbortSignal.timeout(15000)},'hub-device-photo');
 }
 const url=(file,suffix='')=>API+'/'+encodeURIComponent(file)+suffix;
 const metaUrl=file=>url(file,'?fields='+encodeURIComponent(FIELDS));
 async function verifyFolder(b,t){
  const r=await send(b,t,metaUrl(t.folder_id));check(r.ok,'Living Room Drive folder unavailable');
  const m=await r.json();
  check(m.id===t.folder_id&&m.trashed===false&&m.mimeType==='application/vnd.google-apps.folder'&&Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===t.root_folder_id&&equalProps(m.appProperties,{joyfulnestPurpose:'hub-device-folder',familyId:b.family_id}),'Invalid Living Room Drive folder');
 }
 async function pin(b,t){
  if(t.pinned)return;
  check(await checkWriteAllowed(b.family_id)===true,'Family recovery/write lock');
  await db.prepare("INSERT INTO hub_device_drive_targets(batch_id,family_id,drive_account_id,root_folder_id,folder_id) SELECT id,family_id,drive_account_id,?,? FROM hub_device_batches WHERE id=? AND family_id=? AND state='reserved' AND expires_at>? AND "+member+" ON CONFLICT(batch_id) DO NOTHING").bind(t.root_folder_id,t.folder_id,b.id,b.family_id,nowIso(clock),b.family_id,b.user_id).run();
  const stored=await db.prepare('SELECT * FROM hub_device_drive_targets WHERE batch_id=? AND family_id=?').bind(b.id,b.family_id).first();
  check(stored&&sameTarget(stored,t),'Pinned Drive target conflict');
 }
 async function inspect(b,t,p,{allowAbsent=false}={}){
  const r=await send(b,t,metaUrl(p.drive_file_id));
  if(allowAbsent&&r.status===404)return null;
  check(r.ok,'Drive file metadata unavailable');
  const m=await r.json();
  check(m.id===p.drive_file_id&&m.trashed===false&&m.mimeType==='image/webp'&&String(m.size)===String(p.bytes)&&Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===t.folder_id&&equalProps(m.appProperties,binding(b,p)),'Drive file identity mismatch');
  const bytes=await boundedBytes(await send(b,t,url(p.drive_file_id,'?alt=media')),Math.min(p.bytes,HUB_PHOTO_LIMITS.maxBytes));
  const plan=(await buildDevicePhotoPlan([{bytes,mime:'image/webp',caption:''}])).photos[0];
  check(sameBytes(p,plan),'Drive file checksum mismatch');
  return bytes;
 }
 async function upload(session,{batchId,photoId,bytes}){
  check(id(photoId),'Invalid photo identifier');
  // Copy the bounded data so caller mutation cannot race validation and upload.
  check(ArrayBuffer.isView(bytes)||bytes instanceof ArrayBuffer,'Invalid photo bytes');
  const view=bytes instanceof ArrayBuffer?new Uint8Array(bytes):new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  check(view.byteLength<=HUB_PHOTO_LIMITS.maxBytes,'Oversized photo');
  const data=new Uint8Array(view);
  const plan=(await buildDevicePhotoPlan([{bytes:data,mime:'image/webp',caption:''}])).photos[0];
  let b=await activeBatch(session,batchId);
  let p=await db.prepare('SELECT * FROM hub_device_photos WHERE id=? AND batch_id=? AND family_id=?').bind(photoId,b.id,b.family_id).first();
  check(p&&sameBytes(p,plan),'Reservation photo mismatch');
  check(await checkWriteAllowed(b.family_id)===true,'Family recovery/write lock');
  // Readback of an already verified object is deliberately repeated on retry.
  const t=await target(b);await verifyFolder(b,t);await pin(b,t);
  if(p.state==='verified'){await inspect(b,t,p);return {photoId,verified:true,reused:true};}
  if(p.state==='allocated'){
   const found=await inspect(b,t,p,{allowAbsent:true});
   if(found){check(await checkWriteAllowed(b.family_id)===true,'Family recovery/write lock');check(await verifyDevicePhoto(db,session,{batchId,photoId,driveFileId:p.drive_file_id,observedBytes:found},clock()),'Verification rejected');return {photoId,verified:true,reused:true};}
  }
  const moderation=await approvePhoto(data);
  const approved=moderation===true||(moderation?.approved===true&&moderation?.status==='approved');
  if(!approved){
   const reasons=new Set(['sexual-content','graphic-violence','child-protection','child-protection-review','uncertain-content','moderation-unavailable','unsupported-image','unsafe-content']);
   const status=['blocked','review','unavailable'].includes(moderation?.status)?moderation.status:moderation===false?'review':'unavailable';
   const reason=moderation===false?'uncertain-content':reasons.has(moderation?.reason)?moderation.reason:'moderation-unavailable';
   const ownerReviewUnavailable=status==='review'||reason==='child-protection-review'||reason==='uncertain-content';
   throw Object.assign(Error('Photo moderation did not approve this image.'),{
    status:status==='blocked'?422:503,
    moderationStatus:status,
    moderationReason:reason,
    moderationCode:ownerReviewUnavailable?'photo-owner-review-unavailable':status==='blocked'?'photo-moderation-rejected':'photo-moderation-unavailable'
   });
  }
  check(await checkCapacity(b.family_id,t.token,p.bytes)===true,'Family Drive capacity unavailable');
  b=await activeBatch(session,batchId);check(await checkWriteAllowed(b.family_id)===true,'Family recovery/write lock');
  if(p.state==='reserved'){
   const ids=await send(b,t,API+'/generateIds?count=1&space=drive&type=files');
   check(ids.ok,'Drive file ID allocation failed');const result=await ids.json();
   check(Array.isArray(result.ids)&&result.ids.length===1&&id(result.ids[0]),'Invalid allocated Drive file ID');
   // Persist ID before writing. Lost DB response means never send an unrecorded upload.
   check(await recordDeviceAllocation(db,session,{batchId,photoId,driveFileId:result.ids[0]},clock()),'Allocation lost; retry');
   p={...p,state:'allocated',drive_file_id:result.ids[0]};
  }
  await activeBatch(session,batchId);
  check(await checkWriteAllowed(b.family_id)===true,'Family recovery/write lock');
  const current=await target(b);check(sameTarget(t,current),'Pinned Drive target changed');
  const payload=multipart({id:p.drive_file_id,name:'jn-hub-'+p.id+'.webp',mimeType:'image/webp',parents:[t.folder_id],appProperties:binding(b,p)},data);
  // No blind replay. If POST succeeds but the response is lost, retry by the same preallocated ID.
  const response=await send(b,current,UPLOAD,{method:'POST',headers:{'Content-Type':payload.contentType},body:payload.body});
  if(response.ok){const result=await response.json();check(result.id===p.drive_file_id,'Drive response identity mismatch');}
  else check(response.status===409,'Drive upload not confirmed; retry reservation');
  const observed=await inspect(b,current,p);
  check(await checkWriteAllowed(b.family_id)===true,'Family recovery/write lock');
  check(await verifyDevicePhoto(db,session,{batchId,photoId,driveFileId:p.drive_file_id,observedBytes:observed},clock()),'Verification rejected');
  return {photoId,verified:true,reused:response.status===409};
 }
 // Internal recovery readback. Caller is the authorized recovery job, not a client.
 async function readVerifiedPhoto(b,p){
  check(b.state==='sealed'&&p.state==='verified'&&b.id===p.batch_id&&b.family_id===p.family_id,'Unsealed recovery photo');
  const t=await target(b);check(t.pinned&&p.root_folder_id===t.root_folder_id&&p.folder_id===t.folder_id,'Missing or changed recovery Drive target');
  await verifyFolder(b,t);return await inspect(b,t,p);
 }
 async function verifyRecoveryPhoto(b,p){await readVerifiedPhoto(b,p);return true;}
 return {upload,verifyRecoveryPhoto,readVerifiedPhoto};
}
