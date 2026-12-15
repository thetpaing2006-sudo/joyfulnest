import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {
 isolateRecoveryDrive,
 processRecoveryDriveIsolation
} from "./recovery-drive-isolation.js";

function fixture(){
 const sql=new DatabaseSync(":memory:");

 sql.exec(`
 PRAGMA foreign_keys=ON;

 CREATE TABLE family_recovery_jobs(
 id TEXT PRIMARY KEY,
 source_family_id TEXT,
 target_family_id TEXT,
 state TEXT,
 switched_at TEXT,
 backup_completed_at TEXT,
 readback_completed_at TEXT,
 metadata_purged_at TEXT,
 updated_at TEXT
 );

 CREATE TABLE family_members(
 family_id TEXT,status TEXT
 );

 CREATE TABLE family_drive_connections(
 family_id TEXT PRIMARY KEY,
 refresh_token_encrypted TEXT NOT NULL,
 updated_at TEXT
 );

 CREATE TABLE family_drive_accounts(
 id TEXT PRIMARY KEY,
 family_id TEXT,
 refresh_token_encrypted TEXT NOT NULL,
 is_active INTEGER,
 updated_at TEXT
 );

 CREATE TABLE family_memory_albums(
 id TEXT PRIMARY KEY,
 drive_account_id TEXT
 REFERENCES family_drive_accounts(id)
 );


 CREATE TABLE invitations(
  id TEXT PRIMARY KEY,
  family_id TEXT,
  accepted_at TEXT,
  revoked_at TEXT
 );

 INSERT INTO invitations VALUES
 ('source-pending','source',NULL,NULL),
 ('source-accepted','source','accepted',NULL),
 ('source-revoked','source',NULL,'old'),
 ('target-pending','target',NULL,NULL);

 CREATE TABLE google_oauth_states(
 family_id TEXT
 );

 INSERT INTO family_recovery_jobs VALUES(
 'j','source','target','verified',
 NULL,'yes','yes',NULL,'now'
 );

 INSERT INTO family_members VALUES
 ('source','removed'),('target','active');

 INSERT INTO family_drive_connections VALUES
 ('source','source-secret','now'),
 ('target','target-secret','now');

 INSERT INTO family_drive_accounts VALUES
 ('a1','source','source-extra',1,'now'),
 ('a2','target','target-extra',1,'now');

 INSERT INTO family_memory_albums VALUES
 ('album1','a1'),('album2','a2');

 INSERT INTO google_oauth_states VALUES
 ('source'),('target');
 `);

 sql.exec(readFileSync(new URL(
 "../email-migrations/012-recovery-drive-isolation.sql",
 import.meta.url
 ),"utf8"));

 const DB={
  prepare(query){
   let args=[];
   return {
    bind(...v){args=v;return this},
    async first(){
     return sql.prepare(query).get(...args);
    },
    async run(){
     return this.execute();
    },
    execute(){
     return {meta:{
      changes:Number(
       sql.prepare(query).run(...args).changes
      )
     }};
    }
   };
  },
  async batch(statements){
   sql.exec("BEGIN");
   try{
    const result=statements.map(s=>s.execute());
    sql.exec("COMMIT");
    return result;
   }catch(e){
    sql.exec("ROLLBACK");
    throw e;
   }
  }
 };

 return {
  sql,
  env:{DB,FAMILY_RECOVERY_ENABLED:"true"}
 };
}

test("Drive isolation disabled by default",async()=>{
 assert.equal(await isolateRecoveryDrive({},"j"),false);
 assert.equal(await processRecoveryDriveIsolation({}),false);
});

test("Drive credentials preserved before switch",async()=>{
 const {sql,env}=fixture();
 try{
  assert.equal(await isolateRecoveryDrive(env,"j"),false);
  assert.equal(sql.prepare(
   "SELECT refresh_token_encrypted AS token FROM family_drive_connections WHERE family_id='source'"
  ).get().token,"source-secret");
 }finally{sql.close()}
});

test("Drive isolation preserves target and album mappings",async()=>{
 const {sql,env}=fixture();
 try{
  sql.exec("UPDATE family_recovery_jobs SET switched_at='yes'");

  assert.equal(await processRecoveryDriveIsolation(env),true);

  const primary=id=>sql.prepare(
   "SELECT * FROM family_drive_connections WHERE family_id=?"
  ).get(id);

  const account=id=>sql.prepare(
   "SELECT * FROM family_drive_accounts WHERE id=?"
  ).get(id);

  assert.equal(primary("source").refresh_token_encrypted,"");
  assert.equal(primary("target").refresh_token_encrypted,"target-secret");

  assert.equal(account("a1").refresh_token_encrypted,"");
  assert.equal(account("a1").is_active,0);

  assert.equal(account("a2").refresh_token_encrypted,"target-extra");
  assert.equal(account("a2").is_active,1);

  assert.equal(sql.prepare(
   "SELECT drive_account_id FROM family_memory_albums WHERE id='album1'"
  ).get().drive_account_id,"a1");

  assert.equal(sql.prepare(
   "SELECT COUNT(*) AS n FROM google_oauth_states WHERE family_id='source'"
  ).get().n,0);

  assert.equal(sql.prepare(
   "SELECT COUNT(*) AS n FROM google_oauth_states WHERE family_id='target'"
  ).get().n,1);

  assert.ok(sql.prepare(
   "SELECT drive_isolated_at FROM family_recovery_jobs"
  ).get().drive_isolated_at);

  assert.equal(await processRecoveryDriveIsolation(env),false);

 }finally{sql.close()}
});

test("Migration blocks credential restoration after switch",async()=>{
 const {sql,env}=fixture();
 try{
  sql.exec("UPDATE family_recovery_jobs SET switched_at='yes'");
  await processRecoveryDriveIsolation(env);

  for(const query of [
   "UPDATE family_drive_connections SET refresh_token_encrypted='new' WHERE family_id='source'",
   "UPDATE family_drive_accounts SET refresh_token_encrypted='new' WHERE id='a1'",
   "UPDATE family_drive_accounts SET is_active=1 WHERE id='a1'",
   "INSERT INTO family_drive_accounts VALUES('a3','source','new',0,'now')",
   "INSERT INTO google_oauth_states VALUES('source')"
  ]){
   assert.throws(()=>sql.exec(query),/Recovered family/);
  }

  sql.exec("UPDATE family_drive_connections SET refresh_token_encrypted='target-new' WHERE family_id='target'");

 }finally{sql.close()}
});

test("Purge blocked until Drive isolation completes",async()=>{
 const {sql,env}=fixture();
 try{
  sql.exec("UPDATE family_recovery_jobs SET switched_at='yes'");

  assert.throws(()=>sql.exec(
   "UPDATE family_recovery_jobs SET metadata_purged_at='yes'"
  ),/Drive isolation incomplete/);

  await processRecoveryDriveIsolation(env);

  sql.exec(
   "UPDATE family_recovery_jobs SET metadata_purged_at='yes'"
  );
 }finally{sql.close()}
});

test("Drive isolation blocked when source membership remains",async()=>{
 const {sql,env}=fixture();
 try{
  sql.exec(`
   UPDATE family_members SET status='active'
   WHERE family_id='source';
   UPDATE family_recovery_jobs SET switched_at='yes';
  `);

  assert.equal(await processRecoveryDriveIsolation(env),false);
  assert.equal(await isolateRecoveryDrive(env,"j"),false);

  assert.equal(sql.prepare(
   "SELECT refresh_token_encrypted AS token FROM family_drive_connections WHERE family_id='source'"
  ).get().token,"source-secret");

 }finally{sql.close()}
});


test("Recovered family cannot restore membership",async()=>{
 const {sql,env}=fixture();
 try{
  sql.exec("UPDATE family_recovery_jobs SET switched_at='yes'");

  assert.throws(()=>sql.exec(
   "UPDATE family_members SET status='active' WHERE family_id='source'"
  ),/Recovered family membership closed/);

  assert.throws(()=>sql.exec(
   "INSERT INTO family_members VALUES('source','active')"
  ),/Recovered family membership closed/);

  assert.throws(()=>sql.exec(
   "INSERT INTO family_members VALUES('source','pending')"
  ),/Recovered family membership closed/);

  sql.exec(
   "INSERT INTO family_members VALUES('target','active')"
  );

  assert.equal(await processRecoveryDriveIsolation(env),true);

 }finally{sql.close()}
});


test("Switch revokes only outstanding source invitations",()=>{
 const {sql}=fixture();
 try{
  sql.exec("UPDATE family_recovery_jobs SET switched_at='yes'");

  const invitation=id=>sql.prepare(
   "SELECT * FROM invitations WHERE id=?"
  ).get(id);

  assert.equal(invitation("source-pending").revoked_at,"yes");
  assert.equal(invitation("source-accepted").revoked_at,null);
  assert.equal(invitation("source-revoked").revoked_at,"old");
  assert.equal(invitation("target-pending").revoked_at,null);

 }finally{sql.close()}
});

test("Failed Drive job does not block the next recovery",async()=>{
 const {sql,env}=fixture();

 try{
  sql.exec(`
   UPDATE family_recovery_jobs
   SET switched_at='2026-01-01'
   WHERE id='j';

   INSERT INTO family_recovery_jobs(
    id,source_family_id,target_family_id,state,
    switched_at,backup_completed_at,
    readback_completed_at,updated_at
   ) VALUES(
    'j2','source2','target2','verified',
    '2026-01-02','yes','yes','now'
   );
  `);

  const originalBatch=env.DB.batch.bind(env.DB);
  let fail=true;

  env.DB.batch=async statements=>{
   if(fail){
    fail=false;
    throw Error("Temporary D1 failure");
   }
   return originalBatch(statements);
  };

  await assert.rejects(
   processRecoveryDriveIsolation(env),
   /Temporary D1 failure/
  );

  assert.equal(
   await processRecoveryDriveIsolation(env),true
  );

  const first=sql.prepare(
   "SELECT * FROM family_recovery_jobs WHERE id='j'"
  ).get();

  const second=sql.prepare(
   "SELECT * FROM family_recovery_jobs WHERE id='j2'"
  ).get();

  assert.equal(first.drive_isolated_at,null);
  assert.ok(first.drive_retry_at);
  assert.ok(second.drive_isolated_at);

  assert.equal(
   await processRecoveryDriveIsolation(env),true
  );

  assert.ok(sql.prepare(
   "SELECT drive_isolated_at FROM family_recovery_jobs WHERE id='j'"
  ).get().drive_isolated_at);

  assert.equal(
   await processRecoveryDriveIsolation(env),false
  );

 }finally{sql.close()}
});
