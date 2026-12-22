import test from 'node:test';
import assert from 'node:assert/strict';
import {migratedFixture} from './photo-v2-0022-double.mjs';
import {verifyPhotoV2Schema,verifyPhotoV2CleanupBaseline} from '../worker/src/photo-v2-schema-readiness.mjs';
import {handleProductionPhotoV2} from '../worker/src/photo-v2-production-bridge.mjs';
import {createLocalPhotoContextV2} from '../worker/pilots/hub-device-photos/photo-context-v2.local.mjs';
import {processRecoveryMetadataPurge} from '../worker/src/recovery-metadata-purge.js';
const now='2026-12-21T00:00:00.000Z';
function setup(t){
 const {db,wrap}=migratedFixture(t);
 const run=(sql,...args)=>db.prepare(sql).run(...args);
 for(const f of ['target','source','other'])run('INSERT INTO families(id,name,created_at) VALUES(?,?,?)',f,f,now);
 for(const u of ['owner','member','otherowner'])run('INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?)',u,u+'@fixture.test',u,'x','x',now);
 for(const [f,u] of [['target','owner'],['source','member'],['other','otherowner']]){
  run("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES(?,?,?,'owner','active',?)",f+u,f,u,now);
  run('INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)',u+'session',u,f,u+'token','2099-01-01T00:00:00.000Z',now);
 }
 run("INSERT INTO invitations(id,family_id,email,role,token_hash,invited_by,expires_at,revoked_at,created_at) VALUES('cancel','target','member@fixture.test','parent','hash','owner','2099-01-01',?,?)",now,now);
 run("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,state,expected_count,verified_count,available_at,created_at,updated_at,backup_completed_at,readback_completed_at,session_cleanup_required) VALUES('job','cancel','member','source','target','cancelled',0,0,?,?,?,?,?,0)",now,now,now,now,now);
 const seal=()=>run("INSERT INTO photo_v2_recovery_history_receipts VALUES('job','target','cancelled-before-switch',?,'owner')",now);
 const call=(family,user)=>handleProductionPhotoV2(new Request('https://joyfulnest.life/api/family/photo-v2/capability'),{DB:wrap,PHOTOS:{get(){throw Error('unexpected provider')}},APP_ORIGIN:'https://joyfulnest.life',PHOTO_V2_EARLY_ACCESS:'true',PHOTO_V2_FAMILY_ID:family},{getSession:async()=>({family_id:family,user_id:user,session_id:user+'session',role:'owner'})});
 return {db,wrap,seal,call};
}
test('7C exact upgraded schema required; original 0022 cleanup gate preserved',async t=>{
 const a=migratedFixture(t,{history:false}),b=migratedFixture(t);
 assert.equal(await verifyPhotoV2Schema(a.wrap),false);
 assert.equal(await verifyPhotoV2CleanupBaseline(a.wrap),true);
 assert.equal(await verifyPhotoV2Schema(b.wrap),true);
 assert.equal(await verifyPhotoV2CleanupBaseline(b.wrap),false);
 b.db.exec('DROP VIEW photo_v2_recovery_locks');
 assert.equal(await verifyPhotoV2Schema(b.wrap),false);
});
test('7C actual production capability target stays locked until receipt; source always locked',async t=>{
 const h=setup(t);
 assert.equal((await h.call('target','owner')).status,403);
 assert.equal((await h.call('source','member')).status,403);
 h.seal();
 assert.equal((await h.call('target','owner')).status,200);
 assert.equal((await h.call('source','member')).status,403);
 assert.equal(h.db.prepare('SELECT count(*) n FROM family_recovery_jobs').get().n,1);
 h.db.exec("DELETE FROM sessions WHERE id='ownersession'");
 assert.equal((await h.call('target','owner')).status,403);
});
test('7C guarded storage context reaches folder resolver only for sealed target',async t=>{
 const h=setup(t);let calls=0;
 const context=createLocalPhotoContextV2({enabled:true,db:h.wrap,requireSession:true,recoveryHistory:true,resolveFolders:async()=>{calls++;return null;}});
 const op=(f,u)=>context({family_id:f,user_id:u,role:'owner',session_id:u+'session'},{destination:'living',albumId:null});
 await op('target','owner');assert.equal(calls,0);
 h.seal();await op('target','owner');assert.equal(calls,1);
 await op('source','member');assert.equal(calls,1);
});
test('7C sealed history remains untouched with optional purge enabled',async t=>{
 const h=setup(t);h.seal();
 assert.equal(await processRecoveryMetadataPurge({DB:h.wrap,FAMILY_RECOVERY_CLEANUP_ENABLED:'true',FAMILY_RECOVERY_PURGE_ENABLED:'true'}),false);
 assert.equal(h.db.prepare("SELECT metadata_purged_at FROM family_recovery_jobs WHERE id='job'").get().metadata_purged_at,null);
});

import {createRecoveryHistoryReview,handleRecoveryHistoryReview,historySealSQL} from '../worker/src/photo-v2-history-review.mjs';
import {receiptEligibility} from '../worker/src/photo-v2-history-eligibility.mjs';
import {readFileSync} from 'node:fs';
import worker from '../worker/src/index.js';
const origin='https://joyfulnest.life',base=origin+'/api/family/recovery-history/';
const actor={family_id:'target',user_id:'owner',role:'owner',session_id:'ownersession'};
function review(t){
 const h=setup(t),env={DB:h.wrap,APP_ORIGIN:origin,PHOTO_V2_HISTORY_REVIEW_ENABLED:'true',PHOTO_V2_RECONCILIATION_ENABLED:'false',PHOTO_V2_RECONCILIATION_FAMILY_ID:'target',PHOTO_V2_FAMILY_ID:'',PHOTO_V2_EARLY_ACCESS:'false',PHOTO_V2_WRITES_ENABLED:'false',PHOTO_V2_UI_ENABLED:'false',PHOTO_V2_PROVISIONING_ENABLED:'false',FAMILY_RECOVERY_CLEANUP_ENABLED:'false',FAMILY_RECOVERY_PURGE_ENABLED:'false',FAMILY_RECOVERY_SWITCH_ENABLED:'false'};
 const service=()=>createRecoveryHistoryReview({env,session:actor});
 const req=(action,input={},from=origin)=>new Request(base+action,{method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify(input)});
 const call=(action,input={},session=actor,e=env,from=origin)=>handleRecoveryHistoryReview(req(action,input,from),e,async()=>session);
 const confirm=p=>({token:p.token,acknowledgement:p.acknowledgement});
 return {...h,env,service,req,call,confirm};
}
test('7D eligibility exactly matches reviewed SQL trigger',()=>{
 const sql=readFileSync(new URL('../worker/reviews/08h887-r2a-0023.review.sql',import.meta.url),'utf8');
 const begin=sql.indexOf(' OR NOT EXISTS (\n SELECT 1 FROM family_recovery_jobs j');
 const end=sql.indexOf("\nBEGIN SELECT RAISE(ABORT,'Recovery history not eligible');",begin);
 assert.equal(receiptEligibility,'EXISTS'+sql.slice(begin+' OR NOT EXISTS '.length,end).replaceAll('NEW.','q.'));
});
test('7D default off, conflicting modes, cross-origin and wrong role denied',async t=>{
 const h=review(t);
 for(const change of [{PHOTO_V2_HISTORY_REVIEW_ENABLED:'false'},{PHOTO_V2_RECONCILIATION_ENABLED:'true'},{PHOTO_V2_WRITES_ENABLED:'true'},{FAMILY_RECOVERY_SWITCH_ENABLED:'true'},{FAMILY_RECOVERY_PURGE_ENABLED:'true'}])
  assert.equal((await h.call('plan',{},actor,{...h.env,...change})).status,404);
 assert.equal((await worker.fetch(h.req('plan'),{...h.env,PHOTO_V2_HISTORY_REVIEW_ENABLED:'false'},{})).status,404);
 assert.equal((await h.call('plan',{},actor,h.env,'https://evil.test')).status,403);
 assert.equal((await h.call('plan',{},null)).status,401);
 assert.equal((await h.call('plan',{}, {...actor,role:'parent'})).status,403);
 assert.equal((await h.call('plan',{}, {...actor,family_id:'other'})).status,403);
});
test('7D exact plan is read-only, explicit confirmation inserts receipt only, replay denied',async t=>{
 const h=review(t),r=await h.call('plan'),p=await r.json();
 assert.equal(r.status,200);assert.equal(p.action,'seal-history');assert.equal(p.disposition,'cancelled-before-switch');
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_recovery_history_receipts').get().n,0);
 assert.equal((await h.call('seal',{token:p.token,acknowledgement:'yes'})).status,400);
 assert.equal((await h.call('seal',h.confirm(p))).status,200);
 assert.equal((await h.call('seal',h.confirm(p))).status,409);
 assert.equal((await (await h.call('plan')).json()).reason,'no-pending-history-review');
 assert.deepEqual(h.db.prepare('SELECT job_id,disposition,reviewed_by FROM photo_v2_recovery_history_receipts').get(),Object.assign(Object.create(null),{job_id:'job',disposition:'cancelled-before-switch',reviewed_by:'owner'}));
});
test('7D stale token after reviewed job mutation denied',async t=>{
 const h=review(t),p=await h.service().plan();
 h.db.exec("UPDATE family_recovery_jobs SET updated_at='changed' WHERE id='job'");
 assert.equal((await h.call('seal',h.confirm(p))).status,409);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_recovery_history_receipts').get().n,0);
});
test('7D owner revoked at atomic insert boundary denied',async t=>{
 const h=review(t),p=await h.service().plan(),prepare=h.wrap.prepare;
 h.wrap.prepare=sql=>{if(sql===historySealSQL)h.db.exec("DELETE FROM sessions WHERE id='ownersession'");return prepare(sql);};
 assert.equal((await h.call('seal',h.confirm(p))).status,409);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_recovery_history_receipts').get().n,0);
});
test('7D trigger rechecks invitation eligibility at atomic insert boundary',async t=>{
 const h=review(t),p=await h.service().plan(),prepare=h.wrap.prepare;
 h.wrap.prepare=sql=>{if(sql===historySealSQL)h.db.exec("UPDATE invitations SET revoked_at=NULL WHERE id='cancel'");return prepare(sql);};
 assert.equal((await h.call('seal',h.confirm(p))).status,409);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_recovery_history_receipts').get().n,0);
});
test('7D schema drift and open invitation fail closed',async t=>{
 const h=review(t);h.db.exec("UPDATE invitations SET revoked_at=NULL WHERE id='cancel'");
 const p=await (await h.call('plan')).json();assert.equal(p.reason,'history-not-eligible');assert.equal(p.action,null);
 h.db.exec('DROP VIEW photo_v2_recovery_locks');
 assert.equal((await h.call('plan')).status,503);
});
