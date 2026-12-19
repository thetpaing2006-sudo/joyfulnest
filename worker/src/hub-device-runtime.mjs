// JN-V8-005: real Worker bridge for an explicitly isolated staging family.
// The existing domain is usable only under explicit test-apex opt-in. No implicit account fallback.
import {createDeviceDriveAdapter} from '../pilots/hub-device-photos/hub-device-drive.mjs';
import {createDeviceHubRouter} from '../pilots/hub-device-photos/hub-device-http.mjs';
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
export function buildDeviceStageRuntime(env,{getConnection,getToken,request,checkCapacity,approvePhoto,clock=()=>new Date()}){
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
 const resolveTarget=async (f,a)=>{
  if(f!==family||a!==account)return null;
  const c=await getConnection(env,f,a);
  if(!c?.root_folder_id||!c.refresh_token_encrypted)return null;
  const folder=await folderFor(f);if(!folder)return null;
  return {drive_account_id:a,root_folder_id:c.root_folder_id,folder_id:folder,token:await getToken(env,f,null,a)};
 };
 const drive=createDeviceDriveAdapter({db,request:(f,u,o,s)=>request(env,f,u,o,s),resolveTarget,checkWriteAllowed,checkCapacity:async(f,t,n)=>f===family&&!await checkCapacity(env,f,t,n),approvePhoto,clock});
 return {drive,clock,canPost,checkWriteAllowed,folderFor,selectDriveAccount:async f=>f===family?account:undefined};
}
export async function handleDeviceStage(request,env,session,deps){
 if(!session)return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
 if(!deviceFamilyAllowed(env,request,session))return Response.json({error:'Device photo pilot unavailable'},{status:404,headers:{'Cache-Control':'no-store'}});
 const runtime=buildDeviceStageRuntime(env,deps);
 if(new URL(request.url).pathname==='/api/family/hub/device/capability'&&request.method==='GET'){
  // A missing staging table or AI binding keeps the new composer disabled.
  let enabled=false;
  try{
   await env.DB.prepare('SELECT id FROM hub_device_batches LIMIT 1').bind().first();
   await env.DB.prepare('SELECT post_id FROM hub_device_posts LIMIT 1').bind().first();
   enabled=!!env.AI&&!!await runtime.folderFor(session.family_id)&&await runtime.canPost(session)&&await runtime.checkWriteAllowed(session.family_id);
  }catch{}
  return Response.json({enabled},{headers:{'Cache-Control':'private, no-store'}});
 }
 if(new URL(request.url).pathname==='/api/family/hub/device/provision'&&request.method==='POST'){
  if(session.role!=='owner'||request.headers.get('Origin')!==new URL(request.url).origin||env.HUB_DEVICE_STAGING_FOLDER!=='AUTO')return Response.json({error:'Provisioning restricted'},{status:403,headers:{'Cache-Control':'no-store'}});
  try{await provisionStageFolder(env,session,runtime,deps);return Response.json({ready:true},{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({error:'Staged Drive folder not confirmed. Retry safely.'},{status:503,headers:{'Cache-Control':'no-store'}});}
 }
 if(request.method==="POST"&&!env.AI)return Response.json({error:"Photo moderation unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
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
