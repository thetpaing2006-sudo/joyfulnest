import test from "node:test";
import assert from "node:assert/strict";
import {processRecoveryD1Cleanup} from "./recovery-d1-cleanup.js";
test("cleanup disabled by default",async()=>assert.equal(await processRecoveryD1Cleanup({}),false));
test("no switched job means no write",async()=>{
 const DB={prepare(sql){assert.match(sql,/^SELECT/);assert.match(sql,/switched_at IS NOT NULL/);return {first:async()=>null}}};
 assert.equal(await processRecoveryD1Cleanup({DB,FAMILY_RECOVERY_CLEANUP_ENABLED:"true"}),false);
});

test("cleanup rechecks backup, readback and pending deletes at write time",async()=>{
 const DB={prepare(sql){assert.match(sql,/backup_completed_at IS NOT NULL/);assert.match(sql,/readback_completed_at IS NOT NULL/);assert.match(sql,/NOT EXISTS\(SELECT 1 FROM memory_delete_jobs/);return sql.startsWith("SELECT")?{first:async()=>({id:"job"})}:{bind:()=>({run:async()=>({meta:{changes:0}})})}}};
 assert.equal(await processRecoveryD1Cleanup({DB,FAMILY_RECOVERY_CLEANUP_ENABLED:"true"}),false);
});
