// 08H886-R2B: owner-controlled, source-only legacy access/cache closure.
// No Drive or metadata purge. No schema changes. Strictly default-off.
import {verifyPhotoV2CleanupBaseline} from './photo-v2-schema-readiness.mjs';
import {photoKey} from './photo-r2-pilot.js';
const ORIGIN='https://joyfulnest.life';
const BASE='/api/family/recovery-reconciliation/';
const ACK='close-source-access-and-delete-disposable-cache-only';
const LIMIT=4, LEASE=2*3600000;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const ok=(x,code)=>{if(!x)throw Object.assign(Error(code),{code});};
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
const ownerSQL=`EXISTS(SELECT 1 FROM family_members o
 JOIN users u ON u.id=o.user_id AND u.status='active'
 JOIN sessions s ON s.family_id=o.family_id AND s.user_id=o.user_id
 WHERE o.family_id=? AND o.user_id=? AND o.role='owner' AND o.status='active'
 AND s.id=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (SELECT count(*) FROM family_members p WHERE p.user_id=o.user_id AND p.role<>'guest' AND p.status IN('active','suspended'))=1
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=o.family_id)
 AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs z WHERE z.source_family_id=o.family_id))`;
const safeJob=`j.state='verified' AND j.source_family_id<>j.target_family_id
 AND j.backup_completed_at IS NOT NULL AND j.readback_completed_at IS NOT NULL AND j.switched_at IS NOT NULL
 AND j.live_cleaned_at IS NOT NULL AND j.drive_isolated_at IS NOT NULL
 AND j.verified_count=j.expected_count AND j.failed_count=0
 AND j.lease_token IS NULL AND j.lease_until IS NULL
 AND (j.session_cleanup_required=0 OR j.session_cleaned_at IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages p WHERE p.job_id=j.id AND p.readback_at IS NULL)
 AND EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id AND i.family_id=j.target_family_id AND i.accepted_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id AND u.status='active'
  WHERE m.family_id=j.target_family_id AND m.user_id=j.user_id AND m.status='active' AND m.role<>'guest')
 AND NOT EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=j.source_family_id AND m.status<>'removed')
 AND NOT EXISTS(SELECT 1 FROM memory_upload_sessions u WHERE u.family_id=j.source_family_id AND u.status='pending')
 AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs d WHERE d.family_id=j.source_family_id)
 AND NOT EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=j.source_family_id AND c.refresh_token_encrypted<>'')
 AND NOT EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=j.source_family_id AND (c.refresh_token_encrypted<>'' OR c.is_active<>0))
 AND NOT EXISTS(SELECT 1 FROM google_oauth_states o WHERE o.family_id=j.source_family_id)
 AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs k WHERE k.id<>j.id AND (k.source_family_id=j.source_family_id OR k.target_family_id=j.source_family_id)
  AND NOT (
   k.state='cancelled' AND k.source_family_id=j.source_family_id AND k.target_family_id=j.target_family_id AND k.user_id=j.user_id
   AND k.invitation_id='cancelled:'||j.id||':'||k.id||':'||j.invitation_id
   AND k.switched_at IS NULL AND k.lease_token IS NULL AND k.lease_until IS NULL
   AND k.d1_access_cleaned_at IS NULL AND k.r2_cleaned_at IS NULL AND k.live_cleaned_at IS NULL
   AND k.drive_isolated_at IS NULL AND k.metadata_purged_at IS NULL AND k.session_cleanup_required=0
   AND k.backup_completed_at IS NOT NULL AND k.readback_completed_at IS NOT NULL AND k.verified_count=k.expected_count AND k.failed_count=0
   AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages p WHERE p.job_id=k.id AND p.readback_at IS NULL)
  ))
 AND NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id IN(j.source_family_id,j.target_family_id))
 AND NOT EXISTS(SELECT 1 FROM photo_v2_private_folders p WHERE p.family_id IN(j.source_family_id,j.target_family_id))
 AND NOT EXISTS(SELECT 1 FROM hub_device_folders p WHERE p.family_id IN(j.source_family_id,j.target_family_id))`;
const accessClosed=`j.d1_access_cleaned_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=j.source_family_id)
 AND EXISTS(SELECT 1 FROM app_settings a WHERE a.key='auth.family.hidden.'||j.source_family_id AND a.scope='platform' AND a.value_json='true')
 AND NOT EXISTS(SELECT 1 FROM sessions s WHERE s.family_id=j.source_family_id)
 AND NOT EXISTS(SELECT 1 FROM invitations i WHERE i.family_id=j.source_family_id AND i.accepted_at IS NULL AND i.revoked_at IS NULL)`;
const jobSQL=`j.id=? AND j.target_family_id=? AND (${safeJob}) AND ${ownerSQL}`;
// D1 enforces SQLITE_LIMIT_EXPR_DEPTH=100. Isolate the exact same authorization,
// job and source-access proof into a materialized CTE inside each atomic mutation.
// Never move eligibility to a separate write-time round trip or relax predicates.
const cacheJobCTE=`WITH eligible_job AS MATERIALIZED (
 SELECT j.id FROM family_recovery_jobs j WHERE ${jobSQL} AND j.source_family_id=? AND ${accessClosed} AND j.r2_cleaned_at IS NULL
)`;
// D1 JSON property order is not a semantic part of the plan.
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const publicCodes=new Set(['cleanup-denied','cleanup-conflict','cleanup-read-failed','cleanup-plan-changed','cleanup-confirmation-required','cleanup-request-invalid','cleanup-review-required']);
const storageClass=e=>{
 const m=String(e?.message||'');
 if(/constraint|SQLITE_CONSTRAINT/i.test(m))return 'constraint';
 if(/not authorized|SQLITE_AUTH|permission denied/i.test(m))return 'authorization';
 if(/no such (?:column|table)|syntax error|SQLITE_ERROR.*near/i.test(m))return 'sql-shape';
 if(/expression tree is too large|maximum depth|too many|limit exceeded|query limit|SQLITE_TOOBIG|SQLITE_LIMIT/i.test(m))return 'limit';
 if(/timeout|timed out|SQLITE_BUSY|SQLITE_LOCKED/i.test(m))return 'timeout-or-lock';
 return 'unclassified';
};
const phaseError=(e,stage)=>Object.assign(Error(e?.code&&publicCodes.has(e.code)?e.code:'cleanup-storage-error'),{code:publicCodes.has(e?.code)?e.code:'cleanup-storage-error',stage,...(publicCodes.has(e?.code)?{}:{storageClass:storageClass(e)})});
const fingerprint=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value))))),x=>x.toString(16).padStart(2,'0')).join('');
function mode(env){
 return env?.PHOTO_V2_HISTORY_REVIEW_ENABLED!=='true'&&env?.PHOTO_V2_RECONCILIATION_ENABLED==='true'&&id(env.PHOTO_V2_RECONCILIATION_FAMILY_ID)&&
 env.APP_ORIGIN===ORIGIN&&['EARLY_ACCESS','WRITES_ENABLED','PROVISIONING_ENABLED','UI_ENABLED'].every(k=>env['PHOTO_V2_'+k]==='false')&&
 env.PHOTO_V2_FAMILY_ID===''&&env.FAMILY_RECOVERY_CLEANUP_ENABLED!=='true'&&env.FAMILY_RECOVERY_PURGE_ENABLED!=='true';
}
export function createRecoveryReconciliationCleanup({env,session,clock=Date.now}={}){
 ok(mode(env)&&env.DB&&typeof env.PHOTOS?.delete==='function'&&typeof env.PHOTOS?.head==='function','cleanup-disabled');
 const family=env.PHOTO_V2_RECONCILIATION_FAMILY_ID, s=session;
 ok(s?.family_id===family&&s.role==='owner'&&id(s.user_id)&&id(s.session_id),'cleanup-denied');
 const db=env.DB,stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const ownerArgs=[family,s.user_id,s.session_id];
 const jobArgs=j=>[j.id,family,...ownerArgs];
 const auth=async()=>ok((await stmt('SELECT 1 AS allowed WHERE '+ownerSQL,...ownerArgs).first())?.allowed===1,'cleanup-denied');
 const fresh=async(j,closed=false)=>{
  await auth();
  ok((await stmt(`SELECT 1 AS allowed FROM family_recovery_jobs j WHERE ${jobSQL} AND ${closed?accessClosed:'j.d1_access_cleaned_at IS NULL'} AND j.r2_cleaned_at IS NULL`,...jobArgs(j)).first())?.allowed===1,'cleanup-conflict');
 };
 const rows=async(sql,...args)=>{
  const r=await stmt(sql,...args).all();ok(r?.success!==false&&Array.isArray(r?.results),'cleanup-read-failed');return r.results;
 };
 const rowOK=(r,j)=>r.family_id===j.source_family_id&&id(r.media_id)&&id(r.drive_file_id)&&
  ['thumbnail','viewer'].includes(r.kind)&&r.object_key===photoKey(r.family_id,r.media_id,r.kind,r.drive_file_id)&&
  ['ready','pending','deleting'].includes(r.state)&&Number.isSafeInteger(r.expires_at)&&Number.isSafeInteger(r.bytes)&&r.bytes>0;
 async function getPlan(){
  await auth();
  // All incoming jobs examined, never select a different family's work.
  const list=await rows(`SELECT j.id,j.source_family_id,j.target_family_id,j.state,j.switched_at,j.d1_access_cleaned_at,j.r2_cleaned_at,j.updated_at,
    (${safeJob}) AS eligible,(${accessClosed}) AS access_closed,
    (SELECT count(*) FROM photo_r2_pilot_objects p WHERE p.family_id=j.source_family_id) AS cache_rows,
    (SELECT count(*) FROM family_memory_albums a WHERE a.family_id=j.source_family_id) AS source_albums,
    (SELECT count(*) FROM family_media a WHERE a.family_id=j.source_family_id) AS source_media,
    CASE WHEN j.state='cancelled' AND j.switched_at IS NULL AND EXISTS(
      SELECT 1 FROM family_recovery_jobs k JOIN invitations i ON i.id=k.invitation_id AND i.family_id=k.target_family_id AND i.accepted_at IS NOT NULL
      WHERE k.state='verified' AND k.switched_at IS NOT NULL AND k.source_family_id=j.source_family_id AND k.target_family_id=j.target_family_id AND k.user_id=j.user_id
      AND j.invitation_id='cancelled:'||k.id||':'||j.id||':'||k.invitation_id
    ) THEN 'superseded'
         WHEN EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id AND i.family_id=j.target_family_id AND i.accepted_at IS NOT NULL) THEN 'accepted'
         WHEN EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id AND i.family_id=j.target_family_id AND (i.revoked_at IS NOT NULL OR i.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now'))) THEN 'closed'
         WHEN EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id AND i.family_id=j.target_family_id) THEN 'open'
         ELSE 'missing' END AS invite_state
    FROM family_recovery_jobs j WHERE j.target_family_id=? ORDER BY state,id LIMIT 51`,family);
  ok(list.length>0&&list.length<=50,'cleanup-review-required');
  const summary=list.map(j=>({state:j.state,eligible:j.eligible===1,d1Done:!!j.d1_access_cleaned_at,r2Done:!!j.r2_cleaned_at,cacheRows:j.cache_rows,sourceAlbums:j.source_albums,sourceMedia:j.source_media,invitation:j.invite_state}));
  const j=list.find(x=>x.state==='verified'&&!x.r2_cleaned_at);
  if(!j)return {summary,action:null,reason:'no-pending-verified-cleanup'};
  if(j.eligible!==1)return {summary,action:null,reason:'verified-job-not-eligible'};
  ok(id(j.id)&&id(j.source_family_id),'cleanup-conflict');
  let action, cache=[];
  if(!j.d1_access_cleaned_at){action='close-source-access';}
  else{
   if(j.access_closed!==1)return {summary,action:null,reason:'source-access-proof-incomplete'};
   cache=await rows('SELECT object_key,family_id,media_id,kind,drive_file_id,state,expires_at,bytes FROM photo_r2_pilot_objects WHERE family_id=? ORDER BY object_key LIMIT ?',j.source_family_id,LIMIT);
   if(!cache.every(r=>rowOK(r,j)))return {summary,action:null,reason:'cache-identity-unverified'};
   if(cache.some(r=>r.state!=='ready'&&r.expires_at>clock()))return {summary,action:null,reason:'cache-writer-or-delete-lease-active'};
   action=cache.length?'delete-source-cache':'finish-source-cache';
  }
  const token=await fingerprint(['08H886-R2B',family,s.user_id,s.session_id,list,action,cache]);
  return {summary,action,cacheCount:cache.length,acknowledgement:ACK,token,j,cache};
 }
 async function plan(){
  const {j,cache,...response}=await getPlan();return response;
 }
 async function markComplete(j){
  await fresh(j,true);
  const changed=await rows(`UPDATE family_recovery_jobs AS j SET r2_cleaned_at=?
   WHERE ${jobSQL} AND ${accessClosed} AND j.r2_cleaned_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_objects p WHERE p.family_id=j.source_family_id) RETURNING id`,new Date(clock()).toISOString(),...jobArgs(j));
  if(changed.length!==1||changed[0].id!==j.id)return false;
  await auth();
  return (await stmt(`SELECT 1 AS allowed FROM family_recovery_jobs j WHERE ${jobSQL} AND ${accessClosed}
   AND j.r2_cleaned_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_objects p WHERE p.family_id=j.source_family_id)`,...jobArgs(j)).first())?.allowed===1;
 }
 async function execute(input){
  let stage='confirmation';
  try{
   ok(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).length===2&&input.acknowledgement===ACK&&/^[a-f0-9]{64}$/.test(input.token),'cleanup-confirmation-required');
   stage='plan-compare';
   const p=await getPlan();
   ok(p.action&&p.token===input.token,'cleanup-plan-changed');
   const {j,action,cache}=p;
   if(action==='close-source-access'){
    stage='access-guard';
    await fresh(j,false);
    const now=new Date(clock()).toISOString();
    // D1 meta.changes includes trigger writes. Return the direct row and verify closure.
    stage='access-close';
    const changed=await rows(`UPDATE family_recovery_jobs AS j SET d1_access_cleaned_at=?,updated_at=?
     WHERE ${jobSQL} AND j.d1_access_cleaned_at IS NULL AND j.r2_cleaned_at IS NULL RETURNING id`,now,now,...jobArgs(j));
    ok(changed.length===1&&changed[0].id===j.id,'cleanup-conflict');
    stage='access-readback';
    await fresh(j,true);
    return {action,completed:true};
   }
   stage='cache-completion';
   if(action==='finish-source-cache')return {action,completed:await markComplete(j)};
   let deleted=0;
   for(const r of cache){
    stage='cache-guard';
    await fresh(j,true);
    ok(rowOK(r,j),'cleanup-conflict');
    const lease=clock()+LEASE;
    // Conditional write returns the exact claimed row, independent of D1 total_changes.
    stage='cache-claim';
    const claim=await rows(`${cacheJobCTE}
     UPDATE photo_r2_pilot_objects SET state='deleting',expires_at=?
     WHERE object_key=? AND family_id=? AND media_id=? AND kind=? AND drive_file_id=? AND state=? AND expires_at=? AND bytes=?
     AND (state='ready' OR (state IN('pending','deleting') AND expires_at<=?))
     AND EXISTS(SELECT 1 FROM eligible_job)
     RETURNING object_key,family_id,media_id,kind,drive_file_id,state,expires_at,bytes`,
     ...jobArgs(j),r.family_id,lease,r.object_key,r.family_id,r.media_id,r.kind,r.drive_file_id,r.state,r.expires_at,r.bytes,clock());
    if(claim.length!==1||!rowOK(claim[0],j)||claim[0].object_key!==r.object_key||claim[0].state!=='deleting'||claim[0].expires_at!==lease||claim[0].bytes!==r.bytes)return {action,deleted,completed:false,reason:'cache-claim-changed'};
    stage='cache-claim-readback';
    await fresh(j,true);
    const proof=await stmt("SELECT 1 AS allowed FROM photo_r2_pilot_objects WHERE object_key=? AND family_id=? AND media_id=? AND kind=? AND drive_file_id=? AND state='deleting' AND expires_at=? AND bytes=?",r.object_key,r.family_id,r.media_id,r.kind,r.drive_file_id,lease,r.bytes).first();
    ok(proof?.allowed===1,'cleanup-conflict');
    stage='cache-delete';
    try{
     await env.PHOTOS.delete(r.object_key);
     if(await env.PHOTOS.head(r.object_key)!==null)return {action,deleted,completed:false,reason:'cache-delete-unverified'};
    }catch{return {action,deleted,completed:false,reason:'cache-delete-unverified'};}
    stage='cache-registry-remove';
    const removed=await rows(`${cacheJobCTE}
     DELETE FROM photo_r2_pilot_objects WHERE object_key=? AND family_id=? AND state='deleting' AND expires_at=?
     AND EXISTS(SELECT 1 FROM eligible_job) RETURNING object_key`,...jobArgs(j),r.family_id,r.object_key,r.family_id,lease);
    if(removed.length!==1||removed[0].object_key!==r.object_key)return {action,deleted,completed:false,reason:'cache-row-reconciliation-required'};
    stage='cache-registry-readback';
    ok(!(await stmt('SELECT 1 AS present FROM photo_r2_pilot_objects WHERE object_key=?',r.object_key).first()),'cleanup-conflict');
    deleted++;
   }
   stage='cache-completion';
   return {action,deleted,completed:await markComplete(j)};
  }catch(e){throw phaseError(e,stage);}
 }
 return {plan,execute};
}
async function body(request){
 ok(request.headers.get('Content-Type')?.split(';')[0]==='application/json'&&request.body,'cleanup-request-invalid');
 const reader=request.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;ok(size<=1024,'cleanup-request-invalid');parts.push(value);}
  return JSON.parse(await new Blob(parts).text());
 }finally{await reader.cancel().catch(()=>{});}
}
export async function handleRecoveryReconciliation(request,env,getSession){
 const url=new URL(request.url);
 if(!mode(env)||url.origin!==ORIGIN||url.search||request.method!=='POST'||![BASE+'plan',BASE+'step'].includes(url.pathname))return reply({error:'Unavailable.'},404);
 if(request.headers.get('Origin')!==ORIGIN)return reply({error:'Forbidden.'},403);
 try{
  const session=await getSession(request,env);
  if(!session)return reply({error:'Unauthorized.'},401);
  if(!await verifyPhotoV2CleanupBaseline(env.DB))return reply({error:'Schema not ready.'},503);
  const service=createRecoveryReconciliationCleanup({env,session});
  const input=await body(request);
  if(url.pathname===BASE+'plan'){ok(input&&typeof input==='object'&&Object.keys(input).length===0&&!Array.isArray(input),'cleanup-request-invalid');return reply(await service.plan());}
  return reply(await service.execute(input));
 }catch(e){
  if(e.code==='cleanup-denied')return reply({error:'Forbidden.'},403);
  if(['cleanup-confirmation-required','cleanup-request-invalid'].includes(e.code)||e instanceof SyntaxError)return reply({error:'Invalid confirmation.'},400);
  const diagnostic=e.stage?{stage:e.stage,reason:publicCodes.has(e.code)?e.code:'cleanup-storage-error',...(e.storageClass?{storageClass:e.storageClass}:{})}:undefined;
  return reply({error:'Cleanup not confirmed. Refresh the plan; no unsafe retry.',...(diagnostic?{diagnostic}:{})},409);
 }
}
