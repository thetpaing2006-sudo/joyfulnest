import test from "node:test";
import assert from "node:assert/strict";
import {sameManifest} from "./recovery-readback.js";
import {processRecoveryExternalCleanup} from "./recovery-external-cleanup.js";
test("manifest comparison ignores object key order",()=>assert.equal(sameManifest({a:1,b:2},{b:2,a:1}),true));
test("changed metadata and array order fail",()=>{assert.equal(sameManifest({a:1},{a:2}),false);assert.equal(sameManifest([1,2],[2,1]),false)});
test("external cleanup disabled by default",async()=>await processRecoveryExternalCleanup({}));
