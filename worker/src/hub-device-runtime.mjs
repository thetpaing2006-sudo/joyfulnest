// JN-V8-005: real Worker bridge for an explicitly isolated staging family.
// The existing domain is usable only under explicit test-apex opt-in. No implicit account fallback.
import {createDeviceDriveAdapter} from '../pilots/hub-device-photos/hub-device-drive.mjs';
import {createDeviceHubRouter} from '../pilots/hub-device-photos/hub-device-http.mjs';
import {createDeviceFamilyRouting} from './hub-device-family-routing.mjs';
import {createDeviceAccountSelector} from './hub-device-account-selection.mjs';
import {createDeviceFolderRegistry,createDeviceFolderProvisioner} from './hub-device-folder-registry.mjs';
import {createDeviceMemoryRouting} from '../pilots/hub-device-photos/hub-device-memory-intent.mjs';
import {createDeviceNewAlbumProvisioner} from '../pilots/hub-device-photos/hub-device-new-album.mjs';
import {verifySharedSchema} from './hub-device-schema-readiness.mjs';
const ID=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function deviceStageConfigured(env,request){
 if(env.HUB_DEVICE_PHOTO_PILOT!=='true'||env.HUB_DEVICE_SCHEMA_READY!=='true'||env.HUB_DEVICE_STAGING_ONLY!=='true'||!ID(env.HUB_DEVICE_STAGING_FAMILY)||!ID(env.HUB_DEVICE_STAGING_FOLDER)||!ID(env.HUB_DEVICE_STAGING_ACCOUNT))return false;
 try{
  const configured=new URL(env.HUB_DEVICE_STAGING_ORIGIN),u=new URL(request.url);
  return configured.origin===env.HUB_DEVICE_STAGING_ORIGIN&&configured.origin===u.origin&&
   (configured.protocol==='https:'||(['localhost','127.0.0.1'].includes(configured.hostname)&&configured.protocol==='http:'))&&
   (!['joyfulnest.life','www.joyfulnest.life'].includes(configured.hostname.toLowerCase().replace(/\.$/,''))||env.HUB_DEVICE_TEST_APEX==='true');
 }catch{return false;}
}
export const deviceFamilyAllowed=(env,request,session)=>deviceStageConfigured(env,request)&&session?.family_id===env.HUB_DEVICE_STAGING_FAMILY;
// Dynamic routing composition backed by the account-scoped folder registry.
// Not exposed by the stage HTTP entrypoint: the explicit staging pin stays intact.
export function buildDeviceDynamicRouting(env,familyId,{getConnection,getToken,checkCapacity,getFolder}){
 const connection=(f,a)=>getConnection(env,f,a);
 const token=(f,a)=>getToken(env,f,null,a);
 const folder=getFolder??createDeviceFolderRegistry({db:env.DB,familyId}).getFolder;
 const selectAccount=createDeviceAccountSelector({
  db:env.DB,familyId,getConnection:connection,getToken:token,
  checkCapacity:(f,t,n)=>checkCapacity(env,f,t,n),
  checkFolderReady:async(f,a,root)=>{
   const row=await folder(f,a,root);
   return !!row&&row.family_id===f&&row.drive_account_id===a&&row.root_folder_id===root&&row.state==='ready'&&ID(row.folder_id)&&row.folder_id!==root;
  }
 });
 return createDeviceFamilyRouting({
  familyId,selectAccount,getConnection:connection,getToken:token,getFolder:folder,
  allowAccount:async f=>f===familyId
 });
}
// 05A: dynamic album routing is opt-in internally; no change to the staging gate.
export function buildDeviceMemoryRouting(env,familyId,deps){
 const routing=buildDeviceDynamicRouting(env,familyId,deps);
 return createDeviceMemoryRouting({
  db:env.DB,familyId,...routing,
  checkCapacity:(f,t,n)=>deps.checkCapacity(env,f,t,n),
  canSave:deps.canSave
 });
}
// 05C internal composition; no public provisioning route or staging activation.
export function buildDeviceNewAlbumProvisioner(env,familyId,deps){
 const routing=buildDeviceDynamicRouting(env,familyId,deps);
 return createDeviceNewAlbumProvisioner({
  db:env.DB,familyId,resolveTarget:routing.resolveTarget,canSave:deps.canSave,
  request:(f,u,o,s)=>deps.request(env,f,u,o,s),
  checkWriteAllowed:async f=>f===familyId&&!await env.DB.prepare("SELECT id FROM family_recovery_jobs WHERE source_family_id=? OR target_family_id=? LIMIT 1").bind(f,f).first()
 });
}
// Owner-only internal provisioning, with existing Worker Drive budget and token helpers.
export function buildDeviceDynamicProvisioner(env,familyId,{getConnection,getToken,request}){
 return createDeviceFolderProvisioner({
  db:env.DB,familyId,
  getConnection:(f,a)=>getConnection(env,f,a),
  getToken:(f,a)=>getToken(env,f,null,a),
  request:(f,u,o,s)=>request(env,f,u,o,s),
  checkWriteAllowed:async f=>f===familyId&&!await env.DB.prepare("SELECT id FROM family_recovery_jobs WHERE source_family_id=? OR target_family_id=? LIMIT 1").bind(f,f).first()
 });
}
// 07A: explicit second gate, separate from the original single-account
// stage pilot. Schema checks are read-only; this does not migrate D1.
// Explicit false/partial configuration disables the stage rather than
// silently reverting to the old unshared upload protocol.
const sharedRequested=env=>env.HUB_DEVICE_SHARED_MEDIA_PILOT!==undefined||env.HUB_DEVICE_SHARED_SCHEMA_READY!==undefined;
const sharedFlags=env=>env.HUB_DEVICE_SHARED_MEDIA_PILOT==='true'&&env.HUB_DEVICE_SHARED_SCHEMA_READY==='true';
export async function deviceSharedStageReady(env,family){
 if(!sharedFlags(env)||family!==env.HUB_DEVICE_STAGING_FAMILY||!ID(family))return false;
 try{
  // Verify definitions (not only names) of every reviewed table, guard and
  // explicit index. No readiness writes, migration, or cached authorization.
  if(!await verifySharedSchema(env.DB))return false;
  // Do not silently backfill or reinterpret uploads from the earlier pilot.
  const bad=await env.DB.prepare(`SELECT b.id FROM hub_device_batches b WHERE b.family_id=? AND (
   NOT EXISTS(SELECT 1 FROM hub_device_memory_intents i WHERE i.batch_id=b.id AND i.family_id=b.family_id AND i.drive_account_id IS b.drive_account_id)
   OR EXISTS(SELECT 1 FROM hub_device_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id AND NOT EXISTS(
    SELECT 1 FROM hub_device_media_claims c WHERE c.photo_id=p.id AND c.batch_id=b.id AND c.family_id=b.family_id AND c.sha256=p.sha256 AND c.drive_account_id IS b.drive_account_id))
   ) LIMIT 1`).bind(family).first();
  return !bad;
 }catch{return false;}
}
export function buildDeviceStageRuntime(env,{getConnection,getToken,request,checkCapacity,approvePhoto,clock=()=>new Date()},{shared=false}={}){
 const db=env.DB,family=env.HUB_DEVICE_STAGING_FAMILY,account=env.HUB_DEVICE_STAGING_ACCOUNT==='PRIMARY'?null:env.HUB_DEVICE_STAGING_ACCOUNT;
 const checkWriteAllowed=async f=>f===family&&!await db.prepare("SELECT id FROM family_recovery_jobs WHERE source_family_id=? OR target_family_id=? LIMIT 1").bind(f,f).first();
 const canPost=async s=>{
  if(s.family_id!==family||s.role==='guest')return false;
  if(!['parent','child'].includes(s.role))return ['owner','admin','family_admin'].includes(s.role);
  const row=await db.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform'").bind('auth.permissions.'+s.family_id+'.'+s.user_id).first();
  if(!row)return true;
  try{const denied=JSON.parse(row.value_json).denied||[];return Array.isArray(denied)&&!denied.includes('hubPost')&&!denied.includes('memoryUpload');}catch{return false;}
 };
 const folderFor=async f=>{
  if(env.HUB_DEVICE_STAGING_FOLDER!=='AUTO')return env.HUB_DEVICE_STAGING_FOLDER;
  return (await db.prepare("SELECT folder_id FROM hub_device_stage_folder WHERE family_id=? AND drive_account_id IS ? AND state='ready'").bind(f,account).first())?.folder_id;
 };
 // Stage remains explicitly restricted to its configured family/account.
 // The same routing contract can later accept a dynamic server-side selector
 // and the account-scoped registry without changing the Drive adapter.
 const routing=createDeviceFamilyRouting({
  familyId:family,
  selectAccount:async()=>account,
  allowAccount:async(f,a)=>f===family&&a===account,
  getConnection:(f,a)=>getConnection(env,f,a),
  getToken:(f,a)=>getToken(env,f,null,a),
  getFolder:async(f,a,root)=>{
   if(env.HUB_DEVICE_STAGING_FOLDER!=='AUTO'){
    return {family_id:f,drive_account_id:a,root_folder_id:root,folder_id:env.HUB_DEVICE_STAGING_FOLDER,state:'ready'};
   }
   return await db.prepare("SELECT family_id,drive_account_id,root_folder_id,folder_id,state FROM hub_device_stage_folder WHERE family_id=? AND drive_account_id IS ? AND state='ready'").bind(f,a).first();
  }
 });
 const drive=createDeviceDriveAdapter({db,request:(f,u,o,s)=>request(env,f,u,o,s),resolveTarget:routing.resolveTarget,checkWriteAllowed,checkCapacity:async(f,t,n)=>f===family&&!await checkCapacity(env,f,t,n),approvePhoto,clock});
 const result={drive,clock,canPost,checkWriteAllowed,folderFor,selectDriveAccount:routing.selectDriveAccount};
 if(shared){
  // All new and existing album operations still use the explicitly pinned
  // stage account, never the user's currently selected Drive as a fallback.
  const memoryRouting=createDeviceMemoryRouting({db,familyId:family,...routing,
   checkCapacity:(f,t,n)=>checkCapacity(env,f,t,n),canSave:canPost});
  const newAlbumProvisioner=createDeviceNewAlbumProvisioner({db,familyId:family,
   resolveTarget:routing.resolveTarget,canSave:canPost,checkWriteAllowed,request:(f,u,o,s)=>request(env,f,u,o,s)});
  Object.assign(result,{memoryRouting,newAlbumProvisioner,sharedMedia:true,sharedDeletion:true,sharedGallery:true});
 }
 return result;
}
export async function handleDeviceStage(request,env,session,deps){
 if(!session)return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
 if(!deviceFamilyAllowed(env,request,session))return Response.json({error:'Device photo pilot unavailable'},{status:404,headers:{'Cache-Control':'no-store'}});
 const requested=sharedRequested(env);
 const shared=requested&&await deviceSharedStageReady(env,session.family_id);
 const capability=new URL(request.url).pathname==='/api/family/hub/device/capability'&&request.method==='GET';
 if(requested&&!shared){
  if(capability)return Response.json({enabled:false,memories:false},{headers:{'Cache-Control':'private, no-store'}});
  return Response.json({error:'Shared device staging unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
 const runtime=buildDeviceStageRuntime(env,deps,{shared});
 if(capability){
  // A missing staging table or AI binding keeps the new composer disabled.
  let enabled=false;
  try{
   await env.DB.prepare('SELECT id FROM hub_device_batches LIMIT 1').bind().first();
   await env.DB.prepare('SELECT post_id FROM hub_device_posts LIMIT 1').bind().first();
   enabled=!!env.OPENAI_API_KEY&&!!await runtime.folderFor(session.family_id)&&await runtime.canPost(session)&&await runtime.checkWriteAllowed(session.family_id);
  }catch{}
  return Response.json(shared?{enabled,memories:enabled}:{enabled},{headers:{'Cache-Control':'private, no-store'}});
 }
 if(new URL(request.url).pathname==='/api/family/hub/device/provision'&&request.method==='POST'){
  if(session.role!=='owner'||request.headers.get('Origin')!==new URL(request.url).origin||env.HUB_DEVICE_STAGING_FOLDER!=='AUTO')return Response.json({error:'Provisioning restricted'},{status:403,headers:{'Cache-Control':'no-store'}});
  try{await provisionStageFolder(env,session,runtime,deps);return Response.json({ready:true},{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({error:'Staged Drive folder not confirmed. Retry safely.'},{status:503,headers:{'Cache-Control':'no-store'}});}
 }
 if(request.method==="POST"&&!env.OPENAI_API_KEY)return Response.json({error:"Photo moderation unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
 return await createDeviceHubRouter({db:env.DB,getSession:async()=>session,runtime,enabled:true})(request);
}
// Owner-only isolated staging provisioning. The generated ID is durably
// reserved before creating a file; retry reconciles the same ID.
async function provisionStageFolder(env,session,runtime,{getConnection,getToken,request}){
 const db=env.DB,f=session.family_id,a=await runtime.selectDriveAccount(f);
 if(!await runtime.checkWriteAllowed(f))throw Error('Recovery lock');
 const connection=await getConnection(env,f,a);
 if(!connection?.root_folder_id||!connection.refresh_token_encrypted)throw Error('Drive unavailable');
 const root=connection.root_folder_id,token=await getToken(env,f,null,a),api='https://www.googleapis.com/drive/v3/files';
 const send=(url,opts={})=>request(env,f,url,{...opts,headers:{Authorization:'Bearer '+token,...opts.headers},signal:AbortSignal.timeout(15000)},'hub-device-folder');
 let row=await db.prepare('SELECT * FROM hub_device_stage_folder WHERE family_id=?').bind(f).first();
 if(!row){
  const ids=await send(api+'/generateIds?count=1&space=drive&type=files');if(!ids.ok)throw Error('Drive ID');
  const data=await ids.json(),folder=data.ids?.[0];if(!ID(folder)||folder===root)throw Error('Drive ID');
  await db.prepare("INSERT INTO hub_device_stage_folder(family_id,drive_account_id,root_folder_id,folder_id,state) VALUES(?,?,?,?,'allocated') ON CONFLICT(family_id) DO NOTHING").bind(f,a,root,folder).run();
  row=await db.prepare('SELECT * FROM hub_device_stage_folder WHERE family_id=?').bind(f).first();
 }
 if(!row||row.drive_account_id!==a||row.root_folder_id!==root)throw Error('Pinned folder changed');
 const fields='?fields=id,parents,trashed,mimeType,appProperties',url=api+'/'+encodeURIComponent(row.folder_id)+fields;
 let response=await send(url);
 if(response.status===404&&row.state==='allocated'){
  if(!await runtime.checkWriteAllowed(f))throw Error('Recovery lock');
  const made=await send(api+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:row.folder_id,name:'Joyfulnest Living Room - Staging',mimeType:'application/vnd.google-apps.folder',parents:[root],appProperties:{joyfulnestPurpose:'hub-device-folder',familyId:f}})});
  if(!made.ok&&made.status!==409)throw Error('Folder create failed');
  response=await send(url);
 }
 if(!response.ok)throw Error('Folder readback');
 const m=await response.json();
 if(m.id!==row.folder_id||m.trashed!==false||m.mimeType!=='application/vnd.google-apps.folder'||m.parents?.length!==1||m.parents[0]!==root||m.appProperties?.joyfulnestPurpose!=='hub-device-folder'||m.appProperties?.familyId!==f)throw Error('Folder mismatch');
 if(row.state==='allocated')await db.prepare("UPDATE hub_device_stage_folder SET state='ready' WHERE family_id=? AND folder_id=? AND state='allocated'").bind(f,row.folder_id).run();
}
