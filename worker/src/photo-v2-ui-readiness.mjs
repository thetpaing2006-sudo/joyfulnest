// 08H.8.8.5: browser capability; no Drive, R2 or DO I/O.
// This is a conservative route/permission check, not provider UAT or release approval.
export const PHOTO_V2_UI_ORIGIN='https://joyfulnest.life';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export const photoV2UiConfigured=(env,request,session)=>env?.PHOTO_V2_HISTORY_REVIEW_ENABLED!=='true'&&env?.PHOTO_V2_UI_ENABLED==='true'&&env.PHOTO_V2_EARLY_ACCESS==='true'&&
 env.APP_ORIGIN===PHOTO_V2_UI_ORIGIN&&new URL(request.url).origin===PHOTO_V2_UI_ORIGIN&&id(env.PHOTO_V2_FAMILY_ID)&&session?.family_id===env.PHOTO_V2_FAMILY_ID;
export async function photoV2UiCapability(db,s,{albumId=null,writesConfigured=false}={}){
 const first=(sql,...args)=>db.prepare(sql).bind(...args).first();
 const f=s.family_id;
 let memoryPermission=true,livingPermission=true;
 if(['parent','child'].includes(s.role)){
  const raw=await first("SELECT value_json FROM app_settings WHERE key=? AND scope='platform'",'auth.permissions.'+f+'.'+s.user_id);
  if(raw){try{const d=JSON.parse(raw.value_json).denied??[];memoryPermission=Array.isArray(d)&&!d.includes('memoryUpload');livingPermission=Array.isArray(d)&&!d.includes('hubPost');}catch{memoryPermission=livingPermission=false;}}
 }
 async function registry(a,archive=null,living=false){
  if(a!==null&&!id(a))return false;
  const p=await first("SELECT folder_id,root_folder_id FROM photo_v2_private_folders WHERE family_id=? AND drive_account_id IS ? AND state='ready'",f,a);
  if(!p||!id(p.folder_id)||!id(p.root_folder_id)||p.root_folder_id===p.folder_id)return false;
  const c=await (a===null?first("SELECT root_folder_id FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''",f):
   first("SELECT root_folder_id FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''",f,a));
  if(c?.root_folder_id!==p.root_folder_id)return false;
  if(living){
   const l=await first("SELECT folder_id,root_folder_id FROM hub_device_folders WHERE family_id=? AND drive_account_id IS ? AND state='ready'",f,a);
   archive=l?.root_folder_id===p.root_folder_id?l.folder_id:null;
  }
  return id(archive)&&archive!==p.root_folder_id&&archive!==p.folder_id;
 }
 let livingUpload=false,memoryUpload=false;
 if(writesConfigured&&livingPermission&&memoryPermission){
  const r=await db.prepare('SELECT id FROM family_drive_accounts WHERE family_id=? AND is_active=1 LIMIT 2').bind(f).all();
  if(r?.success!==false&&Array.isArray(r.results)&&r.results.length<=1)livingUpload=await registry(r.results.length?r.results[0].id:null,null,true);
 }
 if(writesConfigured&&memoryPermission&&id(albumId)){
  const a=await first("SELECT drive_account_id,drive_folder_id FROM family_memory_albums WHERE family_id=? AND id=? AND deletion_state='active'",f,albumId);
  if(a)memoryUpload=await registry(a.drive_account_id,a.drive_folder_id);
 }
 return {earlyAccess:true,reads:true,livingUpload,memoryUpload,save:!!writesConfigured&&memoryPermission,productionReady:false};
}
