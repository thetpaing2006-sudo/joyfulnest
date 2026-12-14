import test from "node:test";
import assert from "node:assert/strict";
import {sameManifest} from "./recovery-readback.js";
import {processRecoveryExternalCleanup} from "./recovery-external-cleanup.js";
test("manifest comparison ignores object key order",()=>assert.equal(sameManifest({a:1,b:2},{b:2,a:1}),true));
test("changed metadata and array order fail",()=>{assert.equal(sameManifest({a:1},{a:2}),false);assert.equal(sameManifest([1,2],[2,1]),false)});
test("external cleanup disabled by default",async()=>await processRecoveryExternalCleanup({}));

test('R2 completion rejects changed recovery state and remaining cache rows', async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE family_recovery_jobs(id TEXT,state TEXT,source_family_id TEXT,target_family_id TEXT,switched_at TEXT,readback_completed_at TEXT,d1_access_cleaned_at TEXT,r2_cleaned_at TEXT,live_cleaned_at TEXT); CREATE TABLE family_members(family_id TEXT,status TEXT); CREATE TABLE photo_r2_pilot_archives(family_id TEXT); CREATE TABLE photo_r2_pilot_objects(family_id TEXT,object_key TEXT); INSERT INTO photo_r2_pilot_archives VALUES('s');`);
 for(const mutation of ["UPDATE family_recovery_jobs SET state='blocked'", "INSERT INTO family_members VALUES('s','active')", "INSERT INTO photo_r2_pilot_objects VALUES('s','late')", "SELECT 1"]){
  sql.exec("DELETE FROM family_recovery_jobs; DELETE FROM family_members; DELETE FROM photo_r2_pilot_objects; INSERT INTO family_recovery_jobs VALUES('j','verified','s','t','yes','yes','yes',NULL,NULL)");
  const db={prepare(query){let args=[];return {bind(...v){args=v;return this},async first(){return sql.prepare(query).get(...args)},async all(){const results=sql.prepare(query).all(...args);if(query.includes('ORDER BY object_key'))sql.exec(mutation);return {results}},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}}}};
  await processRecoveryExternalCleanup({DB:db,PHOTOS:{},FAMILY_RECOVERY_CLEANUP_ENABLED:'true'});
  assert.equal(Boolean(sql.prepare('SELECT r2_cleaned_at FROM family_recovery_jobs').get().r2_cleaned_at),mutation==='SELECT 1',mutation);
 }
 sql.close();
});

test('live completion rejects concurrent state changes and failed revocation', async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 sql.exec(`CREATE TABLE family_recovery_jobs(id TEXT,state TEXT,source_family_id TEXT,target_family_id TEXT,user_id TEXT,switched_at TEXT,readback_completed_at TEXT,d1_access_cleaned_at TEXT,r2_cleaned_at TEXT,live_cleaned_at TEXT); CREATE TABLE family_members(family_id TEXT,status TEXT);`);
 try {
 for(const mutation of ["UPDATE family_recovery_jobs SET state='blocked'", "INSERT INTO family_members VALUES('s','active')", "UPDATE family_recovery_jobs SET r2_cleaned_at=NULL", "failed response", "SELECT 1"]){
  sql.exec("DELETE FROM family_recovery_jobs; DELETE FROM family_members; INSERT INTO family_recovery_jobs VALUES('j','verified','s','t','u','yes','yes','yes','yes',NULL)");
  const db={prepare(query){let args=[];return {bind(...v){args=v;return this},async first(){return sql.prepare(query).get(...args)},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}}}};
  const calls=[];
  const HUB_LIVE={idFromName:name=>name,get:name=>({async fetch(url,options){calls.push(name);assert.equal(new URL(url).searchParams.get('tag'),'family:s');assert.equal(options.method,'POST');if(calls.length===2){if(mutation==='failed response')return {ok:false};sql.exec(mutation)}return {ok:true}}})};
  const run=processRecoveryExternalCleanup({DB:db,HUB_LIVE,FAMILY_RECOVERY_CLEANUP_ENABLED:'true'});
  if(mutation==='failed response')await assert.rejects(run,/Live revocation failed/);else await run;
  assert.deepEqual(calls,['s','inbox:u']);
  assert.equal(Boolean(sql.prepare('SELECT live_cleaned_at FROM family_recovery_jobs').get().live_cleaned_at),mutation==='SELECT 1',mutation);
 }
 } finally {sql.close()}
});
