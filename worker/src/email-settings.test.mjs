import test from "node:test";
import assert from "node:assert/strict";
import {validateEmailSettings} from "./email-settings.js";
import {DEFAULT_EMAIL_LIMITS} from "./email-quota.js";
import {submitEmail} from "./email-gateway.js";
test("legacy settings retain default quota",()=>assert.deepEqual(validateEmailSettings({}).limits,DEFAULT_EMAIL_LIMITS));
test("lower and zero quotas persist",()=>assert.deepEqual(validateEmailSettings({limits:{brevo:{daily:0,monthly:0,reserve:0}}}).limits.brevo,{daily:0,monthly:0,reserve:0}));
test("quota ceilings and reserve enforced",()=>{for(const cfg of [{daily:301,monthly:9000,reserve:30},{daily:10,monthly:5,reserve:6},{daily:10,monthly:100,reserve:11},{daily:1.5,monthly:100,reserve:0}])assert.throws(()=>validateEmailSettings({limits:{brevo:cfg}}));});
test("ambiguous provider response never permits failover",async()=>{const env={BREVO_API_KEY:"test"},msg={type:"invitation",to:"test@example.com",subject:"Test",html:"Test",text:"Test"};for(const status of [500,503])assert.equal((await submitEmail(env,"brevo",msg,async()=>new Response("",{status}))).state,"unknown");assert.equal((await submitEmail(env,"brevo",msg,async()=>{throw Error("timeout")})).state,"unknown");assert.equal((await submitEmail(env,"brevo",msg,async()=>new Response("",{status:429}))).state,"unavailable");});
