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
