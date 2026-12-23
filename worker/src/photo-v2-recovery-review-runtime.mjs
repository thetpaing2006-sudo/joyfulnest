// STAB-004 R5A: read-only Worker integration. Never authorizes recovery or cleanup.
import {createPhotoV2RecoveryManifestRehearsal} from './photo-v2-recovery-manifest.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const reply=(status,body)=>Response.json({...body,recoveryAuthorized:false,cleanupAuthorized:false},{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const SQL=`SELECT j.id,j.source_family_id,j.target_family_id FROM family_recovery_jobs j
JOIN family_members m ON m.family_id=j.target_family_id AND m.user_id=? AND m.role='owner' AND m.status='active'
JOIN users u ON u.id=m.user_id AND u.status='active'
JOIN sessions s ON s.id=? AND s.user_id=m.user_id AND s.family_id=m.family_id
WHERE j.id=? AND j.target_family_id=? AND j.source_family_id<>j.target_family_id
AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
AND NOT EXISTS(SELECT 1 FROM family_members x WHERE x.family_id=j.source_family_id AND x.status<>'removed')`;
export async function handlePhotoV2RecoveryReview(request,env,getSession,build=createPhotoV2RecoveryManifestRehearsal){
 try{
  const url=new URL(request.url);
  if(env.PHOTO_V2_RECOVERY_REVIEW_ENABLED!=='true'||!id(env.PHOTO_V2_RECOVERY_REVIEW_FAMILY_ID)||env.APP_ORIGIN!=='https://joyfulnest.life'||url.origin!==env.APP_ORIGIN)return reply(404,{status:'disabled'});
  const match=/^\/api\/family\/photo-v2-recovery-review\/([A-Za-z0-9_-]{1,128})$/.exec(url.pathname);
  if(request.method!=='GET'||!match||url.search)return reply(400,{status:'invalid-request'});
  const s=await getSession(request,env);
  if(s?.role!=='owner'||s.family_id!==env.PHOTO_V2_RECOVERY_REVIEW_FAMILY_ID||!id(s.user_id)||!id(s.session_id))return reply(403,{status:'denied'});
  const read=()=>env.DB.prepare(SQL).bind(s.user_id,s.session_id,match[1],s.family_id).first();
  const j=await read();
  if(j?.id!==match[1]||j.target_family_id!==s.family_id||!id(j.source_family_id)||j.source_family_id===s.family_id)return reply(403,{status:'denied'});
  const index=await build({enabled:true,db:env.DB,sourceFamilyId:j.source_family_id,targetFamilyId:s.family_id,includeMetadata:true,maxPages:100}).buildIndex();
  const fresh=await read();
  if(fresh?.id!==j.id||fresh.source_family_id!==j.source_family_id||fresh.target_family_id!==j.target_family_id)return reply(409,{status:'changed'});
  if(index?.version!==3||index.source?.familyId!==j.source_family_id||index.target?.familyId!==s.family_id||!/^[a-f0-9]{64}$/.test(index.digest))return reply(409,{status:'unverified'});
  return reply(200,{status:'inventory-reviewed',digest:index.digest});
 }catch{return reply(503,{status:'review-unavailable'});}
}
