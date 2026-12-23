// 08B provider implementation candidate. NOT registered in any Worker route.
// Uses actual Drive v3 HTTP and R2 Workers binding contracts. All runtime
// dependencies are explicitly supplied by a trusted, scoped integration.
import {budgetedDriveFetch,countKpis} from '../../src/drive-budget.js';
import {cachedDriveToken} from '../../src/drive-token.js';
import {storagePolicy,reserveR2Operation} from '../../src/storage-policy.js';
import {photoKey} from '../../src/photo-r2-pilot.js';
const API='https://www.googleapis.com/drive/v3/files';
const UPLOAD='https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
const ID=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const HASH=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Error(code);};
const LEASE=2*3600000;
const max={archive:2000000,privateSupplement:152+65526+8*1024*1024,viewer:600000,thumbnail:80000};
const validMime=(kind,mime)=>kind==='archive'?mime==='image/jpeg':kind==='privateSupplement'?mime==='application/octet-stream':['image/webp','image/jpeg'].includes(mime);
const enc=new TextEncoder();
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
const hashText=x=>digest(enc.encode(x));
function validateLocation(loc,p,family,kinds){
 const parts=loc?.key?.split('/');
 const a=p?.expected;
 check(parts?.length===5&&parts.slice(0,3).every(ID)&&parts[0]===family&&/^[0-8]$/.test(parts[3])&&kinds.includes(parts[4])&&a?.role===parts[4]&&validMime(a.role,a.mime)&&Number.isSafeInteger(a.size)&&a.size>0&&a.size<=max[a.role]&&HASH(a.sha256)&&p.claim&&p.claim.scope===JSON.stringify(parts.slice(0,3))&&typeof p.guard==='function','provider-scope-mismatch');
 return parts;
}
async function verifyBytes(bytes,a){check(bytes instanceof Uint8Array&&bytes.length===a.size&&await digest(bytes)===a.sha256,'provider-integrity-mismatch');return bytes;}
async function bounded(response,a){
 check(response.ok&&response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()===a.mime&&response.body,'provider-readback-unavailable');
 const length=response.headers.get('content-length');if(length!==null)check(/^\d+$/.test(length)&&Number(length)===a.size,'provider-size-mismatch');
 const reader=response.body.getReader(),data=new Uint8Array(a.size);let offset=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;check(offset+value.length<=data.length,'provider-size-mismatch');data.set(value,offset);offset+=value.length;}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 check(offset===data.length,'provider-size-mismatch');return verifyBytes(data,a);
}
function multipart(meta,bytes,mime){
 const boundary='jn_'+crypto.randomUUID().replaceAll('-','');
 return {body:new Blob([enc.encode('--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: '+mime+'\r\n\r\n'),bytes,enc.encode('\r\n--'+boundary+'--\r\n')]),type:'multipart/related; boundary='+boundary};
}
const fields='id,parents,trashed,mimeType,driveId,owners(permissionId),shared,appProperties,size';
const fileUrl=id=>API+'/'+encodeURIComponent(id);
const accountKey=a=>a===null?'primary':'account:'+a;
const folderMime='application/vnd.google-apps.folder';
const onlyParent=(m,id)=>Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===id;
const propsMatch=(m,p)=>Object.entries(p).every(([k,v])=>m.appProperties?.[k]===v);

// Verify pre-existing folders; never list/create folders by name or alter ACLs.
// Target is supplied from server-owned album/account registry, not client.
// Only My Drive, direct root children, owner-only private supplement folder.
// Reject Shared Drives or any extra permissions, including inherited sharing.
export function createPhotoV2FolderVerifier({enabled=false,familyId,request,resolveTarget}={}){
 check(enabled===true&&ID(familyId)&&typeof request==='function'&&typeof resolveTarget==='function','provider-disabled');
 const send=(t,url)=>request(familyId,url,{headers:{Authorization:'Bearer '+t.token},signal:AbortSignal.timeout(15000),redirect:'error'},'photo-v2');
 async function meta(t,id){const r=await send(t,fileUrl(id)+'?fields='+encodeURIComponent(fields));check(r.ok,'provider-folder-unavailable');return r.json();}
 return async (s,q)=>{
  check(s?.family_id===familyId&&['memory','living'].includes(q?.destination),'provider-family-mismatch');
  const t=await resolveTarget(s,q);
  check(t?.familyId===familyId&&(t.driveAccountId===null||ID(t.driveAccountId))&&[t.rootFolderId,t.archiveFolderId,t.privateFolderId].every(ID)&&new Set([t.rootFolderId,t.archiveFolderId,t.privateFolderId]).size===3&&typeof t.token==='string'&&t.token.length>0,'provider-target-unavailable');
  if(q.destination==='memory')check(t.driveAccountId===q.pinnedAccount&&t.archiveFolderId===q.archiveFolderId,'provider-album-mismatch');
  const [root,archive,priv]=await Promise.all([meta(t,t.rootFolderId),meta(t,t.archiveFolderId),meta(t,t.privateFolderId)]);
  const folder=(m,id)=>m.id===id&&m.trashed===false&&m.mimeType===folderMime&&!m.driveId&&m.owners?.length===1&&ID(m.owners[0].permissionId);
  check(folder(root,t.rootFolderId)&&folder(archive,t.archiveFolderId)&&folder(priv,t.privateFolderId)&&onlyParent(archive,t.rootFolderId)&&onlyParent(priv,t.rootFolderId)&&root.owners[0].permissionId===archive.owners[0].permissionId&&root.owners[0].permissionId===priv.owners[0].permissionId,'provider-folder-mismatch');
  if(q.destination==='living')check(propsMatch(archive,{joyfulnestPurpose:'hub-device-folder',familyId,...(t.requireRegistryAccountTag===true?{driveAccountKey:accountKey(t.driveAccountId)}:{})}),'provider-living-folder-mismatch');
  check(priv.shared===false&&propsMatch(priv,{joyfulnestPurpose:'photo-v2-private',familyId,driveAccountKey:accountKey(t.driveAccountId)}),'provider-private-folder-mismatch');
  const r=await send(t,fileUrl(t.privateFolderId)+'/permissions?fields='+encodeURIComponent('nextPageToken,permissions(id,type,role,deleted,permissionDetails)')+'&pageSize=100');
  check(r.ok,'provider-private-acl-unavailable');const acl=await r.json();
  check(!acl.nextPageToken&&acl.permissions?.length===1&&acl.permissions[0].id===priv.owners[0].permissionId&&acl.permissions[0].type==='user'&&acl.permissions[0].role==='owner'&&!acl.permissions[0].deleted,'provider-private-acl-denied');
  return {familyId,driveAccountId:t.driveAccountId,rootFolderId:t.rootFolderId,archiveFolderId:t.archiveFolderId,privateFolderId:t.privateFolderId,privateFolderRestricted:true,ownerPermissionId:priv.owners[0].permissionId};
 };
}

// resolveAccess must re-read exact account connection and obtain its cached
// OAuth token, and confirm current folder proof; no active-account fallback.
export function createPhotoV2DriveProvider({enabled=false,familyId,request,resolveAccess,journal,checkCapacity}={}){
 check(enabled===true&&ID(familyId)&&[request,resolveAccess,checkCapacity,journal?.findDriveAllocation,journal?.pinDriveAllocation].every(fn=>typeof fn==='function'),'provider-disabled');
 const send=(t,url,options={})=>request(familyId,url,{...options,headers:{Authorization:'Bearer '+t.token,...options.headers},signal:AbortSignal.timeout(15000),redirect:'error'},'photo-v2');
 async function info(loc,p){
  validateLocation(loc,p,familyId,['archive','privateSupplement']);
  check((loc.accountId===null||ID(loc.accountId))&&ID(loc.folderId),'provider-location-mismatch');
  await p.guard();
  const t=await resolveAccess(familyId,loc.accountId);
  check(t?.familyId===familyId&&t.driveAccountId===loc.accountId&&typeof t.token==='string'&&t.token.length>0&&t.privateFolderRestricted===true&&loc.folderId===(p.expected.role==='archive'?t.archiveFolderId:t.privateFolderId),'provider-route-mismatch');
  const assetKey=await hashText(loc.key),binding=await hashText(JSON.stringify([loc.key,loc.accountId,t.rootFolderId,loc.folderId,p.expected]));
  const fileId=await journal.findDriveAllocation(p.claim,assetKey,binding);
  return {t,assetKey,binding,fileId,props:{joyfulnestPurpose:'photo-v2',role:p.expected.role,binding}};
 }
 async function checkPrivate(t){
  check(ID(t.rootFolderId)&&ID(t.privateFolderId)&&ID(t.ownerPermissionId),'provider-private-route-unavailable');
  const r=await send(t,fileUrl(t.privateFolderId)+'?fields='+encodeURIComponent(fields));check(r.ok,'provider-private-folder-unavailable');
  const m=await r.json();check(m.id===t.privateFolderId&&m.trashed===false&&m.mimeType===folderMime&&!m.driveId&&m.shared===false&&onlyParent(m,t.rootFolderId)&&m.owners?.length===1&&m.owners[0].permissionId===t.ownerPermissionId&&propsMatch(m,{joyfulnestPurpose:'photo-v2-private',familyId,driveAccountKey:accountKey(t.driveAccountId)}),'provider-private-folder-mismatch');
  const aclResponse=await send(t,fileUrl(t.privateFolderId)+'/permissions?fields='+encodeURIComponent('nextPageToken,permissions(id,type,role,deleted)')+'&pageSize=100');
  check(aclResponse.ok,'provider-private-acl-unavailable');const acl=await aclResponse.json();
  check(!acl.nextPageToken&&acl.permissions?.length===1&&acl.permissions[0].id===t.ownerPermissionId&&acl.permissions[0].type==='user'&&acl.permissions[0].role==='owner'&&!acl.permissions[0].deleted,'provider-private-acl-denied');
 }
 async function read(loc,p){
  const i=await info(loc,p);if(!i.fileId)return null;
  const r=await send(i.t,fileUrl(i.fileId)+'?fields='+encodeURIComponent(fields));
  if(r.status===404)return null;
  check(r.ok,'provider-metadata-unavailable');const m=await r.json();
  check(m.id===i.fileId&&m.trashed===false&&!m.driveId&&m.mimeType===p.expected.mime&&String(m.size)===String(p.expected.size)&&onlyParent(m,loc.folderId)&&propsMatch(m,i.props),'provider-file-mismatch');
  if(p.expected.role==='privateSupplement')check(m.shared===false&&m.owners?.length===1&&m.owners[0].permissionId===i.t.ownerPermissionId,'provider-private-file-shared');
  return bounded(await send(i.t,fileUrl(i.fileId)+'?alt=media'),p.expected);
 }
 async function putIfAbsent(loc,bytes,mime,p){
  let i=await info(loc,p);
  await verifyBytes(bytes,p.expected);check(mime===p.expected.mime,'provider-mime-mismatch');check(await checkCapacity(familyId,i.t,p.expected.size)===true,'provider-capacity-denied');
  if(!i.fileId){
   const r=await send(i.t,API+'/generateIds?count=1&space=drive&type=files');check(r.ok,'provider-id-unavailable');
   const ids=(await r.json()).ids;check(Array.isArray(ids)&&ids.length===1&&ID(ids[0]),'provider-id-invalid');
   await p.guard();await journal.pinDriveAllocation(p.claim,i.assetKey,i.binding,ids[0]);
  }
  i=await info(loc,p);check(ID(i.fileId),'provider-id-not-pinned');
  if(p.expected.role==='privateSupplement')await checkPrivate(i.t);
  const current=await info(loc,p);
  check(current.fileId===i.fileId&&current.binding===i.binding&&current.t.token===i.t.token,'provider-route-changed-before-create');
  const payload=multipart({id:i.fileId,name:'jn-photo-'+i.assetKey.slice(0,32)+(mime==='image/jpeg'?'.jpg':'.bin'),mimeType:mime,parents:[loc.folderId],appProperties:i.props},bytes,mime);
  // Never retry a POST blindly. 409 is not success until independent readback.
  const r=await send(i.t,UPLOAD,{method:'POST',headers:{'Content-Type':payload.type},body:payload.body});
  if(r.ok)check((await r.json()).id===i.fileId,'provider-create-id-mismatch');else check(r.status===409,'provider-create-unconfirmed');
 }
 return {read,putIfAbsent,async reference(loc,p){const i=await info(loc,p);check(ID(i.fileId),'provider-id-not-pinned');return i.fileId;}};
}

// R2 key exactly matches the existing recovery/expiry ledger. The provisional
// stable media ID (v2-<scope hash>) must be the canonical v2 photo ID later.
export async function photoV2CacheIdentity(loc,p,familyId){
 const parts=validateLocation(loc,p,familyId,['viewer','thumbnail']);
 check(loc.familyId===familyId&&ID(p.archiveRef),'provider-cache-archive-required');
 const mediaId='v2-'+await hashText(parts.slice(0,4).join('/'));
 return {mediaId,key:photoKey(familyId,mediaId,p.expected.role,p.archiveRef)};
}
export function createPhotoV2R2Provider({enabled=false,env,familyId,clock=Date.now}={}){
 check(enabled===true&&ID(familyId)&&env?.DB&&typeof env.PHOTOS?.get==='function'&&typeof env.PHOTOS?.put==='function','provider-disabled');
 const db=env.DB,bucket=env.PHOTOS;
 const rowFor=key=>db.prepare('SELECT * FROM photo_r2_pilot_objects WHERE object_key=?').bind(key).first();
 async function info(loc,p){await p.guard();const i=await photoV2CacheIdentity(loc,p,familyId);const policy=await storagePolicy(env);return {...i,policy};}
 function matches(row,i,p){return row&&row.family_id===familyId&&row.media_id===i.mediaId&&row.kind===p.expected.role&&row.bytes===p.expected.size&&row.drive_file_id===p.archiveRef&&['pending','ready'].includes(row.state)&&row.expires_at>clock();}
 async function read(loc,p){
  const i=await info(loc,p),row=await rowFor(i.key);
  if(!row)return null;
  check(!await db.prepare('SELECT family_id FROM photo_r2_pilot_archives WHERE family_id=?').bind(familyId).first(),'provider-cache-family-archived');
  check(matches(row,i,p),'provider-cache-ledger-mismatch');
  check(await reserveR2Operation(env,'read',i.policy),'provider-cache-read-budget');
  const obj=await bucket.get(i.key);if(!obj){check(row.state==='pending','provider-ready-cache-missing');return null;}
  check(obj.size===p.expected.size&&obj.httpMetadata?.contentType===p.expected.mime&&obj.customMetadata?.sha256===p.expected.sha256,'provider-cache-metadata-mismatch');
  const bytes=await bounded(new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata.contentType,'Content-Length':String(obj.size)}}),p.expected);
  if(row.state==='pending'){
   await p.guard();
   const ttl=(p.expected.role==='thumbnail'?i.policy.thumbnailHours:i.policy.viewerHours)*3600000;
   const updated=await db.prepare("UPDATE photo_r2_pilot_objects SET state='ready',expires_at=? WHERE object_key=? AND state='pending' AND expires_at=? AND expires_at>? AND NOT EXISTS (SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?)").bind(clock()+ttl,i.key,row.expires_at,clock(),familyId).run();
   check(Number(updated.meta?.changes)===1,'provider-cache-claim-lost');
  }
  return bytes;
 }
 async function putIfAbsent(loc,bytes,mime,p){
  const i=await info(loc,p),a=p.expected,policy=i.policy;
  await verifyBytes(bytes,p.expected);check(mime===p.expected.mime,'provider-mime-mismatch');
  check(policy.cacheWrites===1,'provider-cache-writes-disabled');
  const size=a.size,kindCap=(a.role==='thumbnail'?policy.thumbnailMB:policy.r2MB-policy.thumbnailMB)*1000000;
  await db.prepare("INSERT INTO photo_r2_pilot_objects(object_key,family_id,media_id,kind,bytes,drive_file_id,state,expires_at) SELECT ?,?,?,?,?,?,'pending',? WHERE NOT EXISTS (SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?) AND (SELECT COALESCE(SUM(bytes),0)+?<=? AND COALESCE(SUM(CASE WHEN family_id=? THEN bytes ELSE 0 END),0)+?<=? AND COALESCE(SUM(CASE WHEN kind=? THEN bytes ELSE 0 END),0)+?<=? FROM photo_r2_pilot_objects) ON CONFLICT(object_key) DO NOTHING").bind(i.key,familyId,i.mediaId,a.role,size,p.archiveRef,clock()+LEASE,familyId,size,policy.r2MB*1000000,familyId,size,policy.familyMB*1000000,a.role,size,kindCap).run();
  const row=await rowFor(i.key);check(matches(row,i,p)&&row.state==='pending'&&row.expires_at-clock()>30000,'provider-cache-capacity-or-claim');
  check(!await db.prepare('SELECT family_id FROM photo_r2_pilot_archives WHERE family_id=?').bind(familyId).first(),'provider-cache-family-archived');
  check(await reserveR2Operation(env,'write',policy),'provider-cache-write-budget');
  await p.guard();
  // Atomic create only. A null result is a conditional conflict, independently
  // verified by the following read. Keep pending reservation on ambiguous error.
  await bucket.put(i.key,bytes,{onlyIf:new Headers({'If-None-Match':'*'}),httpMetadata:{contentType:mime},customMetadata:{sha256:a.sha256}});
 }
 return {read,putIfAbsent,async reference(loc,p){return (await photoV2CacheIdentity(loc,p,familyId)).key;}};
}

// Production-shaped dependency wrapper, no route or automatic invocation.
export function createPhotoV2ProviderPair({enabled=false,env,familyId,journal,resolveAccess,checkCapacity,driveRuntime}={}){
 check(enabled===true,'provider-disabled');
 const request=(f,url,options,source)=>budgetedDriveFetch(env,f,url,options,source,driveRuntime);
 return {drive:createPhotoV2DriveProvider({enabled,familyId,request,resolveAccess,journal,checkCapacity}),cache:createPhotoV2R2Provider({enabled,env,familyId})};
}

// Request-scoped composition for the existing context resolver/executor.
// resolveTarget must use the existing server-owned registry and exact account
// token getter. A new factory instance is required for EACH execution/retry.
// A changed credential, root or folder forces a fresh ACL verification.
export function createPhotoV2ProviderSession({enabled=false,env,familyId,journal,resolveTarget,checkCapacity,driveRuntime}={}){
 check(enabled===true&&typeof resolveTarget==='function','provider-disabled');
 const request=(f,url,options,source)=>budgetedDriveFetch(env,f,url,options,source,driveRuntime);
 let active=null;
 async function resolveFolders(s,q){
  check(s?.family_id===familyId,'provider-family-mismatch');
  const t=await resolveTarget(s,q);
  check(t?.familyId===familyId&&typeof t.token==='string'&&t.token.length>0,'provider-target-unavailable');
  const identity=JSON.stringify([t.familyId,t.driveAccountId,t.rootFolderId,t.archiveFolderId,t.privateFolderId,t.token,q.destination]);
  if(!active||active.identity!==identity){
   active=null;
   const verify=createPhotoV2FolderVerifier({enabled:true,familyId,request,resolveTarget:async()=>t});
   const proof=await verify(s,q);
   active={identity,proof,token:t.token};
  }
  if(q.destination==='memory')check(active.proof.driveAccountId===q.pinnedAccount&&active.proof.archiveFolderId===q.archiveFolderId,'provider-album-mismatch');
  return {...active.proof};
 }
 async function resolveAccess(f,a){
  check(active&&f===familyId&&a===active.proof.driveAccountId,'provider-route-mismatch');
  return {...active.proof,token:active.token};
 }
 return {resolveFolders,...createPhotoV2ProviderPair({enabled,env,familyId,journal,resolveAccess,checkCapacity:checkCapacity??createPhotoV2CapacityGuard({enabled,env,familyId,driveRuntime}),driveRuntime})};
}


// Exact connection lookup and existing cached OAuth refresh; no fallback to
// active account. selectFolders is an internal registry function, never a
// client-supplied payload. decrypt is the existing Worker decryptSecret hook.
export function createPhotoV2TargetResolver({enabled=false,env,familyId,selectFolders,decrypt,oauthFetcher=fetch}={}){
 check(enabled===true&&ID(familyId)&&env?.DB&&[selectFolders,decrypt,oauthFetcher].every(f=>typeof f==='function'),'provider-disabled');
 let localCredential=null;
 return async (s,q)=>{
  check(s?.family_id===familyId,'provider-family-mismatch');
  const chosen=await selectFolders(s,q);
  check(chosen?.familyId===familyId&&(chosen.driveAccountId===null||ID(chosen.driveAccountId))&&[chosen.archiveFolderId,chosen.privateFolderId].every(ID),'provider-registry-unavailable');
  const account=chosen.driveAccountId;
  if(q.destination==='memory')check(account===q.pinnedAccount&&chosen.archiveFolderId===q.archiveFolderId,'provider-album-mismatch');
  const c=account===null?await env.DB.prepare("SELECT * FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''").bind(familyId).first():await env.DB.prepare("SELECT * FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''").bind(familyId,account).first();
  check(c?.family_id===familyId&&ID(c.root_folder_id)&&(account===null||c.id===account),'provider-connection-unavailable');
  if(chosen.rootFolderId!==undefined)check(chosen.rootFolderId===c.root_folder_id,'provider-registry-root-mismatch');
  const credentialKey=JSON.stringify([account,c.root_folder_id,c.refresh_token_encrypted,c.updated_at]);
  if(!localCredential||localCredential.key!==credentialKey){
   localCredential={key:credentialKey,token:await cachedDriveToken(env,familyId,account,c,decrypt,countKpis,oauthFetcher)};
  }
  const token=localCredential.token;
  return {...chosen,rootFolderId:c.root_folder_id,token};
 };
}

// One capacity snapshot per exact connection in a request, conservative
// cumulative bytes for newly attempted Drive writes. No automatic rollover.
export function createPhotoV2CapacityGuard({enabled=false,env,familyId,driveRuntime}={}){
 check(enabled===true&&ID(familyId)&&env?.DB,'provider-disabled');
 let capacity=null;
 return async(f,t,bytes)=>{
  check(f===familyId&&t?.familyId===familyId&&typeof t.token==='string'&&Number.isSafeInteger(bytes)&&bytes>0,'provider-capacity-scope');
  const key=JSON.stringify([t.driveAccountId,t.rootFolderId,t.token]);
  if(!capacity||capacity.key!==key){
   const r=await budgetedDriveFetch(env,f,'https://www.googleapis.com/drive/v3/about?fields=storageQuota',{headers:{Authorization:'Bearer '+t.token},signal:AbortSignal.timeout(15000),redirect:'error'},'photo-v2-capacity',driveRuntime);
   check(r.ok,'provider-capacity-unavailable');
   const q=(await r.json()).storageQuota,limit=Number(q?.limit),used=Number(q?.usage);
   check(Number.isSafeInteger(limit)&&limit>0&&Number.isSafeInteger(used)&&used>=0,'provider-capacity-unavailable');
   const policy=await storagePolicy(env);
   capacity={key,free:Math.max(0,limit-used-Math.max(policy.driveReserveMB*1000000,limit*policy.driveReservePercent/100))};
  }
  if(capacity.free<bytes)return false;
  capacity.free-=bytes;return true;
 };
}


// 08C read-only R2 adapter. Invoke ONLY after trusted per-object ACL/ledger
// lookup; this adapter is not an auth function or a public route. No writes.
export function createPhotoV2CacheReader({enabled=false,env,familyId}={}){
 check(enabled===true&&ID(familyId)&&env?.DB&&typeof env.PHOTOS?.get==='function','provider-disabled');
 return async ({key,mime,sha256,size}={})=>{
  check(typeof key==='string'&&key.startsWith('families/'+encodeURIComponent(familyId)+'/')&&HASH(sha256)&&['image/webp','image/jpeg'].includes(mime)&&Number.isSafeInteger(size)&&size>0&&size<=600000,'provider-cache-read-scope');
  const policy=await storagePolicy(env);
  if(!await reserveR2Operation(env,'read',policy))return null;
  const obj=await env.PHOTOS.get(key);
  if(!obj||obj.size!==size||obj.httpMetadata?.contentType!==mime||obj.customMetadata?.sha256!==sha256||!obj.body)return null;
  const reader=obj.body.getReader(),data=new Uint8Array(size);let offset=0;
  try{for(;;){const {value,done}=await reader.read();if(done)break;if(offset+value.byteLength>size)return null;data.set(value,offset);offset+=value.byteLength;}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  return offset===size&&await digest(data)===sha256?new Blob([data],{type:mime}):null;
 };
}

// STAB-004C.3: internal published archive reader; no journal or write path.
export async function readPublishedPhotoV2Archive({enabled=false,session,proof:p,resolveTarget,request}={}){
 if(enabled!==true||!['owner','family_admin','parent','child'].includes(session?.role)||session.family_id!==p?.familyId||![p.familyId,p.photoId,p.archiveRef,p.uploaderId,p.requestId,p.archiveFolderId,p.privateFolderId].every(ID)||!(p.driveAccountId===null||ID(p.driveAccountId))||!['memory','living'].includes(p.destination)||!Number.isInteger(p.position)||p.position<0||p.position>8||!Number.isInteger(p.archiveBytes)||p.archiveBytes<1||p.archiveBytes>max.archive||!HASH(p.archiveSha256))return null;
 const q={destination:p.destination,pinnedAccount:p.driveAccountId,archiveFolderId:p.archiveFolderId};
 const t=await resolveTarget(session,q);
 check(t.driveAccountId===p.driveAccountId&&t.archiveFolderId===p.archiveFolderId&&t.privateFolderId===p.privateFolderId,'provider-route-mismatch');
 const verify=createPhotoV2FolderVerifier({enabled:true,familyId:p.familyId,request,resolveTarget:async()=>t});
 const folder=await verify(session,q);
 const a={role:'archive',mime:'image/jpeg',size:p.archiveBytes,sha256:p.archiveSha256};
 const key=[p.familyId,p.uploaderId,p.requestId,String(p.position),'archive'].join('/');
 const binding=await hashText(JSON.stringify([key,p.driveAccountId,folder.rootFolderId,p.archiveFolderId,a]));
 const send=url=>request(p.familyId,url,{headers:{Authorization:'Bearer '+t.token},signal:AbortSignal.timeout(15000),redirect:'error'},'photo-v2-metadata');
 const r=await send(fileUrl(p.archiveRef)+'?fields='+encodeURIComponent(fields));
 check(r.ok,'provider-metadata-unavailable');const m=await r.json();
 check(m.id===p.archiveRef&&m.trashed===false&&!m.driveId&&m.mimeType===a.mime&&String(m.size)===String(a.size)&&onlyParent(m,p.archiveFolderId)&&propsMatch(m,{joyfulnestPurpose:'photo-v2',role:'archive',binding}),'provider-file-mismatch');
 return bounded(await send(fileUrl(p.archiveRef)+'?alt=media'),a);
}
