import {isAppearanceAdmin} from './platform-appearance.js';
const key=id=>'feature:controlled_family_beta:'+id;
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function familyBetaEnabled(env,id){
 if(typeof id!=='string'||!id)return false;
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL").bind(key(id)).first();
 return row?.value_json==='true';
}
// Pre-release UAT switch: skip automated image moderation only when the
// Worker env flag is explicitly "true" and Global Admin has enabled Advanced
// Sharing for this family. Set UAT_SKIP_MODERATION_FOR_BETA_FAMILIES="false"
// before Public Release to restore full moderation for all families.
export async function uatModerationSkipped(env, familyId) {
 if (env?.UAT_SKIP_MODERATION_FOR_BETA_FAMILIES !== 'true') return false;
 try { return await familyBetaEnabled(env, familyId); } catch { return false; }
}
// Central policy for the family feed. Primary-family roles are never affected.
// A guest (including a connected family) needs the Global Admin switch; a
// failed lookup denies access. Shared albums do not use this policy.
export const ADVANCED_SHARING_OFF='Advanced Sharing is off for this family.';
export async function familyFeedAllowed(env,session){
 if(!session)return false;
 if(session.role!=='guest')return true;
 try{return await familyBetaEnabled(env,session.family_id)}catch{return false}
}
export const feedDenied=()=>reply({error:ADVANCED_SHARING_OFF,code:'advanced_sharing_off'},403);
async function setFamilyBeta(env,session,familyId,enabled){
 const now=new Date().toISOString(),value=enabled?'true':'false';
 // One transaction: the audit row exists only if the setting was stored.
 await env.DB.batch([
  env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,?,'platform',NULL,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at WHERE app_settings.scope='platform' AND app_settings.family_id IS NULL").bind(key(familyId),value,session.user_id,now),
  env.DB.prepare("INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at) SELECT ?,?,?,?,'family_feature',?,? WHERE EXISTS(SELECT 1 FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL AND value_json=?)").bind(crypto.randomUUID(),familyId,session.user_id,enabled?'advanced_sharing_on':'advanced_sharing_off',familyId,now,key(familyId),value)
 ]);
 return await familyBetaEnabled(env,familyId)===enabled;
}
export async function handleFamilyBetaAdmin(request,env,session){
 if(!session)return reply({error:'Unauthorized'},401);
 if(!await isAppearanceAdmin(env,session))return reply({error:'Global Admin only'},403);
 if(request.method==='GET'){
  const rows=await env.DB.prepare("SELECT f.id,f.name,CASE WHEN s.value_json='true' THEN 1 ELSE 0 END AS enabled FROM families f LEFT JOIN app_settings s ON s.key='feature:controlled_family_beta:'||f.id AND s.scope='platform' AND s.family_id IS NULL ORDER BY f.name COLLATE NOCASE,f.id").all();
  return reply({families:(rows.results||[]).map(f=>({...f,enabled:f.enabled===1})),enforcementReady:true});
 }
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Invalid origin'},403);
 let body;try{body=await request.json()}catch{return reply({error:'Invalid JSON'},400)}
 if(typeof body?.familyId!=='string'||!body.familyId||body.familyId.length>128||typeof body.enabled!=='boolean')return reply({error:'Invalid family or access setting'},400);
 const family=await env.DB.prepare('SELECT id FROM families WHERE id=?').bind(body.familyId).first();
 if(!family)return reply({error:'Family not found'},404);
 try{
  if(!await setFamilyBeta(env,session,body.familyId,body.enabled))return reply({error:'Setting could not be verified'},500);
 }catch{return reply({error:'Setting could not be saved'},500)}
 return reply({ok:true,familyId:body.familyId,enabled:body.enabled});
}
