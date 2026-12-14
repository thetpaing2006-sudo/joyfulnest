import test from "node:test";
import assert from "node:assert/strict";
import {validateReceiptChain,validateRecoveryBackup} from "./recovery-backup-validation.js";
const row=(cursor,next_cursor,item_count,drive_file_id="file-"+cursor)=>({cursor,next_cursor,item_count,drive_file_id,drive_folder_id:"folder"});
test("empty snapshot needs an explicit terminal receipt",()=>{
 assert.equal(validateReceiptChain([row("",null,0)],0).size,1);
 assert.throws(()=>validateReceiptChain([],0));
});
test("complete multi-page chain",()=>assert.equal(validateReceiptChain([row("a",null,3),row("","a",100)],103).size,2));
test("missing, extra, duplicate, cyclic and mismatched receipts fail closed",()=>{
 for(const rows of [[row("","a",100)],[row("",null,103)],[row("",null,3),row("a",null,0)],[row("","a",100),row("a","a",100)],[row("","a",100),row("a",null,3,"file-")],[row("",null,2)],[row("",null,3),row("",null,3)]])assert.throws(()=>validateReceiptChain(rows,103));
});
test("unverified originals cannot receive backup completion",async()=>{
 await assert.rejects(validateRecoveryBackup({}, {verified_count:1,expected_count:2}),/verification incomplete/);
});

test("switch validation requires readback of every manifest page",async()=>{
 const job={id:"job",source_family_id:"source",verified_count:0,expected_count:0};
 const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>({total:0}),all:async()=>({results:[{...row("",null,0,args[1]),readback_at:args[1]==="albums"?"2026-12-14":null}]})}}}}}};
 await validateRecoveryBackup(env,job);
 await assert.rejects(validateRecoveryBackup(env,job,{requireReadback:true}),/readback incomplete/);
});
