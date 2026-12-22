// JN-V8-004C2A — fixture-only device photo reservation contract.
// No routes, network, scheduler, migrations or final publication are wired.
import {validateHubPhotoBatch} from './hub-device-photo-policy.mjs';
import {exactIntent,readMemoryIntent,memoryIntentInsert} from './hub-device-memory-intent.mjs';
import {sharedMediaClaimStatements,checkSharedClaimConflict,requireSharedClaims} from './hub-device-shared-media.mjs';
const hex=buffer=>Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('');
const id=v=>typeof v==='string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
const changes=r=>Number(r?.meta?.changes||0);
const scope=(session)=>{
 assert(session&&id(session.family_id)&&id(session.user_id)&&session.role!=='guest','Member required');
 return [session.family_id,session.user_id];
};
const activeMember="EXISTS(SELECT 1 FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.family_id=? AND fm.user_id=? AND fm.role<>'guest' AND fm.status='active' AND u.status='active')";
async function member(db,f,u){
 assert(await db.prepare("SELECT 1 AS ok WHERE "+activeMember).bind(f,u).first(),'Active member required');
}
const time=date=>{assert(date instanceof Date&&Number.isFinite(+date),'Invalid clock');return date.toISOString();};
export async function buildDevicePhotoPlan(photos){
 const meta=validateHubPhotoBatch(photos);
 const rows=await Promise.all(photos.map(async(p,i)=>({
  ...meta.photos[i],position:i,sha256:hex(await crypto.subtle.digest('SHA-256',p.bytes))
 })));
 return {photos:rows,totalBytes:meta.totalBytes};
}
function samePlan(existing,plan){
 return existing.length===plan.photos.length&&existing.every((x,i)=>{
  const p=plan.photos[i];return x.position===p.position&&x.caption===p.caption&&x.sha256===p.sha256&&x.bytes===p.bytes&&x.width===p.width&&x.height===p.height;
 });
}
async function items(db,f,b){
 return (await db.prepare('SELECT id,position,caption,sha256,bytes,width,height,state FROM hub_device_photos WHERE family_id=? AND batch_id=? ORDER BY position').bind(f,b).all()).results||[];
}
// driveAccountId is obtained from a trusted future storage adapter, not client JSON.
// null denotes the existing primary connection; account identity is immutable.
export async function reserveDevicePhotos(db,session,{requestId,driveAccountId=null,photos,memoryIntent,sharedMedia=false},clock=new Date()){
 const [f,u]=scope(session),now=time(clock);
 assert(id(requestId)&&(driveAccountId===null||id(driveAccountId)),'Invalid reservation identifier');
 if(memoryIntent!==undefined)assert(memoryIntent&&memoryIntent.drive_account_id===driveAccountId,'Invalid album account pin');
 if(sharedMedia)assert(memoryIntent!==undefined,'Shared media requires album intent');
 const plan=await buildDevicePhotoPlan(photos);
 await member(db,f,u);
 const accountQuery=driveAccountId===null
  ? "SELECT family_id FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''"
  : "SELECT id FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''";
 const accountArgs=driveAccountId===null?[f]:[f,driveAccountId];
 const account=await db.prepare(accountQuery).bind(...accountArgs).first();
 assert(account,'Family Drive connection required');
 const existing=await db.prepare('SELECT id,state,expires_at,drive_account_id FROM hub_device_batches WHERE family_id=? AND user_id=? AND request_id=?').bind(f,u,requestId).first();
 if(existing){
  const rows=await items(db,f,existing.id);
  assert(existing.state==='reserved'&&existing.expires_at>now&&existing.drive_account_id===driveAccountId&&samePlan(rows,plan),'Reservation conflict');
  if(memoryIntent!==undefined)assert(exactIntent(await readMemoryIntent(db,f,existing.id),memoryIntent),'Reservation Memories selection changed');
  if(sharedMedia)await requireSharedClaims(db,{...existing,family_id:f},rows);
  return {batchId:existing.id,photos:rows,reused:true};
 }
 const b=crypto.randomUUID(),expires=time(new Date(+clock+3600000));
 const rows=plan.photos.map(p=>({...p,id:crypto.randomUUID()}));
 try{await db.batch([
  db.prepare("INSERT INTO hub_device_batches(id,family_id,user_id,request_id,drive_account_id,photo_count,total_bytes,created_at,expires_at) SELECT ?,?,?,?,?,?,?,?,? WHERE "+activeMember+" AND EXISTS("+accountQuery+")").bind(b,f,u,requestId,driveAccountId,rows.length,plan.totalBytes,now,expires,f,u,...accountArgs),
  ...(memoryIntent===undefined?[]:[memoryIntentInsert(db,f,b,memoryIntent)]),
  ...rows.map(p=>db.prepare('INSERT INTO hub_device_photos(id,batch_id,family_id,position,caption,sha256,bytes,width,height) VALUES(?,?,?,?,?,?,?,?,?)').bind(p.id,b,f,p.position,p.caption,p.sha256,p.bytes,p.width,p.height)),
  ...(sharedMedia?sharedMediaClaimStatements(db,f,b,driveAccountId,rows):[])
 ]);}catch(error){
  // The unique index, not a read-before-write race, arbitrates competing requests.
  // A concurrent retry of the SAME request can retry that reservation normally.
  if(sharedMedia&&!await db.prepare('SELECT id FROM hub_device_batches WHERE family_id=? AND user_id=? AND request_id=?').bind(f,u,requestId).first())await checkSharedClaimConflict(db,f,rows);
  throw error;
 }
 return {batchId:b,photos:await items(db,f,b),reused:false};
}
// Internal only. Allocate and persist the durable file identifier *before* external
// upload; a later readback must independently verify the SHA-256 and size.
export async function recordDeviceAllocation(db,session,{batchId,photoId,driveFileId},clock=new Date()){
 const [f,u]=scope(session),now=time(clock);
 assert([batchId,photoId,driveFileId].every(id),'Invalid allocation');
 const r=await db.prepare("UPDATE hub_device_photos SET drive_file_id=?,state='allocated' WHERE id=? AND family_id=? AND batch_id=? AND state='reserved' AND EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=? AND b.family_id=? AND b.user_id=? AND b.state='reserved' AND b.expires_at>?) AND "+activeMember).bind(driveFileId,photoId,f,batchId,batchId,f,u,now,f,u).run();
 return changes(r)===1;
}
// Only a trusted adapter may supply observed bytes after durable readback.
// This function checks bytes itself rather than trusting an uploaded checksum.
export async function verifyDevicePhoto(db,session,{batchId,photoId,driveFileId,observedBytes},clock=new Date()){
 const [f,u]=scope(session),now=time(clock);
 assert([batchId,photoId,driveFileId].every(id),'Invalid verification');
 const plan=await buildDevicePhotoPlan([{bytes:observedBytes,mime:'image/webp',caption:''}]),p=plan.photos[0];
 const r=await db.prepare("UPDATE hub_device_photos SET state='verified' WHERE id=? AND family_id=? AND batch_id=? AND drive_file_id=? AND state='allocated' AND sha256=? AND bytes=? AND width=? AND height=? AND EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=? AND b.family_id=? AND b.user_id=? AND b.state='reserved' AND b.expires_at>?) AND "+activeMember).bind(photoId,f,batchId,driveFileId,p.sha256,p.bytes,p.width,p.height,batchId,f,u,now,f,u).run();
 return changes(r)===1;
}
// Sealing is NOT posting. The final public/guest routing, atomic post creation,
// moderation, recovery lock and cleanup integrations are deliberately absent.
export async function sealDeviceBatch(db,session,batchId,clock=new Date()){
 const [f,u]=scope(session),now=time(clock);assert(id(batchId),'Invalid batch');
 const r=await db.prepare("UPDATE hub_device_batches SET state='sealed' WHERE id=? AND family_id=? AND user_id=? AND state='reserved' AND expires_at>? AND photo_count=(SELECT count(*) FROM hub_device_photos p WHERE p.batch_id=hub_device_batches.id AND p.family_id=hub_device_batches.family_id AND p.state='verified') AND "+activeMember).bind(batchId,f,u,now,f,u).run();
 return changes(r)===1;
}
// Abandoning records intent only; NEVER deletes a Drive object. A future cleanup
// worker must verify the pinned account and reconcile an ambiguous external write.
export async function abandonDeviceBatch(db,session,batchId){
 const [f,u]=scope(session);assert(id(batchId),'Invalid batch');
 const r=await db.prepare("UPDATE hub_device_batches SET state='abandoned' WHERE id=? AND family_id=? AND user_id=? AND state='reserved' AND "+activeMember).bind(batchId,f,u,f,u).run();
 return changes(r)===1;
}
