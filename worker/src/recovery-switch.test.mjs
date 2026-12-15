import test from "node:test";
import assert from "node:assert/strict";
import {switchRecoveredMembership} from "./recovery-switch.js";
test("switch is disabled by default",async()=>assert.equal(await switchRecoveredMembership({},"u","i"),null));
test("missing or unauthorized recovery cannot switch",async()=>{
 const env={FAMILY_RECOVERY_SWITCH_ENABLED:"true",DB:{prepare(sql){assert.match(sql,/invitation_id=\? AND user_id=\?/);return {bind(i,u){assert.equal(i,"i");assert.equal(u,"u");return {first:async()=>null}}}}}};
 assert.equal(await switchRecoveredMembership(env,"u","i"),null);
});

test("switch rejects a replaced job or mismatched source family",async()=>{
 const job={id:"new-job",source_family_id:"source"};
 let reads=0;

 const env={
  FAMILY_RECOVERY_SWITCH_ENABLED:"true",
  DB:{prepare(sql){
   reads++;
   assert.equal(reads,1,"Must stop before backup validation");
   return {bind(){return {
    first:async()=>job
   }}};
  }}
 };

 for(const options of [
  {jobId:"old-job",sourceFamilyId:"source"},
  {jobId:"new-job",sourceFamilyId:"wrong-family"},
  {sourceFamilyId:"source"},
  {jobId:"new-job"}
 ]){
  reads=0;
  assert.equal(
   await switchRecoveredMembership(env,"u","i",options),
   null
  );
  assert.equal(reads,1);
 }
});

// JN-REC-006.1 metadata regression

function switchFixture(metadata, committed = true) {
 const now = "2026-12-15T08:00:00.000Z";
 const job = {
  id: "job",
  source_family_id: "source",
  target_family_id: "target",
  verified_count: 0,
  expected_count: 0,
  backup_completed_at: now,
  readback_completed_at: now
 };

 let updates = 0;
 let checks = 0;

 const env = {
  FAMILY_RECOVERY_SWITCH_ENABLED: "true",
  DB: {
   prepare(sql) {
    return {
     bind(...args) {
      return {
       async first() {
        if (sql.startsWith("SELECT * FROM family_recovery_jobs"))
         return job;

        if (sql.startsWith("SELECT COUNT(*)"))
         return {total: 0};

        if (sql.includes("SELECT j.target_family_id AS familyId")) {
         checks++;
         assert.equal(updates, 1);
         assert.deepEqual(args, ["job","u","i","source",now]);
         return committed ? {familyId:"target"} : null;
        }

        throw new Error("Unexpected read: " + sql);
       },

       async all() {
        assert.match(sql, /family_recovery_manifest_pages/);
        return {
         results: [{
          cursor: "",
          next_cursor: null,
          drive_file_id: "manifest-" + args[1],
          drive_folder_id: "folder",
          item_count: 0,
          readback_at: now
         }]
        };
       },

       async run() {
        assert.match(sql, /UPDATE family_recovery_jobs/);
        updates++;
        return metadata;
       }
      };
     }
    };
   }
  }
 };

 return {
  env,
  options: {
   jobId: "job",
   sourceFamilyId: "source",
   clock: () => new Date(now)
  },
  counts: () => ({updates, checks})
 };
}

for (const changes of [0, 1, 2, 10, undefined]) {
 test("committed switch succeeds with D1 changes=" + changes, async () => {
  const f = switchFixture({meta:{changes}});

  assert.deepEqual(
   await switchRecoveredMembership(f.env,"u","i",f.options),
   {familyId:"target"}
  );

  assert.deepEqual(f.counts(), {updates:1,checks:1});
 });
}

test("committed switch succeeds without D1 meta", async () => {
 const f = switchFixture({});

 assert.deepEqual(
  await switchRecoveredMembership(f.env,"u","i",f.options),
  {familyId:"target"}
 );
});

test("D1 changes=1 cannot override failed postcondition", async () => {
 const f = switchFixture({meta:{changes:1}},false);

 assert.equal(
  await switchRecoveredMembership(f.env,"u","i",f.options),
  null
 );

 assert.deepEqual(f.counts(), {updates:1,checks:1});
});
