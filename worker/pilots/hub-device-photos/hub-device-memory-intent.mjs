// JN-V8-008C2-05A: immutable album-routing intent (no album writes).
// Only a server-selected account may enter a device batch reservation.
import {HUB_PHOTO_LIMITS} from './hub-device-photo-policy.mjs';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const account=v=>v===null||id(v);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const check=(ok,status,message)=>{if(!ok)fail(status,message);};

export function normalizeMemoryIntent(input){
 if(input===undefined)return {mode:'off',album_id:null,album_name:null};
 check(input&&typeof input==='object'&&!Array.isArray(input)&&
  Object.keys(input).every(k=>['saveToMemories','albumId','albumName'].includes(k))&&
  typeof input.saveToMemories==='boolean',400,'Invalid Memories selection');
 const hasId=Object.hasOwn(input,'albumId'),hasName=Object.hasOwn(input,'albumName');
 if(!input.saveToMemories){
  check(!hasId&&!hasName,400,'Album selection requires Save to Memories');
  return {mode:'off',album_id:null,album_name:null};
 }
 check(hasId!==hasName,400,'Choose one existing or new album');
 if(hasId){
  check(id(input.albumId),400,'Invalid album identifier');
  return {mode:'existing',album_id:input.albumId,album_name:null};
 }
 const name=typeof input.albumName==='string'?input.albumName.trim():'';
 check(name.length>0&&name.length<=80&&!/[\u0000-\u001f\u007f]/.test(name),400,'Invalid album name');
 return {mode:'new',album_id:null,album_name:name};
}
export const intentMatches=(a,b)=>!!a&&!!b&&['mode','album_id','album_name'].every(k=>a[k]===b[k]);
export const exactIntent=(a,b)=>intentMatches(a,b)&&['album_folder_id','drive_account_id'].every(k=>a[k]===b[k]);
export const readMemoryIntent=(db,f,b)=>db.prepare('SELECT mode,album_id,album_name,album_folder_id,drive_account_id FROM hub_device_memory_intents WHERE family_id=? AND batch_id=?').bind(f,b).first();
export function memoryIntentInsert(db,f,b,intent){
 return db.prepare('INSERT INTO hub_device_memory_intents(batch_id,family_id,mode,album_id,album_name,album_folder_id,drive_account_id) VALUES(?,?,?,?,?,?,?)')
  .bind(b,f,intent.mode,intent.album_id,intent.album_name,intent.album_folder_id,intent.drive_account_id);
}

// Construct only for an authenticated effective family. No direct Drive writes.
// resolveTarget returns the registered Living Room folder and exact account token.
export function createDeviceMemoryRouting({db,familyId,selectDriveAccount,resolveTarget,checkCapacity,canSave}){
 check(id(familyId)&&typeof db?.prepare==='function'&&[selectDriveAccount,resolveTarget,checkCapacity,canSave].every(x=>typeof x==='function'),500,'Invalid album routing dependencies');
 async function authorize(s,intent){
  check(s?.family_id===familyId&&id(s.user_id)&&s.role!=='guest',403,'Family membership required');
  const member=await db.prepare("SELECT m.role FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND m.user_id=? AND m.status='active' AND u.status='active'").bind(familyId,s.user_id).first();
  check(member&&member.role===s.role,403,'Active family membership required');
  if(intent.mode!=='off')check(await canSave(s)===true,403,'Memory saving restricted');
 }
 async function album(f,a){
  const row=await db.prepare('SELECT id,family_id,drive_account_id,drive_folder_id,deletion_state FROM family_memory_albums WHERE family_id=? AND id=?').bind(f,a).first();
  check(row&&row.family_id===f&&row.id===a,404,'Album not found');
  check(row.deletion_state==='active'&&account(row.drive_account_id)&&id(row.drive_folder_id),409,'Album unavailable');
  return row;
 }
 async function newNameAvailable(f,name){
  const row=await db.prepare('SELECT id FROM family_memory_albums WHERE family_id=? AND name=? LIMIT 1').bind(f,name).first();
  check(!row,409,'Album name already exists; select the existing album');
 }
 async function plan(s,input,bytes){
  const intent=normalizeMemoryIntent(input);await authorize(s,intent);
  check(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=HUB_PHOTO_LIMITS.totalBytes,400,'Invalid photo batch size');
  const f=familyId;
  if(intent.mode==='existing'){
   const a=await album(f,intent.album_id);
   // Existing albums pin the original account even when another Drive is active.
   const target=await resolveTarget(f,a.drive_account_id);
   check(target&&target.drive_account_id===a.drive_account_id&&typeof target.token==='string'&&target.token.trim(),503,'Album Drive unavailable');
   const guard=await checkCapacity(f,target.token,bytes);
   if(guard instanceof Response&&guard.status===409)fail(409,'Existing album Drive is full');
   check(guard===null,503,'Album Drive capacity unavailable');
   return {...intent,album_folder_id:a.drive_folder_id,drive_account_id:a.drive_account_id};
  }
  if(intent.mode==='new')await newNameAvailable(f,intent.album_name);
  const a=await selectDriveAccount(f,bytes);
  check(account(a),503,'Drive account unavailable');
  return {...intent,album_folder_id:null,drive_account_id:a};
 }
 async function validatePinned(s,input,batch,stored,{allowCommittedNew=false}={}){
  const intent=normalizeMemoryIntent(input);await authorize(s,intent);
  check(batch?.family_id===familyId&&batch.user_id===s.user_id&&stored&&intentMatches(stored,intent)&&account(stored.drive_account_id)&&stored.drive_account_id===batch.drive_account_id,409,'Reservation Memories selection changed');
  if(stored.mode==='existing'){
   const a=await album(familyId,stored.album_id);
   check(a.drive_account_id===stored.drive_account_id&&a.drive_folder_id===stored.album_folder_id,409,'Album storage mapping changed');
  }
  if(stored.mode==='new'){
   const committed=allowCommittedNew&&await db.prepare("SELECT n.album_id FROM hub_device_new_albums n JOIN hub_device_posts p ON p.batch_id=n.batch_id AND p.family_id=n.family_id JOIN family_memory_albums a ON a.id=n.album_id AND a.family_id=n.family_id AND a.drive_folder_id=n.folder_id AND a.drive_account_id IS n.drive_account_id AND a.deletion_state='active' WHERE n.batch_id=? AND n.family_id=? AND n.album_name=? AND n.drive_account_id IS ? AND n.state='committed'").bind(batch.id,familyId,stored.album_name,stored.drive_account_id).first();
   if(!committed)await newNameAvailable(familyId,stored.album_name);
  }
  return stored;
 }
 return {plan,validatePinned};
}
