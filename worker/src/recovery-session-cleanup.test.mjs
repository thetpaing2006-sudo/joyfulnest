import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";

import {
 cleanupRecoverySessions,
 processRecoverySessionRetry
} from "./recovery-session-cleanup.js";

function fixture(t) {
 const sqlite = new DatabaseSync(":memory:");
 t.after(() => sqlite.close());

 sqlite.exec(`
  CREATE TABLE family_recovery_jobs (
   id TEXT PRIMARY KEY,
   user_id TEXT,
   source_family_id TEXT,
   target_family_id TEXT,
   state TEXT,
   switched_at TEXT,
   backup_completed_at TEXT,
   readback_completed_at TEXT
  );

  CREATE TABLE family_members (
   family_id TEXT,
   user_id TEXT,
   status TEXT
  );

  CREATE TABLE sessions (
   id TEXT PRIMARY KEY,
   user_id TEXT,
   family_id TEXT
  );

  INSERT INTO family_recovery_jobs VALUES
   ('legacy','old-user','old-family','target',
    'verified','2026-12-14','done','done');
 `);

 sqlite.exec(readFileSync(
  new URL(
   "../email-migrations/013-recovery-session-cleanup.sql",
   import.meta.url
  ), "utf8"
 ));

 sqlite.exec(`
  INSERT INTO family_recovery_jobs
   (id,user_id,source_family_id,target_family_id,
    state,backup_completed_at,readback_completed_at)
  VALUES
   ('job','u','source','target','verified','done','done');

  INSERT INTO family_members VALUES
   ('source','u','removed'),
   ('target','u','active');

  INSERT INTO sessions VALUES
   ('source-session','u','source'),
   ('target-session','u','target'),
   ('other-session','other','source'),
   ('legacy-session','old-user','old-family');

  UPDATE family_recovery_jobs
  SET switched_at='2026-12-15'
  WHERE id='job';
 `);

 let failDelete = false;

 const env = {
  FAMILY_RECOVERY_ENABLED: "true",
  FAMILY_RECOVERY_CLEANUP_ENABLED: "false",
  FAMILY_RECOVERY_PURGE_ENABLED: "false",

  DB: {
   prepare(sql) {
    const bind = (...args) => ({
     first: async () =>
      sqlite.prepare(sql).get(...args) || null,

     run: async () => {
      if (failDelete && /DELETE FROM sessions/.test(sql))
       throw new Error("Simulated D1 failure");

      const result = sqlite.prepare(sql).run(...args);
      return {meta:{changes:Number(result.changes)}};
     }
    });

    return {...bind(),bind};
   }
  }
 };

 return {
  env,
  sqlite,
  fail(value) {failDelete = value;},

  sessions() {
   return sqlite.prepare(
    "SELECT id FROM sessions ORDER BY id"
   ).all().map(row => row.id);
  },

  job(id="job") {
   return sqlite.prepare(
    "SELECT * FROM family_recovery_jobs WHERE id=?"
   ).get(id);
  }
 };
}

test("migration marks future switches only", t => {
 const f = fixture(t);

 assert.equal(f.job().session_cleanup_required,1);
 assert.equal(f.job("legacy").session_cleanup_required,0);
});

test("cleanup removes only intended source session", async t => {
 const f = fixture(t);

 assert.equal(
  await cleanupRecoverySessions(f.env,"job"),true
 );

 assert.deepEqual(f.sessions(),[
  "legacy-session","other-session","target-session"
 ]);

 assert.ok(f.job().session_cleaned_at);
});

test("failed deletion remains eligible for retry", async t => {
 const f = fixture(t);

 f.fail(true);

 await assert.rejects(
  cleanupRecoverySessions(f.env,"job"),
  /Simulated D1 failure/
 );

 assert.equal(f.job().session_cleaned_at,null);
 assert.ok(f.job().session_retry_at);
 assert.ok(f.sessions().includes("source-session"));

 f.fail(false);

 assert.equal(
  await processRecoverySessionRetry(f.env),true
 );

 assert.ok(!f.sessions().includes("source-session"));
 assert.ok(f.sessions().includes("target-session"));
 assert.ok(f.job().session_cleaned_at);
});

test("completed cleanup is not repeated", async t => {
 const f = fixture(t);

 await cleanupRecoverySessions(f.env,"job");

 assert.equal(
  await processRecoverySessionRetry(f.env),false
 );
});

test("previously migrated family remains untouched", async t => {
 const f = fixture(t);

 assert.equal(
  await cleanupRecoverySessions(f.env,"legacy"),false
 );

 assert.ok(f.sessions().includes("legacy-session"));
});

test("active source membership blocks cleanup", async t => {
 const f = fixture(t);

 f.sqlite.exec(`
  UPDATE family_members
  SET status='active'
  WHERE family_id='source'
 `);

 assert.equal(
  await cleanupRecoverySessions(f.env,"job"),false
 );

 assert.ok(f.sessions().includes("source-session"));
 assert.equal(f.job().session_cleaned_at,null);
});

test("disabled recovery blocks cleanup", async t => {
 const f = fixture(t);
 f.env.FAMILY_RECOVERY_ENABLED="false";

 assert.equal(
  await processRecoverySessionRetry(f.env),false
 );

 assert.ok(f.sessions().includes("source-session"));
});

test("incomplete readback blocks cleanup", async t => {
 const f = fixture(t);

 f.sqlite.exec(`
  UPDATE family_recovery_jobs
  SET readback_completed_at=NULL
  WHERE id='job'
 `);

 assert.equal(
  await processRecoverySessionRetry(f.env),false
 );

 assert.ok(f.sessions().includes("source-session"));
});
