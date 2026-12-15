import test from "node:test";
import assert from "node:assert/strict";
import {sameManifest} from "./recovery-readback.js";
import {processRecoveryExternalCleanup,processRecoveryLiveRetry} from "./recovery-external-cleanup.js";
test("manifest comparison ignores object key order",()=>assert.equal(sameManifest({a:1,b:2},{b:2,a:1}),true));
test("changed metadata and array order fail",()=>{assert.equal(sameManifest({a:1},{a:2}),false);assert.equal(sameManifest([1,2],[2,1]),false)});
test("external cleanup disabled by default",async()=>await processRecoveryExternalCleanup({}));

test('R2 completion rejects changed recovery state and remaining cache rows', async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE family_recovery_jobs(id TEXT,state TEXT,source_family_id TEXT,target_family_id TEXT,switched_at TEXT,readback_completed_at TEXT,d1_access_cleaned_at TEXT,r2_cleaned_at TEXT,live_cleaned_at TEXT); ALTER TABLE family_recovery_jobs ADD COLUMN live_retry_at TEXT; CREATE TABLE family_members(family_id TEXT,status TEXT); CREATE TABLE photo_r2_pilot_archives(family_id TEXT); CREATE TABLE photo_r2_pilot_objects(family_id TEXT,object_key TEXT); INSERT INTO photo_r2_pilot_archives VALUES('s');`);
 for(const mutation of ["UPDATE family_recovery_jobs SET state='blocked'", "INSERT INTO family_members VALUES('s','active')", "INSERT INTO photo_r2_pilot_objects VALUES('s','late')", "SELECT 1"]){
  sql.exec("DELETE FROM family_recovery_jobs; DELETE FROM family_members; DELETE FROM photo_r2_pilot_objects; INSERT INTO family_recovery_jobs VALUES('j','verified','s','t','yes','yes','yes',NULL,NULL,NULL)");
  const db={prepare(query){let args=[];return {bind(...v){args=v;return this},async first(){return sql.prepare(query).get(...args)},async all(){const results=sql.prepare(query).all(...args);if(query.includes('ORDER BY object_key'))sql.exec(mutation);return {results}},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}}}};
  await processRecoveryExternalCleanup({DB:db,PHOTOS:{},FAMILY_RECOVERY_CLEANUP_ENABLED:'true'});
  assert.equal(Boolean(sql.prepare('SELECT r2_cleaned_at FROM family_recovery_jobs').get().r2_cleaned_at),mutation==='SELECT 1',mutation);
 }
 sql.close();
});

test('independent live retry handles concurrent changes and failures', async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE family_recovery_jobs(id TEXT,state TEXT,source_family_id TEXT,target_family_id TEXT,user_id TEXT,switched_at TEXT,readback_completed_at TEXT,d1_access_cleaned_at TEXT,r2_cleaned_at TEXT,live_cleaned_at TEXT); ALTER TABLE family_recovery_jobs ADD COLUMN live_retry_at TEXT; CREATE TABLE family_members(family_id TEXT,status TEXT);`);
 try {
 for(const mutation of ["UPDATE family_recovery_jobs SET state='blocked'", "INSERT INTO family_members VALUES('s','active')", "UPDATE family_recovery_jobs SET r2_cleaned_at=NULL", "failed response", "SELECT 1"]){
  sql.exec("DELETE FROM family_recovery_jobs; DELETE FROM family_members; INSERT INTO family_recovery_jobs VALUES('j','verified','s','t','u','yes','yes','yes','yes',NULL,NULL)");
  const db={prepare(query){let args=[];return {bind(...v){args=v;return this},async first(){return sql.prepare(query).get(...args)},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}}}};
  const calls=[];
  const HUB_LIVE={idFromName:name=>name,get:name=>({async fetch(url,options){calls.push(name);assert.equal(new URL(url).searchParams.get('tag'),name==='s'?'user:u':'family:s');assert.equal(options.method,'POST');if(calls.length===2){if(mutation==='failed response')return {ok:false};sql.exec(mutation)}return {ok:true}}})};
  const run=processRecoveryLiveRetry({DB:db,HUB_LIVE,FAMILY_RECOVERY_ENABLED:'true',FAMILY_RECOVERY_CLEANUP_ENABLED:'false'});
  if(mutation==='failed response')await assert.rejects(run,/Live revocation failed/);else await run;
  assert.deepEqual(calls.sort(),['inbox:u','s']);
  assert.equal(Boolean(sql.prepare('SELECT live_cleaned_at FROM family_recovery_jobs').get().live_cleaned_at),(mutation==='SELECT 1'||mutation==="UPDATE family_recovery_jobs SET r2_cleaned_at=NULL"),mutation);
 }
 } finally {sql.close()}
});


test('live retry disabled by default',async()=>{
 assert.equal(await processRecoveryLiveRetry({}),false);
});

test('failed live revocation retries without R2 cleanup',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');

 sql.exec(`
 CREATE TABLE family_recovery_jobs(
 id,state,source_family_id,target_family_id,user_id,
 switched_at,readback_completed_at,d1_access_cleaned_at,
 r2_cleaned_at,live_cleaned_at
 );
 ALTER TABLE family_recovery_jobs ADD COLUMN live_retry_at TEXT; CREATE TABLE family_members(family_id,status);
 INSERT INTO family_recovery_jobs VALUES(
 'j','verified','s','t','u',
 'yes','yes',NULL,NULL,NULL
 ,NULL);
 `);

 let fail=true,calls=0;

 const env={
  FAMILY_RECOVERY_ENABLED:'true',
  FAMILY_RECOVERY_CLEANUP_ENABLED:'false',
  DB:{
   prepare(query){
    let args=[];
    return {
     bind(...v){args=v;return this},
     async first(){
      return sql.prepare(query).get(...args);
     },
     async run(){
      return {meta:{
       changes:Number(sql.prepare(query).run(...args).changes)
      }};
     }
    };
   }
  },
  HUB_LIVE:{
   idFromName:name=>name,
   get:name=>({
    async fetch(){
     calls++;
     return {ok:!fail||name!=='s'};
    }
   })
  }
 };

 const status=()=>sql.prepare(
  'SELECT * FROM family_recovery_jobs'
 ).get();

 try{
  await assert.rejects(
   processRecoveryLiveRetry(env),
   /Live revocation failed/
  );

  assert.equal(status().live_cleaned_at,null);

  fail=false;

  assert.equal(await processRecoveryLiveRetry(env),true);
  assert.ok(status().live_cleaned_at);
  assert.equal(status().r2_cleaned_at,null);
  assert.equal(status().d1_access_cleaned_at,null);

  assert.equal(await processRecoveryLiveRetry(env),false);
  assert.equal(calls,4);
 }finally{
  sql.close();
 }
});


test("Failed live job does not block the next recovery",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const sql=new DatabaseSync(":memory:");

 sql.exec(`
 CREATE TABLE family_recovery_jobs(
  id,state,source_family_id,target_family_id,user_id,
  switched_at,readback_completed_at,
  live_cleaned_at,live_retry_at
 );

 CREATE TABLE family_members(family_id,status);

 INSERT INTO family_recovery_jobs VALUES
 ('j1','verified','s1','t1','u1',
  '2026-01-01','yes',NULL,NULL),
 ('j2','verified','s2','t2','u2',
  '2026-01-02','yes',NULL,NULL);
 `);

 const env={
  FAMILY_RECOVERY_ENABLED:"true",
  DB:{
   prepare(query){
    let args=[];
    return {
     bind(...v){args=v;return this},
     async first(){
      return sql.prepare(query).get(...args);
     },
     async run(){
      return {meta:{
       changes:Number(
        sql.prepare(query).run(...args).changes
       )
      }};
     }
    };
   }
  },
  HUB_LIVE:{
   idFromName:name=>name,
   get:name=>({
    async fetch(){
     return {ok:name!=="s1"};
    }
   })
  }
 };

 try{
  await assert.rejects(
   processRecoveryLiveRetry(env),
   /Live revocation failed/
  );

  assert.equal(await processRecoveryLiveRetry(env),true);

  const first=sql.prepare(
   "SELECT * FROM family_recovery_jobs WHERE id='j1'"
  ).get();

  const second=sql.prepare(
   "SELECT * FROM family_recovery_jobs WHERE id='j2'"
  ).get();

  assert.equal(first.live_cleaned_at,null);
  assert.ok(first.live_retry_at);
  assert.ok(second.live_cleaned_at);

 }finally{sql.close()}
});
