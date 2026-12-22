// 05C: internal new album provisioning. The folder allocation is durable
// before create; the visible album is inserted only with post/ref/outbox.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const account=v=>v===null||id(v);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const check=(ok,status,message)=>{if(!ok)fail(status,message);};
const API='https://www.googleapis.com/drive/v3/files';
const columns='batch_id,family_id,album_id,album_name,drive_account_id,root_folder_id,folder_id,state';
const find=(db,f,b)=>db.prepare('SELECT '+columns+' FROM hub_device_new_albums WHERE family_id=? AND batch_id=?').bind(f,b).first();
const valid=(r,b,i,t)=>r&&r.batch_id===b.id&&r.family_id===b.family_id&&r.album_name===i.album_name&&
 r.drive_account_id===b.drive_account_id&&r.root_folder_id===t.root_folder_id&&id(r.album_id)&&
 id(r.folder_id)&&r.folder_id!==t.root_folder_id&&r.folder_id!==t.folder_id&&['allocated','ready'].includes(r.state);
const props=r=>({joyfulnestPurpose:'hub-device-album',familyId:r.family_id,albumId:r.album_id,batchId:r.batch_id,driveAccountKey:r.drive_account_id===null?'primary':'account:'+r.drive_account_id});

export function createDeviceNewAlbumProvisioner({db,familyId,resolveTarget,request,canSave,checkWriteAllowed}){
 check(id(familyId)&&typeof db?.prepare==='function'&&[resolveTarget,request,canSave,checkWriteAllowed].every(fn=>typeof fn==='function'),500,'Invalid new album provision dependencies');
 return async function provision(s,b,i){
  check(s?.family_id===familyId&&id(s.user_id)&&s.role!=='guest'&&b?.family_id===familyId&&b.user_id===s.user_id&&id(b.id)&&account(b.drive_account_id)&&i?.mode==='new'&&i.drive_account_id===b.drive_account_id,403,'New album reservation unavailable');
  const f=familyId,a=b.drive_account_id;
  async function authorize(){
   const current=await db.prepare("SELECT b.id FROM hub_device_batches b JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id JOIN family_members m ON m.family_id=b.family_id AND m.user_id=b.user_id AND m.status='active' AND m.role=? AND m.role<>'guest' JOIN users u ON u.id=m.user_id AND u.status='active' WHERE b.id=? AND b.family_id=? AND b.user_id=? AND b.state='sealed' AND b.drive_account_id IS ? AND i.mode='new' AND i.album_name=? AND i.drive_account_id IS ?").bind(s.role,b.id,f,s.user_id,a,i.album_name,a).first();
   check(current&&await canSave(s)===true,403,'Memory saving restricted');
   check(await checkWriteAllowed(f)===true,409,'Family recovery/write lock');
  }
  async function target(){
   const pinned=await db.prepare('SELECT drive_account_id,root_folder_id,folder_id FROM hub_device_drive_targets WHERE family_id=? AND batch_id=?').bind(f,b.id).first();
   const t=await resolveTarget(f,a);
   check(pinned&&t&&pinned.drive_account_id===a&&t.drive_account_id===a&&id(t.root_folder_id)&&id(t.folder_id)&&t.folder_id!==t.root_folder_id&&pinned.root_folder_id===t.root_folder_id&&pinned.folder_id===t.folder_id&&typeof t.token==='string'&&t.token.trim(),503,'Pinned album Drive unavailable');
   return t;
  }
  async function nameAvailable(){
   check(!await db.prepare('SELECT id FROM family_memory_albums WHERE family_id=? AND name=? LIMIT 1').bind(f,i.album_name).first(),409,'Album name already exists; select the existing album');
  }
  await authorize();
  await nameAvailable();
  let t=await target(),r=await find(db,f,b.id);
  const send=(url,opts={})=>request(f,url,{...opts,headers:{Authorization:'Bearer '+t.token,...opts.headers},signal:AbortSignal.timeout(15000)},'hub-device-album');
  if(!r){
   const taken=await db.prepare("SELECT batch_id FROM hub_device_new_albums WHERE family_id=? AND album_name=? AND state IN ('allocated','ready')").bind(f,i.album_name).first();
   check(!taken||taken.batch_id===b.id,409,'Album name is reserved by another upload');
   const response=await send(API+'/generateIds?count=1&space=drive&type=files');
   check(response.ok,503,'Album folder ID unavailable');
   const ids=(await response.json()).ids,folder=ids?.[0];
   check(Array.isArray(ids)&&ids.length===1&&id(folder)&&folder!==t.root_folder_id&&folder!==t.folder_id,503,'Invalid album folder ID');
   await authorize();await nameAvailable();t=await target();
   check(folder!==t.root_folder_id&&folder!==t.folder_id,503,'Invalid album folder ID');
   await db.prepare("INSERT INTO hub_device_new_albums(batch_id,family_id,album_id,album_name,drive_account_id,root_folder_id,folder_id,state) VALUES(?,?,?,?,?,?,?,'allocated') ON CONFLICT DO NOTHING").bind(b.id,f,crypto.randomUUID(),i.album_name,a,t.root_folder_id,folder).run();
   r=await find(db,f,b.id);
   check(r,409,'Album name is reserved by another upload');
  }
  check(valid(r,b,i,t),409,'Pinned album folder changed');
  const url=API+'/'+encodeURIComponent(r.folder_id)+'?fields=id,parents,trashed,mimeType,appProperties';
  let response=await send(url);
  if(response.status===404&&r.state==='allocated'){
   await authorize();await nameAvailable();t=await target();
   const current=await find(db,f,b.id);
   check(valid(current,b,i,t)&&current.folder_id===r.folder_id&&current.album_id===r.album_id,409,'Pinned album folder changed');
   if(current.state==='allocated'){
    const made=await send(API+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:r.folder_id,name:i.album_name,mimeType:'application/vnd.google-apps.folder',parents:[r.root_folder_id],appProperties:props(r)})});
    if(made.ok)check((await made.json()).id===r.folder_id,503,'Album folder creation ID mismatch');
    else check(made.status===409,503,'Album folder creation not confirmed');
   }
   response=await send(url);
  }
  check(response.ok,503,'Album folder readback unavailable');
  const m=await response.json(),expected=props(r);
  check(m.id===r.folder_id&&m.trashed===false&&m.mimeType==='application/vnd.google-apps.folder'&&Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===r.root_folder_id&&Object.keys(expected).every(k=>m.appProperties?.[k]===expected[k]),503,'Album folder identity mismatch');
  await authorize();await nameAvailable();t=await target();check(valid(r,b,i,t),409,'Pinned album folder changed');
  if(r.state==='allocated')await db.prepare("UPDATE hub_device_new_albums SET state='ready' WHERE family_id=? AND batch_id=? AND album_id=? AND folder_id=? AND state='allocated'").bind(f,b.id,r.album_id,r.folder_id).run();
  const ready=await find(db,f,b.id);
  check(valid(ready,b,i,t)&&ready.state==='ready'&&ready.album_id===r.album_id&&ready.folder_id===r.folder_id,503,'Album folder readiness unavailable');
  return ready;
 };
}

// The only visible album write is a statement in the atomic publication batch.
// Code uses the same base columns as the existing findOrCreateAlbumFolder.
export function insertProvisionedAlbum(db,b,i,r,now){
 check(r?.state==='ready'&&r.family_id===b.family_id&&r.batch_id===b.id&&r.drive_account_id===b.drive_account_id&&r.album_name===i.album_name&&id(r.album_id)&&id(r.folder_id),409,'New album not ready');
 return db.prepare("INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id,created_by,deletion_state) VALUES(?,?,?,?,?,?,?,?,'active')").bind(r.album_id,b.family_id,r.album_name,r.folder_id,now,now,b.drive_account_id,b.user_id);
}

export function commitProvisionedAlbum(db,b,r){
 return db.prepare("UPDATE hub_device_new_albums SET state='committed' WHERE family_id=? AND batch_id=? AND album_id=? AND folder_id=? AND state='ready'").bind(b.family_id,b.id,r.album_id,r.folder_id);
}
