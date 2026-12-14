import test from "node:test";
import assert from "node:assert/strict";
import {switchRecoveredMembership} from "./recovery-switch.js";
test("switch is disabled by default",async()=>assert.equal(await switchRecoveredMembership({},"u","i"),null));
test("missing or unauthorized recovery cannot switch",async()=>{
 const env={FAMILY_RECOVERY_SWITCH_ENABLED:"true",DB:{prepare(sql){assert.match(sql,/invitation_id=\? AND user_id=\?/);return {bind(i,u){assert.equal(i,"i");assert.equal(u,"u");return {first:async()=>null}}}}}};
 assert.equal(await switchRecoveredMembership(env,"u","i"),null);
});
