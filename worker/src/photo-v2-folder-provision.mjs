// 08H.8.8.4: explicit owner-only registry provisioning, default off.
// No automatic provisioning during upload. Approved 0022 registry and recovery
// interlocks remain authoritative. D1 reservation precedes creation in Drive.
import {cachedDriveToken} from './drive-token.js';
import {budgetedDriveFetch,countKpis} from './drive-budget.js';
import {verifyPhotoV2Schema} from './photo-v2-schema-readiness.mjs';

const ID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const account=x=>x===null||ID(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const API='https://www.googleapis.com/drive/v3/files';
const MIME='application/vnd.google-apps.folder';
const FIELDS='id,parents,trashed,mimeType,driveId,owners(permissionId),shared,appProperties';
const ACL='nextPageToken,permissions(id,type,role,deleted,permissionDetails)';
const PRIVATE='photo_v2_private_folders',LIVING='hub_device_folders';
const ACK='reserve-folders-and-block-legacy-recovery';
const OWNER=`EXISTS(
 SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id AND u.status='active'
 JOIN sessions s ON s.user_id=m.user_id AND s.family_id=m.family_id
 WHERE m.family_id=? AND m.user_id=? AND m.role='owner' AND m.status='active'
 AND s.id=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (SELECT count(*) FROM family_members p WHERE p.user_id=m.user_id AND p.role<>'guest' AND p.status IN ('active','suspended'))=1
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks j WHERE j.family_id=m.family_id)
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=m.family_id))`;
const sameRoute=(a,b)=>a.destination===b.destination&&a.albumId===b.albumId&&a.driveAccountId===b.driveAccountId&&a.root===b.root&&a.albumFolder===b.albumFolder;
const sameConnection=(a,b)=>a.refresh_token_encrypted===b.refresh_token_encrypted&&a.updated_at===b.updated_at;
function validate(input,provision){
 const keys=provision?['destination','albumId','routeToken','acknowledgement']:['destination','albumId'];
 check(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).length===keys.length&&keys.every(k=>Object.hasOwn(input,k))&&
  (input.destination==='living'?input.albumId===null:input.destination==='memory'&&ID(input.albumId)),'invalid-provision-request');
 if(provision)check(hash(input.routeToken)&&input.acknowledgement===ACK,'invalid-provision-request');
 return {destination:input.destination,albumId:input.albumId};
}
async function routeToken(f,s,r){
 // Not an authentication token. Bind an explicit plan to the current owner
 // session, exact account/root and album pin without returning provider IDs.
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['photo-v2-provision-v1',f,s.user_id,s.session_id,r.destination,r.albumId,r.driveAccountId,r.root,r.albumFolder])));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
export function createPhotoV2FolderProvisioner({enabled=false,env,familyId,decrypt,oauthFetcher=fetch,driveRuntime}={}){
 check(enabled===true&&env?.PHOTO_V2_PROVISIONING_ENABLED==='true'&&env.PHOTO_V2_WRITES_ENABLED==='false'&&env.PHOTO_V2_EARLY_ACCESS==='true'&&
  env.PHOTO_V2_FAMILY_ID===familyId&&ID(familyId)&&env?.DB&&typeof decrypt==='function'&&typeof oauthFetcher==='function','provision-disabled');
 const db=env.DB,f=familyId,stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const ownerArgs=s=>[f,s.user_id,s.session_id];
 async function owner(s){
  check(s?.family_id===f&&s.role==='owner'&&ID(s.user_id)&&ID(s.session_id),'provision-denied');
  check((await stmt('SELECT 1 AS ok WHERE '+OWNER,...ownerArgs(s)).first())?.ok===1,'provision-denied');
 }
 async function select(q){
  let a=null,albumFolder=null;
  if(q.destination==='memory'){
   const row=await stmt("SELECT drive_account_id,drive_folder_id FROM family_memory_albums WHERE family_id=? AND id=? AND deletion_state='active'",f,q.albumId).first();
   check(row&&account(row.drive_account_id)&&ID(row.drive_folder_id),'provision-conflict');
   a=row.drive_account_id;albumFolder=row.drive_folder_id;
  }else{
   const r=await stmt('SELECT id FROM family_drive_accounts WHERE family_id=? AND is_active=1 LIMIT 2',f).all();
   check(r?.success!==false&&Array.isArray(r?.results)&&r.results.length<=1&&(!r.results.length||ID(r.results[0].id)),'provision-conflict');
   a=r.results.length?r.results[0].id:null;
  }
  const c=await (a===null?stmt("SELECT * FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''",f):
   stmt("SELECT * FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''",f,a)).first();
  check(c?.family_id===f&&(a===null||c.id===a)&&ID(c.root_folder_id)&&typeof c.refresh_token_encrypted==='string'&&c.refresh_token_encrypted.length>0&&
   (albumFolder===null||albumFolder!==c.root_folder_id),'provision-conflict');
  return {...q,driveAccountId:a,root:c.root_folder_id,albumFolder,connection:c};
 }
 async function registry(table,r){
  const row=await stmt('SELECT family_id,drive_account_id,root_folder_id,folder_id,state FROM '+table+' WHERE family_id=? AND drive_account_id IS ?',f,r.driveAccountId).first();
  if(row)check(row.family_id===f&&row.drive_account_id===r.driveAccountId&&row.root_folder_id===r.root&&ID(row.folder_id)&&
   row.folder_id!==r.root&&row.folder_id!==r.albumFolder&&['allocated','ready'].includes(row.state),'provision-conflict');
  return row??null;
 }
 async function registries(r){
  const p=await registry(PRIVATE,r),l=await registry(LIVING,r);
  check(!p||!l||p.folder_id!==l.folder_id,'provision-conflict');
  return {private:p,living:l};
 }
 // Re-read exact pin and live owner at every provider boundary; SQL mutations
 // repeat these predicates atomically. A cross-service interruption may leave
 // an allocated row but can never silently replace the recorded folder ID.
 async function current(s,r){
  await owner(s);
  const n=await select(r);
  check(sameRoute(n,r)&&sameConnection(n.connection,r.connection),'provision-conflict');
 }
 function mutationGuard(s,r){
  const a=r.driveAccountId,c=r.connection;
  const conn=a===null?
   'EXISTS(SELECT 1 FROM family_drive_connections WHERE family_id=? AND root_folder_id=? AND refresh_token_encrypted=? AND updated_at IS ?)':
   'EXISTS(SELECT 1 FROM family_drive_accounts WHERE family_id=? AND id=? AND root_folder_id=? AND refresh_token_encrypted=? AND updated_at IS ?)';
  const cargs=a===null?[f,r.root,c.refresh_token_encrypted,c.updated_at]:[f,a,r.root,c.refresh_token_encrypted,c.updated_at];
  const pin=r.destination==='memory'?
   "EXISTS(SELECT 1 FROM family_memory_albums WHERE family_id=? AND id=? AND deletion_state='active' AND drive_account_id IS ? AND drive_folder_id=?)":
   "(SELECT count(*) FROM family_drive_accounts WHERE family_id=? AND is_active=1)<=1 AND (SELECT id FROM family_drive_accounts WHERE family_id=? AND is_active=1 LIMIT 1) IS ?";
  const pargs=r.destination==='memory'?[f,r.albumId,a,r.albumFolder]:[f,f,a];
  return {sql:OWNER+' AND '+conn+' AND '+pin,args:[...ownerArgs(s),...cargs,...pargs]};
 }
 function tag(table,r){
  return {joyfulnestPurpose:table===PRIVATE?'photo-v2-private':'hub-device-folder',familyId:f,driveAccountKey:r.driveAccountId===null?'primary':'account:'+r.driveAccountId};
 }
 async function prepare(s,input,provision){
  const q=validate(input,provision);
  await owner(s);check(await verifyPhotoV2Schema(db),'provision-schema');
  const r=await select(q),rows=await registries(r),token=await routeToken(f,s,r);
  await current(s,r);
  if(provision)check(token===input.routeToken,'provision-conflict');
  return {r,rows,token};
 }
 return Object.freeze({
  async plan(s,input){
   const {r,rows,token}=await prepare(s,input,false);
   return {routeToken:token,destination:r.destination,privateState:rows.private?.state??'missing',
    livingState:r.destination==='living'?(rows.living?.state??'missing'):null,
    recoveryInterlock:true,acknowledgement:ACK,productionReady:false};
  },
  async provision(s,input){
   let stage='S01-prepare';
   try{
   const {r,rows}=await prepare(s,input,true);
   stage='S02-oauth';
   const token=await cachedDriveToken(env,f,r.driveAccountId,r.connection,decrypt,countKpis,oauthFetcher);
   async function send(url,opts={}){
    await current(s,r);
    return budgetedDriveFetch(env,f,url,{...opts,headers:{Authorization:'Bearer '+token,...opts.headers},signal:AbortSignal.timeout(15000),redirect:'error'},'photo-v2-provision',driveRuntime);
   }
   async function metadata(id,missing=false){
    const response=await send(API+'/'+encodeURIComponent(id)+'?fields='+encodeURIComponent(FIELDS));
    if(missing&&response.status===404)return null;
    check(response.ok,'provision-drive-unavailable');const value=await response.json();
    check(value&&typeof value==='object'&&!Array.isArray(value),'provision-folder-mismatch');return value;
   }
   const ownerId=m=>m?.owners?.length===1&&ID(m.owners[0].permissionId)?m.owners[0].permissionId:null;
   function folder(m,id){
    return m?.id===id&&m.trashed===false&&m.mimeType===MIME&&!m.driveId&&m.shared===false&&ownerId(m)!==null;
   }
   async function acl(id,expectedOwner){
    const response=await send(API+'/'+encodeURIComponent(id)+'/permissions?fields='+encodeURIComponent(ACL)+'&pageSize=100');
    check(response.ok,'provision-drive-unavailable');const a=await response.json(),p=a.permissions?.[0];
    check(!a.nextPageToken&&a.permissions?.length===1&&p.id===expectedOwner&&p.type==='user'&&p.role==='owner'&&!p.deleted,'provision-private-acl');
   }
   stage='S03-root-metadata';
   const root=await metadata(r.root);
   check(folder(root,r.root),'provision-private-acl');
   const rootOwner=ownerId(root);
   stage='S04-root-acl';
   await acl(r.root,rootOwner);
   async function verifyChild(id,table=null,missing=false){
    const m=await metadata(id,missing);if(m===null){check(missing,'provision-folder-mismatch');return false;}
    check(folder(m,id)&&ownerId(m)===rootOwner&&Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===r.root&&
     (!table||Object.entries(tag(table,r)).every(([k,v])=>m.appProperties?.[k]===v)),'provision-folder-mismatch');
    await acl(id,rootOwner);return true;
   }
   // Fail on pre-existing bad roots/album/folders BEFORE allocating any row.
   // Do not search by name, replace folders, or remove/alter Drive permissions.
   stage='S05-existing-folders';
   if(r.albumFolder)await verifyChild(r.albumFolder);
   for(const [table,row] of [[PRIVATE,rows.private],[LIVING,r.destination==='living'?rows.living:null]])
    if(row)await verifyChild(row.folder_id,table,row.state==='allocated');
   async function provisionOne(table){
    let row=await registry(table,r);
    if(!row){
     const response=await send(API+'/generateIds?count=1&space=drive&type=files');
     check(response.ok,'provision-drive-unavailable');const data=await response.json(),id=data.ids?.[0];
     const pair=await registries(r);
     check(Array.isArray(data.ids)&&data.ids.length===1&&ID(id)&&id!==r.root&&id!==r.albumFolder&&id!==pair.private?.folder_id&&id!==pair.living?.folder_id,'provision-folder-mismatch');
     await current(s,r);const g=mutationGuard(s,r);
     const insert=await stmt('INSERT INTO '+table+"(family_id,drive_account_id,root_folder_id,folder_id,state) SELECT ?,?,?,?,'allocated' WHERE "+g.sql+' ON CONFLICT DO NOTHING',
      f,r.driveAccountId,r.root,id,...g.args).run();
     check(insert?.success!==false,'provision-conflict');
     await current(s,r);row=await registry(table,r);
    }
    check(row,'provision-conflict');
    await registries(r);
    let exists=await verifyChild(row.folder_id,table,row.state==='allocated');
    if(!exists){
     await current(s,r);const latest=await registry(table,r);
     check(latest?.folder_id===row.folder_id,'provision-conflict');
     if(latest.state==='allocated'){
      const response=await send(API+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
       id:row.folder_id,name:table===PRIVATE?'Joyfulnest Private Photo Data':'Joyfulnest Living Room',
       mimeType:MIME,parents:[r.root],appProperties:tag(table,r)
      })});
      if(response.ok)check((await response.json()).id===row.folder_id,'provision-folder-mismatch');
      else check(response.status===409,'provision-drive-unavailable');
     }
     await verifyChild(row.folder_id,table);
    }
    await current(s,r);
    const g=mutationGuard(s,r);
    const updated=await stmt('UPDATE '+table+" SET state='ready' WHERE family_id=? AND drive_account_id IS ? AND root_folder_id=? AND folder_id=? AND state='allocated' AND "+g.sql,
     f,r.driveAccountId,r.root,row.folder_id,...g.args).run();
    check(updated?.success!==false,'provision-conflict');
    await current(s,r);const ready=await registry(table,r);
    check(ready?.folder_id===row.folder_id&&ready.state==='ready','provision-conflict');
   }
   stage='S06-private-folder';
   await provisionOne(PRIVATE);
   stage='S07-living-folder';
   if(r.destination==='living')await provisionOne(LIVING);
   stage='S08-finalization';
   await current(s,r);
   return {ready:true,destination:r.destination,privateState:'ready',livingState:r.destination==='living'?'ready':null,recoveryInterlock:true,productionReady:false};
   }catch(e){
    const kind=['TypeError','ReferenceError','SyntaxError',
      'AbortError','TimeoutError','Error'].includes(e?.name)
      ? e.name : 'Other';
    console.warn('[JN-7M-STAGE]',{stage,kind});
    throw e;
   }
  }
 });
}
