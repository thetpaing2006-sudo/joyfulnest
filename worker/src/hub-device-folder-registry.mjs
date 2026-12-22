// JN-V8-008C2-04AB.3. Internal registry + explicit owner provisioning.
// The schema is fixture-only until approved; no HTTP endpoint is enabled here.
const ID=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const validAccount=a=>a===null||ID(a);
const check=(ok,message)=>{if(!ok)throw Error(message);};
const API='https://www.googleapis.com/drive/v3/files';
const COLUMNS='family_id,drive_account_id,root_folder_id,folder_id,state';
const ownerSql="EXISTS(SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND m.user_id=? AND m.role='owner' AND m.status='active' AND u.status='active')";
const validRow=(r,f,a,root)=>!!r&&r.family_id===f&&r.drive_account_id===a&&
 r.root_folder_id===root&&ID(r.folder_id)&&r.folder_id!==root&&['allocated','ready'].includes(r.state);
const props=(f,a)=>({joyfulnestPurpose:'hub-device-folder',familyId:f,driveAccountKey:a===null?'primary':'account:'+a});

export function createDeviceFolderRegistry({db,familyId}){
 check(ID(familyId)&&typeof db?.prepare==='function','Invalid folder registry dependencies');
 async function find(f,a){
  if(f!==familyId||!validAccount(a))return null;
  return await db.prepare('SELECT '+COLUMNS+' FROM hub_device_folders WHERE family_id=? AND drive_account_id IS ?').bind(f,a).first()||null;
 }
 async function getFolder(f,a,root){
  if(f!==familyId||!validAccount(a)||!ID(root))return null;
  const row=await find(f,a);
  return validRow(row,f,a,root)&&row.state==='ready'?row:null;
 }
 return {find,getFolder};
}

// Construct for an authenticated, effective family; the account is server-selected.
// Provisioning never starts automatically from upload, read, or retry.
export function createDeviceFolderProvisioner({db,familyId,getConnection,getToken,request,checkWriteAllowed}){
 check([getConnection,getToken,request,checkWriteAllowed].every(fn=>typeof fn==='function'),'Invalid folder provision dependencies');
 const registry=createDeviceFolderRegistry({db,familyId});
 return async function provision(session,a){
  check(session?.family_id===familyId&&ID(session.user_id)&&session.role==='owner'&&validAccount(a),'Family owner required');
  const f=familyId,u=session.user_id;
  async function writeAllowed(){
   check(await db.prepare('SELECT 1 AS ok WHERE '+ownerSql).bind(f,u).first(),'Active family owner required');
   check(await checkWriteAllowed(f)===true,'Family recovery/write lock');
  }
  async function connection(expectedRoot){
   const c=await getConnection(f,a);
   check(c&&c.family_id===f&&(a===null?c.id==null:c.id===a)&&ID(c.root_folder_id)&&c.refresh_token_encrypted,'Drive connection unavailable');
   if(expectedRoot!==undefined)check(c.root_folder_id===expectedRoot,'Pinned Drive root changed');
   return c;
  }
  await writeAllowed();
  const root=(await connection()).root_folder_id;
  let row=await registry.find(f,a);
  // Never replace a row or reuse a previous account's folder when root changes.
  if(row)check(validRow(row,f,a,root),'Pinned folder mismatch');
  const token=await getToken(f,a);
  check(typeof token==='string'&&token.trim(),'Drive token unavailable');
  const send=(url,opts={})=>request(f,url,{...opts,headers:{Authorization:'Bearer '+token,...opts.headers},signal:AbortSignal.timeout(15000)},'hub-device-folder');

  if(!row){
   const ids=await send(API+'/generateIds?count=1&space=drive&type=files');
   check(ids.ok,'Folder ID allocation failed');
   const data=await ids.json(),folder=data.ids?.[0];
   check(Array.isArray(data.ids)&&data.ids.length===1&&ID(folder)&&folder!==root,'Invalid folder ID');
   await writeAllowed();await connection(root);
   // Concurrent requests may allocate unused IDs, but only the winning
   // durable registry row may be used to create a physical folder.
   await db.prepare("INSERT INTO hub_device_folders(family_id,drive_account_id,root_folder_id,folder_id,state) SELECT ?,?,?,?,'allocated' WHERE "+ownerSql+" ON CONFLICT DO NOTHING").bind(f,a,root,folder,f,u).run();
   row=await registry.find(f,a);
  }
  check(validRow(row,f,a,root),'Pinned folder mismatch');
  const fields='id,parents,trashed,mimeType,appProperties';
  const url=API+'/'+encodeURIComponent(row.folder_id)+'?fields='+encodeURIComponent(fields);
  let response=await send(url);
  if(response.status===404&&row.state==='allocated'){
   await writeAllowed();await connection(root);
   const current=await registry.find(f,a);
   check(validRow(current,f,a,root)&&current.folder_id===row.folder_id,'Pinned folder changed');
   // A concurrently confirmed row is read again, never recreated.
   if(current.state==='allocated'){
   const made=await send(API+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    id:row.folder_id,name:'Joyfulnest Living Room',mimeType:'application/vnd.google-apps.folder',parents:[root],appProperties:props(f,a)
   })});
   if(made.ok)check((await made.json()).id===row.folder_id,'Folder creation ID mismatch');
   else check(made.status===409,'Folder creation not confirmed');
   }
   response=await send(url);
  }
  // A ready folder that disappears must NOT be recreated or silently replaced.
  check(response.ok,'Folder readback unavailable');
  const m=await response.json(),expected=props(f,a);
  check(m.id===row.folder_id&&m.trashed===false&&m.mimeType==='application/vnd.google-apps.folder'&&
   Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===root&&
   Object.keys(expected).every(k=>m.appProperties?.[k]===expected[k]),'Drive folder identity mismatch');
  await writeAllowed();await connection(root);
  if(row.state==='allocated'){
   await db.prepare("UPDATE hub_device_folders SET state='ready' WHERE family_id=? AND drive_account_id IS ? AND root_folder_id=? AND folder_id=? AND state='allocated' AND "+ownerSql).bind(f,a,root,row.folder_id,f,u).run();
  }
  const ready=await registry.getFolder(f,a,root);
  check(ready&&ready.folder_id===row.folder_id,'Folder readiness not confirmed');
  return {ready:true};
 };
}
