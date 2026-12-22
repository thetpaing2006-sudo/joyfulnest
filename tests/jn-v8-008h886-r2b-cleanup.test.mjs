import test from 'node:test';
import assert from 'node:assert/strict';
import {migratedFixture} from './photo-v2-0022-double.mjs';
import {createRecoveryReconciliationCleanup,handleRecoveryReconciliation} from '../worker/src/photo-v2-recovery-cleanup.mjs';
import {photoKey} from '../worker/src/photo-r2-pilot.js';
const now='2026-12-21T00:00:00.000Z';
const origin='https://joyfulnest.life', base=origin+'/api/family/recovery-reconciliation/';
function setup(t){
 const {db,wrap}=migratedFixture(t,{history:false});
 const run=(sql,...params)=>db.prepare(sql).run(...params);
 for(const f of ['target','source','cancel_source','other_target','other_source'])run('INSERT INTO families(id,name,created_at) VALUES(?,?,?)',f,f,now);
 for(const u of ['owner','member','canceluser','otherowner','othermember'])run('INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?)',u,u+'@example.test',u,'synthetic','synthetic',now);
 for(const [f,u,r,s] of [['target','owner','owner','active'],['target','member','parent','active'],['source','member','owner','removed'],['cancel_source','canceluser','owner','active'],['other_target','otherowner','owner','active'],['other_target','othermember','parent','active'],['other_source','othermember','owner','removed']])run('INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES(?,?,?,?,?,?)',f+u,f,u,r,s,now);
 for(const [f,u,r] of [['target','owner','owner'],['target','member','parent'],['other_target','otherowner','owner']])run('INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)',u+'session',u,f,u+'token','2099-01-01T00:00:00.000Z',now);
 for(const [f,u] of [['source','member'],['other_source','othermember']]){
  run('INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at) VALUES(?,?,?,?,?,?)',f+'album',f,'Album',f+'folder',now,now);
  run("INSERT INTO family_media(id,family_id,uploaded_by,drive_file_id,album_id,file_name,mime_type,media_type,moderation_status,created_at,updated_at) VALUES(?,?,?,?,?,?,'image/jpeg','image','approved',?,?)",f+'media',f,u,f+'drive',f+'album','image.jpg',now,now);
 }
 for(const [j,source,target,u,inviter,state] of [['job','source','target','member','owner','verified'],['cancel','cancel_source','target','canceluser','owner','cancelled'],['other','other_source','other_target','othermember','otherowner','verified']]){
  const switched=state==='verified'?now:null;
  run('INSERT INTO invitations(id,family_id,email,role,token_hash,invited_by,expires_at,accepted_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)',j,target,u+'@example.test','parent',j+'hash',inviter,'2099-01-01T00:00:00.000Z',switched,now);
  run(`INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,state,expected_count,verified_count,available_at,created_at,updated_at,backup_completed_at,readback_completed_at,switched_at,live_cleaned_at,drive_isolated_at,session_cleanup_required,session_cleaned_at)
   VALUES(?,?,?,?,?,?,1,1,?,?,?,?,?,?,?,?,?,?)`,j,j,u,source,target,state,now,now,now,now,now,switched,switched,switched,switched?1:0,switched);
 }
 const objects=new Set(),deleted=[];
 for(const f of ['source','other_source'])for(const kind of ['thumbnail','viewer']){
  const key=photoKey(f,f+'media',kind,f+'drive');objects.add(key);
  run("INSERT INTO photo_r2_pilot_objects(object_key,family_id,media_id,kind,bytes,drive_file_id,state,expires_at) VALUES(?,?,?,?,10,?,'ready',9999999999999)",key,f,f+'media',kind,f+'drive');
 }
 const PHOTOS={async delete(key){deleted.push(key);objects.delete(key);},async head(key){return objects.has(key)?{key}:null;}};
 const env={DB:wrap,PHOTOS,APP_ORIGIN:origin,PHOTO_V2_RECONCILIATION_ENABLED:'true',PHOTO_V2_RECONCILIATION_FAMILY_ID:'target',PHOTO_V2_EARLY_ACCESS:'false',PHOTO_V2_WRITES_ENABLED:'false',PHOTO_V2_PROVISIONING_ENABLED:'false',PHOTO_V2_UI_ENABLED:'false',PHOTO_V2_FAMILY_ID:''};
 const session={user_id:'owner',family_id:'target',session_id:'ownersession',role:'owner'};
 const service=()=>createRecoveryReconciliationCleanup({env,session});
 const planAndExecute=async()=>{const s=service(),p=await s.plan();return s.execute({token:p.token,acknowledgement:p.acknowledgement});};
 const job=()=>db.prepare("SELECT * FROM family_recovery_jobs WHERE id='job'").get();
 return {db,wrap,env,session,service,planAndExecute,job,objects,deleted,run};
}
test('R2B default OFF, mutually exclusive modes, wrong family/role',t=>{
 const {env,session}=setup(t);
 for(const change of [{PHOTO_V2_RECONCILIATION_ENABLED:'false'},{PHOTO_V2_WRITES_ENABLED:'true'},{PHOTO_V2_UI_ENABLED:'true'},{PHOTO_V2_PROVISIONING_ENABLED:'true'},{PHOTO_V2_EARLY_ACCESS:'true'},{PHOTO_V2_FAMILY_ID:'target'},{FAMILY_RECOVERY_CLEANUP_ENABLED:'true'},{FAMILY_RECOVERY_PURGE_ENABLED:'true'}])assert.throws(()=>createRecoveryReconciliationCleanup({env:{...env,...change},session}),/cleanup-disabled/);
 for(const change of [{role:'parent'},{family_id:'other_target'}])assert.throws(()=>createRecoveryReconciliationCleanup({env,session:{...session,...change}}),/cleanup-denied/);
});
test('R2B plan is scoped and does not mutate; canceled invite status only',async t=>{
 const {service,job,deleted}=setup(t);
 const p=await service().plan();assert.equal(p.action,'close-source-access');assert.equal(p.summary.length,2);assert.equal(p.summary.find(x=>x.state==='cancelled').invitation,'open');
 assert.equal(job().d1_access_cleaned_at,null);assert.equal(deleted.length,0);assert.equal(p.j,undefined);assert.equal(p.cache,undefined);assert.equal(JSON.stringify(p).includes('source-flow'),false);
});
test('R2B exact reviewed D1 access closure then cache deletion and readback, metadata and other family preserved',async t=>{
 const {planAndExecute,job,db,deleted,objects}=setup(t);
 assert.deepEqual(await planAndExecute(),{action:'close-source-access',completed:true});
 assert.ok(job().d1_access_cleaned_at);assert.equal(deleted.length,0);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_archives WHERE family_id='source'").get().n,1);
 const r=await planAndExecute();assert.deepEqual(r,{action:'delete-source-cache',deleted:2,completed:true});
 assert.ok(job().r2_cleaned_at);assert.equal(job().metadata_purged_at,null);
 assert.equal(db.prepare("SELECT count(*) n FROM family_media WHERE family_id='source'").get().n,1);
 assert.equal(db.prepare("SELECT count(*) n FROM family_memory_albums WHERE family_id='source'").get().n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM family_recovery_jobs').get().n,3);
 assert.equal(db.prepare("SELECT d1_access_cleaned_at FROM family_recovery_jobs WHERE id='other'").get().d1_access_cleaned_at,null);
 assert.equal(db.prepare("SELECT revoked_at FROM invitations WHERE id='cancel'").get().revoked_at,null);
 assert.equal(objects.size,2);assert.ok(deleted.every(k=>k.startsWith('families/source/')));
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
});
test('R2B exact plan confirmation required and stale token denied',async t=>{
 const {service,planAndExecute,job}=setup(t);
 const p=await service().plan();await assert.rejects(()=>service().execute({token:p.token,acknowledgement:'yes'}),/cleanup-confirmation-required/);
 await planAndExecute();await assert.rejects(()=>service().execute(p),/cleanup-confirmation-required/);
 await assert.rejects(()=>service().execute({token:p.token,acknowledgement:p.acknowledgement}),/cleanup-plan-changed/);
 assert.ok(job().d1_access_cleaned_at);
});
test('R2B lost owner session stops writes',async t=>{
 const {service,db,job}=setup(t);const p=await service().plan();db.exec("DELETE FROM sessions WHERE id='ownersession'");
 await assert.rejects(()=>service().execute({token:p.token,acknowledgement:p.acknowledgement}),/cleanup-denied/);
 assert.equal(job().d1_access_cleaned_at,null);
});
test('R2B corrupt cache key stops without R2 operation',async t=>{
 const {planAndExecute,service,db,deleted}=setup(t);await planAndExecute();
 db.exec("UPDATE photo_r2_pilot_objects SET object_key='wrong-key' WHERE family_id='source' AND kind='viewer'");
 const p=await service().plan();assert.equal(p.action,null);assert.equal(p.reason,'cache-identity-unverified');assert.equal(deleted.length,0);
});
test('R2B pending writer and ambiguous deletion keep claim and never certify completion',async t=>{
 const {planAndExecute,service,db,job,env,deleted}=setup(t);await planAndExecute();
 db.exec("UPDATE photo_r2_pilot_objects SET state='pending' WHERE family_id='source' AND kind='viewer'");
 const p=await service().plan();assert.equal(p.reason,'cache-writer-or-delete-lease-active');
 db.exec("UPDATE photo_r2_pilot_objects SET state='ready' WHERE family_id='source' AND kind='viewer'");
 env.PHOTOS.head=async()=>({key:'still present'});
 const r=await planAndExecute();assert.equal(r.completed,false);assert.equal(r.reason,'cache-delete-unverified');
 assert.equal(job().r2_cleaned_at,null);assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_objects WHERE family_id='source' AND state='deleting'").get().n,1);assert.equal(deleted.length,1);
});
test('R2B real route gates default OFF, origin, exact owner and verified schema',async t=>{
 const {env,session}=setup(t);
 const mk=(path='plan',headerOrigin=origin,body={})=>new Request(base+path,{method:'POST',headers:{Origin:headerOrigin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await handleRecoveryReconciliation(mk(),{...env,PHOTO_V2_RECONCILIATION_ENABLED:'false'},async()=>session)).status,404);
 assert.equal((await handleRecoveryReconciliation(mk('plan','https://other.test'),env,async()=>session)).status,403);
 assert.equal((await handleRecoveryReconciliation(mk(),env,async()=>null)).status,401);
 assert.equal((await handleRecoveryReconciliation(mk(),env,async()=>({...session,role:'parent'}))).status,403);
 const ok=await handleRecoveryReconciliation(mk(),env,async()=>session);assert.equal(ok.status,200);assert.equal((await ok.json()).action,'close-source-access');
 assert.equal((await handleRecoveryReconciliation(mk('step',origin,{}),env,async()=>session)).status,400);
});
test('R2B additional recovery touching source prevents closure and leaves metadata intact',async t=>{
 const {service,db,job,run}=setup(t);
 run("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,state,expected_count,available_at,created_at,updated_at) VALUES('extra','extra','member','other_extra','source','pending',0,?,?,?)",now,now,now);
 const p=await service().plan();assert.equal(p.action,null);assert.equal(p.reason,'verified-job-not-eligible');
 assert.equal(job().d1_access_cleaned_at,null);assert.equal(db.prepare("SELECT count(*) n FROM family_media WHERE family_id='source'").get().n,1);
});
test('R2B preexisting target V2 registry prevents cleanup',async t=>{
 // Simulate preexisting registry in an unrelated family without recovery first;
 // exact 0022 prohibits creating it for target with incoming jobs.
 const {db,service,job,run}=setup(t);
 db.exec("DROP TRIGGER hub_device_folders_insert_guard"); // synthetic inconsistent fixture only
 run("INSERT INTO hub_device_folders VALUES('target',NULL,'root','folder','allocated')");
 const p=await service().plan();
 assert.equal(p.action,null);assert.equal(p.reason,'verified-job-not-eligible');assert.equal(job().d1_access_cleaned_at,null);
});

function archivePredecessor(db){
 db.exec("UPDATE family_recovery_jobs SET source_family_id='source',user_id='member',invitation_id='cancelled:job:cancel:job' WHERE id='cancel'");
}
test('R2B-R1 exact archived cancelled predecessor permits source closure only, preserves both jobs',async t=>{
 const {db,service,planAndExecute,job,deleted}=setup(t);
 archivePredecessor(db);
 const p=await service().plan();assert.equal(p.action,'close-source-access');assert.equal(p.summary.find(x=>x.state==='cancelled').invitation,'superseded');
 await planAndExecute();await planAndExecute();
 assert.ok(job().d1_access_cleaned_at);assert.ok(job().r2_cleaned_at);
 const old=db.prepare("SELECT state,invitation_id,switched_at,d1_access_cleaned_at FROM family_recovery_jobs WHERE id='cancel'").get();
 assert.equal(old.state,'cancelled');assert.equal(old.invitation_id,'cancelled:job:cancel:job');assert.equal(old.switched_at,null);assert.equal(old.d1_access_cleaned_at,null);
 assert.equal(deleted.length,2);assert.equal(db.prepare("SELECT count(*) n FROM family_media WHERE family_id='source'").get().n,1);
 // 0022 still blocks target canonical registry allocations.
 db.exec("INSERT INTO family_drive_connections(family_id,refresh_token_encrypted,root_folder_id,connected_at,updated_at) VALUES('target','synthetic','root','a','a')");
 assert.throws(()=>db.exec("INSERT INTO hub_device_folders VALUES('target',NULL,'root','folder','allocated')"),/Invalid folder reservation/);
});
test('R2B-R1 arbitrary same-source cancelled history, not exact archived successor, still blocked',async t=>{
 const {db,service,job}=setup(t);
 archivePredecessor(db);db.exec("UPDATE family_recovery_jobs SET invitation_id='unrelated-cancelled' WHERE id='cancel'");
 const p=await service().plan();assert.equal(p.action,null);assert.equal(p.reason,'verified-job-not-eligible');assert.equal(job().d1_access_cleaned_at,null);
});
test('R2B-R1 predecessor lease or ambiguous cleanup evidence blocks',async t=>{
 const {db,service,job}=setup(t);
 archivePredecessor(db);db.exec("UPDATE family_recovery_jobs SET lease_token='unexpected' WHERE id='cancel'");
 assert.equal((await service().plan()).action,null);assert.equal(job().d1_access_cleaned_at,null);
 db.exec("UPDATE family_recovery_jobs SET lease_token=NULL,readback_completed_at=NULL WHERE id='cancel'");
 assert.equal((await service().plan()).action,null);assert.equal(job().d1_access_cleaned_at,null);
});

// R1B: Cloudflare result metadata counts trigger side-effects, and row maps can
// arrive with different key ordering. Direct returned rows and readback own proof.
test('R1B D1 total-change metadata does not turn committed source closure into HTTP 409',async t=>{
 const {db,env,wrap,planAndExecute,job}=setup(t);
 const prepare=wrap.prepare.bind(wrap);
 env.DB={...wrap,prepare(sql){const p=prepare(sql);return {bind(...args){
  const q=p.bind(...args);
  return {...q,all:async()=>{
   const before=db.prepare('SELECT total_changes() AS n').get().n;
   const result=await q.all();
   const changes=db.prepare('SELECT total_changes() AS n').get().n-before;
   if(sql.startsWith('UPDATE family_recovery_jobs')&&sql.includes('d1_access_cleaned_at='))assert.ok(changes>1);
   return {...result,meta:{changes}};
  }};
 }};}};
 assert.deepEqual(await planAndExecute(),{action:'close-source-access',completed:true});
 assert.ok(job().d1_access_cleaned_at);
});

test('R1B plan remains stable across D1 object key order variation',async t=>{
 const {env,wrap,service,job}=setup(t);
 const prepare=wrap.prepare.bind(wrap);
 let reverse=false;
 env.DB={...wrap,prepare(sql){const p=prepare(sql);return {bind(...args){
  const q=p.bind(...args);
  return {...q,all:async()=>{
   const r=await q.all();
   if(sql.includes('FROM family_recovery_jobs j WHERE j.target_family_id=')||sql.includes('SELECT object_key,family_id,media_id')){
    reverse=!reverse;
    if(reverse)return {...r,results:r.results.map(row=>Object.fromEntries(Object.entries(row).reverse()))};
   }
   return r;
  }};
 }};}};
 const first=await service().plan(),second=await service().plan();
 assert.equal(first.token,second.token);
 assert.deepEqual(await service().execute({token:first.token,acknowledgement:first.acknowledgement}),{action:'close-source-access',completed:true});
 assert.ok(job().d1_access_cleaned_at);
 const p=await service().plan(),q=await service().plan();
 assert.equal(p.token,q.token);
 assert.deepEqual(await service().execute({token:p.token,acknowledgement:p.acknowledgement}),{action:'delete-source-cache',deleted:2,completed:true});
});

test('R1B bounded four-cache batch and exact remaining readback',async t=>{
 const {db,run,service,planAndExecute,objects,deleted,job}=setup(t);
 for(let n=0;n<4;n++){
  const media='extra'+n,drive='drive'+n,key=photoKey('source',media,'viewer',drive);
  objects.add(key);
  run("INSERT INTO photo_r2_pilot_objects(object_key,family_id,media_id,kind,bytes,drive_file_id,state,expires_at) VALUES(?,'source',?,'viewer',10,?,'ready',9999999999999)",key,media,drive);
 }
 await planAndExecute();
 const p=await service().plan();assert.equal(p.cacheCount,4);
 assert.deepEqual(await planAndExecute(),{action:'delete-source-cache',deleted:4,completed:false});
 assert.equal(job().r2_cleaned_at,null);
 assert.equal((await service().plan()).cacheCount,2);
 assert.deepEqual(await planAndExecute(),{action:'delete-source-cache',deleted:2,completed:true});
 assert.ok(job().r2_cleaned_at);assert.equal(deleted.length,6);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_objects WHERE family_id='other_source'").get().n,2);
});

test('R1B sanitized cache-claim diagnostic stops without R2 or source mutations',async t=>{
 const {env,wrap,session,service,planAndExecute,deleted,db}=setup(t);
 await planAndExecute();
 const p=await service().plan();
 const prepare=wrap.prepare.bind(wrap);
 let message='D1_ERROR: fake-family-sensitive-value';
 env.DB={...wrap,prepare(sql){const q=prepare(sql);return {bind(...args){
  const r=q.bind(...args);
  return sql.includes('UPDATE photo_r2_pilot_objects')?{...r,all:async()=>{throw Error(message);}}:r;
 }};}};
 const request=()=>new Request(base+'step',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({token:p.token,acknowledgement:p.acknowledgement})});
 const result=await handleRecoveryReconciliation(request(),env,async()=>session);
 assert.equal(result.status,409);
 const body=await result.json();
 assert.deepEqual(body.diagnostic,{stage:'cache-claim',reason:'cleanup-storage-error',storageClass:'unclassified'});
 assert.ok(!JSON.stringify(body).includes('fake-family-sensitive-value'));
 message='D1_ERROR: Expression tree is too large (maximum depth 100): SQLITE_ERROR fake-family-sensitive-value';
 const limited=await handleRecoveryReconciliation(request(),env,async()=>session);
 assert.equal(limited.status,409);
 const limitedBody=await limited.json();
 assert.deepEqual(limitedBody.diagnostic,{stage:'cache-claim',reason:'cleanup-storage-error',storageClass:'limit'});
 assert.ok(!JSON.stringify(limitedBody).includes('fake-family-sensitive-value'));
 assert.equal(deleted.length,0);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_objects WHERE family_id='source' AND state='ready'").get().n,2);
});

test('R1C both cache mutations materialize the exact guard and execute inside one statement',async t=>{
 const {env,wrap,db,planAndExecute,job}=setup(t);
 const prepare=wrap.prepare.bind(wrap),mutations=[];
 env.DB={...wrap,prepare(sql){
  const p=prepare(sql);
  return {bind(...args){
   const q=p.bind(...args);
   if(/(?:UPDATE|DELETE FROM) photo_r2_pilot_objects/.test(sql)){
    assert.match(sql,/^WITH eligible_job AS MATERIALIZED \(/);
    assert.match(sql,/j\.id=\? AND j\.target_family_id=\?/);
    assert.match(sql,/j\.source_family_id=\?/);
    assert.match(sql,/s\.id=\?/);
    assert.match(sql,/NOT EXISTS\(SELECT 1 FROM sessions s WHERE s\.family_id=j\.source_family_id\)/);
    assert.match(sql,/j\.r2_cleaned_at IS NULL/);
    assert.match(sql,/AND EXISTS\(SELECT 1 FROM eligible_job\)/);
    assert.deepEqual(args.slice(0,6),['job','target','target','owner','ownersession','source']);
    assert.ok(db.prepare('EXPLAIN QUERY PLAN '+sql).all(...args).length>0);
    mutations.push(sql);
   }
   return q;
  }};
 }};
 await planAndExecute();
 assert.deepEqual(await planAndExecute(),{action:'delete-source-cache',deleted:2,completed:true});
 assert.equal(mutations.length,4);
 assert.ok(job().r2_cleaned_at);
});

test('R1C owner session revoked immediately before cache claim prevents both D1 claim and R2 delete',async t=>{
 const {env,wrap,db,planAndExecute,deleted,job}=setup(t);
 await planAndExecute();
 const prepare=wrap.prepare.bind(wrap);
 env.DB={...wrap,prepare(sql){const p=prepare(sql);return {bind(...args){
  const q=p.bind(...args);
  if(!sql.includes('UPDATE photo_r2_pilot_objects'))return q;
  return {...q,all:async()=>{
   db.exec("DELETE FROM sessions WHERE id='ownersession'");
   return q.all();
  }};
 }};}};
 assert.deepEqual(await planAndExecute(),{action:'delete-source-cache',deleted:0,completed:false,reason:'cache-claim-changed'});
 assert.equal(deleted.length,0);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_objects WHERE family_id='source' AND state='ready'").get().n,2);
 assert.equal(job().r2_cleaned_at,null);
});

test('R1C source access changes before registry removal preserve the claimed row for safe reconciliation',async t=>{
 const {env,wrap,db,planAndExecute,deleted,job}=setup(t);
 await planAndExecute();
 const prepare=wrap.prepare.bind(wrap);
 env.DB={...wrap,prepare(sql){const p=prepare(sql);return {bind(...args){
  const q=p.bind(...args);
  if(!sql.includes('DELETE FROM photo_r2_pilot_objects'))return q;
  return {...q,all:async()=>{
   db.exec("DELETE FROM sessions WHERE id='ownersession'");
   return q.all();
  }};
 }};}};
 assert.deepEqual(await planAndExecute(),{action:'delete-source-cache',deleted:0,completed:false,reason:'cache-row-reconciliation-required'});
 assert.equal(deleted.length,1);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_objects WHERE family_id='source' AND state='deleting'").get().n,1);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_r2_pilot_objects WHERE family_id='source'").get().n,2);
 assert.equal(job().r2_cleaned_at,null);
});

test('7C sealed verified job is excluded from optional metadata purge',async t=>{
 const {db,wrap,planAndExecute,job}=setup(t);
 assert.equal((await planAndExecute()).completed,true);
 assert.equal((await planAndExecute()).completed,true);
 const {readFileSync}=await import('node:fs');
 db.exec(readFileSync(new URL('../worker/reviews/08h887-r2a-0023.review.sql',import.meta.url),'utf8'));
 db.prepare("INSERT INTO photo_v2_recovery_history_receipts VALUES('job','target','switched-access-closed',?,'owner')").run(now);
 const {processRecoveryMetadataPurge}=await import('../worker/src/recovery-metadata-purge.js');
 assert.equal(await processRecoveryMetadataPurge({DB:wrap,FAMILY_RECOVERY_CLEANUP_ENABLED:'true',FAMILY_RECOVERY_PURGE_ENABLED:'true'}),false);
 assert.equal(job().metadata_purged_at,null);
 assert.equal(db.prepare("SELECT count(*) n FROM family_media WHERE family_id='source'").get().n,1);
});

test('7D exact successor sealed first; predecessor next; target unlocks only after both; other family unchanged',async t=>{
 const {db,env,session,planAndExecute}=setup(t);
 archivePredecessor(db);
 await planAndExecute();await planAndExecute();
 const {readFileSync}=await import('node:fs');
 db.exec(readFileSync(new URL('../worker/reviews/08h887-r2a-0023.review.sql',import.meta.url),'utf8'));
 const {createRecoveryHistoryReview}=await import('../worker/src/photo-v2-history-review.mjs');
 const reviewEnv={...env,PHOTO_V2_HISTORY_REVIEW_ENABLED:'true',PHOTO_V2_RECONCILIATION_ENABLED:'false',FAMILY_RECOVERY_CLEANUP_ENABLED:'false',FAMILY_RECOVERY_PURGE_ENABLED:'false',FAMILY_RECOVERY_SWITCH_ENABLED:'false'};
 const service=createRecoveryHistoryReview({env:reviewEnv,session});
 const locks=()=>db.prepare('SELECT family_id FROM photo_v2_recovery_locks').all().map(r=>r.family_id);
 let p=await service.plan();assert.equal(p.disposition,'switched-access-closed');assert.equal(p.remaining,2);
 await service.seal({token:p.token,acknowledgement:p.acknowledgement});
 assert.ok(locks().includes('target'));
 p=await service.plan();assert.equal(p.disposition,'cancelled-before-switch');assert.equal(p.remaining,1);
 await service.seal({token:p.token,acknowledgement:p.acknowledgement});
 assert.ok(!locks().includes('target'));assert.ok(locks().includes('source'));assert.ok(locks().includes('other_target'));
 assert.equal((await service.plan()).reason,'no-pending-history-review');
 assert.equal(db.prepare('SELECT count(*) n FROM family_recovery_jobs').get().n,3);
 assert.equal(db.prepare("SELECT count(*) n FROM family_media WHERE family_id='source'").get().n,1);
 assert.equal(db.prepare("SELECT count(*) n FROM photo_v2_recovery_history_receipts WHERE target_family_id='other_target'").get().n,0);
});
