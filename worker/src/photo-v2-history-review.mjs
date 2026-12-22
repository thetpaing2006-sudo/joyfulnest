// 7D: explicit owner-only review, one immutable receipt per confirmation.
// No provider calls, cleanup, migration, or Photo V2 activation.
import {verifyPhotoV2Schema} from './photo-v2-schema-readiness.mjs';
import {receiptEligibility} from './photo-v2-history-eligibility.mjs';
const ORIGIN='https://joyfulnest.life',BASE='/api/family/recovery-history/';
const ACK='seal-reviewed-recovery-history-only';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const fail=code=>{throw Object.assign(Error(code),{code});};
const check=(v,c)=>{if(!v)fail(c);};
const mode=e=>e?.APP_ORIGIN===ORIGIN&&e.PHOTO_V2_HISTORY_REVIEW_ENABLED==='true'&&id(e.PHOTO_V2_RECONCILIATION_FAMILY_ID)&&
 e.PHOTO_V2_RECONCILIATION_ENABLED==='false'&&e.PHOTO_V2_FAMILY_ID===''&&
 ['EARLY_ACCESS','WRITES_ENABLED','UI_ENABLED','PROVISIONING_ENABLED'].every(k=>e['PHOTO_V2_'+k]==='false')&&
 e.FAMILY_RECOVERY_CLEANUP_ENABLED==='false'&&e.FAMILY_RECOVERY_PURGE_ENABLED==='false'&&e.FAMILY_RECOVERY_SWITCH_ENABLED==='false';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
const sha=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),n=>n.toString(16).padStart(2,'0')).join('');
const ownerSQL=`EXISTS(SELECT 1 FROM family_members o JOIN users u ON u.id=o.user_id AND u.status='active'
 JOIN sessions s ON s.family_id=o.family_id AND s.user_id=o.user_id
 WHERE o.family_id=? AND o.user_id=? AND o.role='owner' AND o.status='active' AND s.id=?
 AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (SELECT count(*) FROM family_members m WHERE m.user_id=o.user_id AND m.role<>'guest' AND m.status IN('active','suspended'))=1
 AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=o.family_id)
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=o.family_id))`;
const snapshot=`json_array(j.id,j.invitation_id,j.user_id,j.source_family_id,j.target_family_id,j.state,
 j.expected_count,j.verified_count,j.failed_count,j.updated_at,j.backup_completed_at,j.readback_completed_at,j.switched_at,
 j.d1_access_cleaned_at,j.r2_cleaned_at,j.live_cleaned_at,j.drive_isolated_at,j.metadata_purged_at,
 j.session_cleanup_required,j.session_cleaned_at,j.lease_token,j.lease_until,
 (SELECT count(*) FROM family_recovery_manifest_pages p WHERE p.job_id=j.id),
 (SELECT count(*) FROM family_memory_albums a WHERE a.family_id=j.source_family_id),
 (SELECT count(*) FROM family_media a WHERE a.family_id=j.source_family_id),
 (SELECT count(*) FROM photo_r2_pilot_objects a WHERE a.family_id=j.source_family_id),
 (SELECT count(*) FROM photo_v2_recovery_history_receipts r WHERE r.target_family_id=j.target_family_id),
 (SELECT count(*) FROM family_recovery_jobs k WHERE k.target_family_id=j.target_family_id))`;
const candidateSQL=`SELECT j.id,j.state,${snapshot} AS snapshot,
 (SELECT count(*) FROM family_memory_albums a WHERE a.family_id=j.source_family_id) AS albums,
 (SELECT count(*) FROM family_media a WHERE a.family_id=j.source_family_id) AS media,
 (SELECT count(*) FROM photo_r2_pilot_objects a WHERE a.family_id=j.source_family_id) AS cacheRows
 FROM family_recovery_jobs j WHERE j.target_family_id=?
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=j.id)
 ORDER BY CASE j.state WHEN 'verified' THEN 0 WHEN 'cancelled' THEN 1 ELSE 2 END,j.id LIMIT 51`;
export const historySealSQL=`WITH reviewed AS MATERIALIZED (
 SELECT j.id,j.target_family_id FROM family_recovery_jobs j
 WHERE j.id=? AND j.target_family_id=? AND ${snapshot}=?
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs k WHERE k.target_family_id=j.target_family_id AND k.state NOT IN('verified','cancelled'))
 AND ${ownerSQL}
) INSERT INTO photo_v2_recovery_history_receipts(job_id,target_family_id,disposition,reviewed_at,reviewed_by)
 SELECT id,target_family_id,?,?,? FROM reviewed RETURNING job_id`;
export function createRecoveryHistoryReview({env,session:s}={}){
 check(mode(env)&&typeof env.DB?.prepare==='function','disabled');
 const f=env.PHOTO_V2_RECONCILIATION_FAMILY_ID,db=env.DB;
 check(s?.family_id===f&&s.role==='owner'&&id(s.user_id)&&id(s.session_id),'denied');
 const args=[f,s.user_id,s.session_id],stmt=(q,...a)=>db.prepare(q).bind(...a);
 async function auth(){check((await stmt('SELECT 1 AS allowed WHERE '+ownerSQL,...args).first())?.allowed===1,'denied');}
 async function planInternal(){
  await auth();
  const rr=await stmt(candidateSQL,f).all();check(rr?.success!==false&&Array.isArray(rr?.results),'conflict');
  const list=rr.results;
  check(list.length<=50,'conflict');
  if(!list.length)return {public:{action:null,reason:'no-pending-history-review',remaining:0}};
  // Do not bless any batch containing unresolved active recovery. Verified
  // successors precede cancelled predecessors; DB trigger checks exact lineage.
  if(list.some(j=>!['verified','cancelled'].includes(j.state)))return {public:{action:null,reason:'unresolved-recovery',remaining:list.length}};
  const j=list[0],disposition=j.state==='verified'?'switched-access-closed':'cancelled-before-switch';
  check(id(j.id)&&typeof j.snapshot==='string','conflict');
  const eligible=await stmt(`WITH q(job_id,target_family_id,disposition,reviewed_by) AS (VALUES(?,?,?,?))
   SELECT 1 AS allowed FROM q WHERE ${receiptEligibility}`,j.id,f,disposition,s.user_id).first();
  const summary={state:j.state,disposition,sourceAlbums:j.albums,sourceMedia:j.media,cacheRows:j.cacheRows,remaining:list.length};
  if(eligible?.allowed!==1)return {public:{action:null,reason:'history-not-eligible',...summary}};
  const token=await sha(['jn-history-review-v1',...args,disposition,j.snapshot]);
  return {j,disposition,public:{action:'seal-history',...summary,token,acknowledgement:ACK}};
 }
 return {
  async plan(){return (await planInternal()).public;},
  async seal(input){
   check(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).length===2&&input.acknowledgement===ACK&&typeof input.token==='string'&&/^[a-f0-9]{64}$/.test(input.token),'confirmation');
   const p=await planInternal();
   check(p.public.action==='seal-history'&&p.public.token===input.token,'conflict');
   // Trigger independently checks ALL current eligibility, and the same
   // statement rechecks owner/session and exact reviewed job snapshot.
   const result=await stmt(historySealSQL,p.j.id,f,p.j.snapshot,...args,p.disposition,new Date().toISOString(),s.user_id).all();
   check(result?.success!==false&&result?.results?.length===1&&result.results[0].job_id===p.j.id,'conflict');
   return {sealed:true,disposition:p.disposition,remaining:p.public.remaining-1};
  }
 };
}
async function body(r){
 check(r.headers.get('Content-Type')?.split(';')[0]==='application/json'&&r.body,'confirmation');
 const reader=r.body.getReader(),chunks=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;check(total<=1024,'confirmation');chunks.push(value);}
 return JSON.parse(await new Blob(chunks).text());}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function handleRecoveryHistoryReview(request,env,getSession){
 const u=new URL(request.url);
 if(!mode(env)||u.origin!==ORIGIN||u.search||request.method!=='POST'||![BASE+'plan',BASE+'seal'].includes(u.pathname))return json({error:'Unavailable.'},404);
 if(request.headers.get('Origin')!==ORIGIN)return json({error:'Forbidden.'},403);
 try{
  const s=await getSession(request,env);if(!s)return json({error:'Unauthorized.'},401);
  const service=createRecoveryHistoryReview({env,session:s});
  if(!await verifyPhotoV2Schema(env.DB))return json({error:'Schema not ready.'},503);
  const input=await body(request);
  if(u.pathname===BASE+'plan'){check(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).length===0,'confirmation');return json(await service.plan());}
  return json(await service.seal(input));
 }catch(e){
  if(e?.code==='denied')return json({error:'Forbidden.'},403);
  if(e?.code==='confirmation'||e instanceof SyntaxError)return json({error:'Invalid confirmation.'},400);
  return json({error:'Receipt not confirmed. Read plan again; do not blindly retry.'},409);
 }
}
