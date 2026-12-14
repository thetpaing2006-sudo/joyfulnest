import test from "node:test";
import assert from "node:assert/strict";
import {processRecoveryBackup} from "./recovery-backup.js";
test("fifth backup failure blocks job and releases lease",async()=>{
 const job={id:"j",invitation_id:"i",user_id:"u",source_family_id:"s",target_family_id:"t",backup_kind:"albums",backup_cursor:"",failed_count:4};
 let finish;
 const DB={prepare(sql){return {bind(...args){return {first:async()=>sql.includes("SELECT *")?job:{ok:1},run:async()=>{if(sql.includes("SET backup_kind"))finish=args;return {meta:{changes:1}};}};}};}};
 await processRecoveryBackup({DB},{clock:()=>new Date("2026-01-01T00:00:00Z"),checkpoint:async()=>{throw Error("unavailable");}});
 assert.equal(finish[3],null);assert.equal(finish[4],5);assert.equal(finish[5],"blocked");
});
