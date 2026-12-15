import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registrationHandlers} from './registration.js';
const hex=a=>Buffer.from(a).toString('hex');
test('registration creates an isolated waiting account and validates Google state',async()=>{
 const db=new DatabaseSync(':memory:');db.exec("CREATE TABLE families(id PRIMARY KEY,name,created_at);CREATE TABLE users(id PRIMARY KEY,email UNIQUE,display_name,password_hash,password_salt,status,created_at);CREATE TABLE family_members(id PRIMARY KEY,family_id,user_id,role,status,created_at);CREATE TABLE audit_logs(id PRIMARY KEY,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at);CREATE TABLE app_settings(key PRIMARY KEY,value_json,scope,updated_at);CREATE TABLE account_profiles(user_id PRIMARY KEY,full_name,birth_date,gender,preferred_language,updated_at);");
 const env={GOOGLE_CLIENT_ID:'id',GOOGLE_CLIENT_SECRET:'secret',DB:{prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),run:async()=>db.prepare(sql).run(...args)}}}},async batch(stmts){db.exec('BEGIN');try{for(const s of stmts)await s.run();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}}};
 const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status});const route=registrationHandlers({json,readJson:r=>r.json(),validOrigin:r=>r.headers.get('Origin')===new URL(r.url).origin,validEmail:s=>typeof s==='string'&&s.includes('@'),randomBytes:n=>crypto.getRandomValues(new Uint8Array(n)),toHex:hex,sha256:async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))),passwordHash:async()=> 'test-hash',createSession:async()=> 'token',sessionCookie:t=>'session='+t,cookieValue:(r,n)=>r.headers.get('Cookie')?.split('; ').find(x=>x.startsWith(n+'='))?.split('=')[1]});
 const req=(path,body,headers={})=>route(new Request('https://fixture.test'+path,{method:body?'POST':'GET',headers:{Origin:'https://fixture.test','Content-Type':'application/json',...headers},...(body?{body:JSON.stringify(body)}:{})}),env);
 const profile={birthDate:'1990-01-01',gender:'prefer_not_to_say',preferredLanguage:'en'};
 const body={...profile,familyName:'New family',displayName:'Person',email:'person@example.com',password:'secure-password',acceptTerms:true};
 assert.equal((await req('/api/auth/register',{...body,acceptTerms:false})).status,400);assert.equal((await req('/api/auth/register',body,{Origin:'https://evil.test'})).status,403);
 const result=await req('/api/auth/register',body);assert.equal(result.status,201);const account=await result.json();assert.equal(account.waiting,true);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM family_members').get().n,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM account_profiles').get().n,1);assert.equal((await req('/api/auth/register',body)).status,409);
 const start=await req('/api/auth/google/start');assert.equal(start.status,303);const url=new URL(start.headers.get('Location'));assert.equal(url.searchParams.get('scope'),'openid email profile');assert.equal(url.searchParams.get('code_challenge_method'),'S256');assert.equal((await req('/api/auth/google/callback?state=wrong&code=code')).status,303);
 const state=url.searchParams.get('state'),oldFetch=globalThis.fetch;
 try{globalThis.fetch=async u=>String(u).includes('/token')?json({access_token:'token'}):json({sub:'google-sub',email:'google@example.com',email_verified:true,name:'Google Person'});
 const callback=await req('/api/auth/google/callback?state='+state+'&code=fake',null,{Cookie:'jn_google_state='+state});assert.ok(callback.headers.get('Location').includes('google_register'));const pending=callback.headers.getSetCookie().find(x=>x.startsWith('jn_google_pending=')).split(';')[0];
 const google=await req('/api/auth/google/register',{...profile,familyName:'Google Family',displayName:'Google Person',acceptTerms:true},{Cookie:pending});assert.equal(google.status,201);assert.equal((await req('/api/auth/google/register',{...profile,familyName:'Duplicate',displayName:'Person',acceptTerms:true},{Cookie:pending})).status,401);
 }finally{globalThis.fetch=oldFetch;db.close()}
});

test('recovery status requires backup and readback and remains scoped to the recipient',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE family_recovery_jobs(id,invitation_id,user_id,source_family_id,state,expected_count,verified_count,failed_count,updated_at,backup_stage,backup_completed_at,readback_completed_at,switched_at,lease_token,lease_until); INSERT INTO family_recovery_jobs VALUES('job','invite','owner','source','verified',5,5,0,'now','reactions',NULL,NULL,NULL,NULL,NULL)");
 let user='owner',family='source',role='owner';const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),run:async()=>({meta:db.prepare(sql).run(...args)})}}}}}};
 const route=registrationHandlers({json:(obj,status=200)=>new Response(JSON.stringify(obj),{status}),readJson:r=>r.json(),validOrigin:()=>true,getSession:async()=>({user_id:user,family_id:family,role})});
 const req=(action,jobId='job')=>route(new Request('https://fixture.test/api/auth/invitation-inbox',{method:'POST',body:JSON.stringify({id:'invite',action,jobId})}),env);
 try{assert.equal((await (await req('recovery-status')).json()).backupVerified,false);
 db.exec("UPDATE family_recovery_jobs SET backup_completed_at='now'");assert.equal((await (await req('recovery-status')).json()).backupVerified,false);
 db.exec("UPDATE family_recovery_jobs SET readback_completed_at='now'");const done=await (await req('recovery-status')).json();assert.equal(done.backupVerified,true);assert.equal(done.canSwitch,false);
 user='other';assert.equal((await req('recovery-status')).status,409);assert.equal((await req('cancel-recovery')).status,409);
 user='owner';

 family='other-family';
 assert.equal((await req('recovery-status')).status,409);
 assert.equal((await req('cancel-recovery')).status,409);
 family='source';

 role='guest';
 assert.equal((await req('recovery-status')).status,403);
 assert.equal((await req('cancel-recovery')).status,403);
 assert.equal((await req('start-recovery')).status,403);
 role='owner';

 const stale=await (await req('cancel-recovery','old-job')).json();
 assert.equal(stale.job.state,'verified');
 const missing=await (await req('cancel-recovery','')).json();
 assert.equal(missing.job.state,'verified');
 const cancelled=await (await req('cancel-recovery')).json();assert.equal(cancelled.job.state,'cancelled');assert.equal(cancelled.backupVerified,false);
 assert.equal((await req('switch-recovery')).status,503);
 }finally{db.close()}
});

test('recovery status resumes only eligible unfinished jobs', async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`
 CREATE TABLE family_recovery_jobs(
 id,invitation_id,user_id,source_family_id,state,expected_count,
 verified_count,failed_count,updated_at,backup_stage,
 backup_completed_at,readback_completed_at,switched_at
 );
 INSERT INTO family_recovery_jobs VALUES(
 'job','invite','owner','source','verified',5,5,0,
 'now','posts',NULL,NULL,NULL
 );
 `);

 let user='owner',family='source',role='owner',calls=0;
 const tasks=[];
 const env={
  FAMILY_RECOVERY_ENABLED:'true',
  DB:{prepare(sql){return {bind(...args){
   return {first:async()=>db.prepare(sql).get(...args)};
  }}}}
 };

 const route=registrationHandlers({
  ctx:{waitUntil:p=>tasks.push(p)},
  json:(obj,status=200)=>new Response(
   JSON.stringify(obj),{status}
  ),
  readJson:r=>r.json(),
  validOrigin:()=>true,
  getSession:async()=>({user_id:user,family_id:family,role}),
  runRecoveryPipeline:async(e,options)=>{
   assert.equal(e,env);
   assert.equal(options.maxSteps,6);
   assert.equal(options.maxDurationMs,20000);
   calls++;
  }
 });

 const req=()=>route(new Request(
  'https://fixture.test/api/auth/invitation-inbox',
  {method:'POST',body:JSON.stringify({
   id:'invite',action:'recovery-status'
  })}
 ),env);

 try{
  assert.equal((await req()).status,200);
  assert.equal(calls,1);

  for(const state of ['pending','verifying']){
   db.prepare("UPDATE family_recovery_jobs SET state=?").run(state);
   assert.equal((await req()).status,200);
  }
  assert.equal(calls,3);

  for(const state of ['cancelled','blocked']){
   db.prepare("UPDATE family_recovery_jobs SET state=?").run(state);
   await req();
   assert.equal(calls,3);
  }

  db.exec("UPDATE family_recovery_jobs SET state='verified',backup_completed_at='now',readback_completed_at='now'");
  await req();
  assert.equal(calls,3);

  db.exec("UPDATE family_recovery_jobs SET readback_completed_at=NULL,switched_at='now'");
  await req();
  assert.equal(calls,3);

  db.exec("UPDATE family_recovery_jobs SET switched_at=NULL");
  env.FAMILY_RECOVERY_ENABLED='false';
  await req();
  assert.equal(calls,3);

  env.FAMILY_RECOVERY_ENABLED='true';
  user='other';
  assert.equal((await req()).status,409);
  assert.equal(calls,3);

  await Promise.all(tasks);
 }finally{db.close()}
});

test('recovery switch rejects unsafe requests before membership mutation', async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`
 CREATE TABLE family_recovery_jobs(
 id,invitation_id,user_id,source_family_id,switched_at
 );
 INSERT INTO family_recovery_jobs
 VALUES('job','invite','owner','source',NULL);
 `);

 let user='owner', family='source', writes=0;

 const env={
  FAMILY_RECOVERY_ENABLED:'true',
  FAMILY_RECOVERY_SWITCH_ENABLED:'true',
  DB:{prepare(sql){return {bind(...args){
   return {
    first:async()=>db.prepare(sql).get(...args),
    run:async()=>{writes++;throw Error('Unexpected write');}
   };
  }}}}
 };

 const route=registrationHandlers({
  json:(obj,status=200)=>new Response(
   JSON.stringify(obj),{status}
  ),
  readJson:r=>r.json(),
  validOrigin:()=>true,
  getSession:async()=>({
   user_id:user,family_id:family
  })
 });

 const req=(overrides={})=>route(new Request(
  'https://fixture.test/api/auth/invitation-inbox',
  {method:'POST',body:JSON.stringify({
   action:'switch-recovery',
   id:'invite',
   jobId:'job',
   confirm:true,
   ...overrides
  })}
 ),env);

 try{
  env.FAMILY_RECOVERY_SWITCH_ENABLED='false';
  assert.equal((await req()).status,503);
  env.FAMILY_RECOVERY_SWITCH_ENABLED='true';

  assert.equal((await req({confirm:false})).status,400);
  assert.equal((await req({jobId:'old-job'})).status,409);
  assert.equal((await req({jobId:''})).status,409);
  assert.equal((await req({id:'wrong-invite'})).status,409);

  family='other-family';
  assert.equal((await req()).status,409);

  family='source';
  user='other-user';
  assert.equal((await req()).status,409);

  assert.equal(writes,0);
 }finally{db.close()}
});
