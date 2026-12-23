import test from 'node:test';
import assert from 'node:assert/strict';
import { moderateImageOpenAI } from './openai-moderation.mjs';

const url = 'data:image/jpeg;base64,/9j/4AA=';
const clean = () => ({results:[{flagged:false,categories:{sexual:false,'sexual/minors':false,'violence/graphic':false},category_scores:{sexual:0.01,'sexual/minors':0.001,'violence/graphic':0.02}}]});
const fake = (body, ok=true) => async (endpoint, init) => {
  assert.equal(endpoint, 'https://api.openai.com/v1/moderations');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, 'Bearer test-secret');
  const payload=JSON.parse(init.body);
  assert.equal(payload.model, 'omni-moderation-latest');
  assert.equal(payload.input[0].image_url.url, url);
  return {ok,json:async()=>body};
};

test('routes image review to OpenAI and approves well-formed low-risk result',async()=>{
  assert.deepEqual(await moderateImageOpenAI('test-secret',url,fake(clean())),{approved:true,status:'approved',reason:null});
});
test('provider flagged result is blocked',async()=>{
  const body=clean();body.results[0].flagged=true;
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).status,'blocked');
});
test('borderline score goes to manual review without threshold relaxation',async()=>{
  const body=clean();body.results[0].category_scores.sexual=0.82;
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).status,'review');
});
test('provider errors, malformed payloads, and missing key fail closed',async()=>{
  assert.equal((await moderateImageOpenAI('test-secret',url,fake({},false))).status,'unavailable');
  assert.equal((await moderateImageOpenAI('test-secret',url,fake({results:[{flagged:false,categories:{},category_scores:{}}]}))).status,'unavailable');
  assert.equal((await moderateImageOpenAI('',url,fake(clean()))).status,'unavailable');
  assert.equal((await moderateImageOpenAI('test-secret','not-an-image',fake(clean()))).status,'unavailable');
});

test('malformed category booleans fail closed',async()=>{
  const body=clean();delete body.results[0].categories['sexual/minors'];
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).status,'unavailable');
});
test('configured UAT safe threshold is honored as a review boundary',async()=>{
  const body=clean();body.results[0].category_scores.sexual=0.35;
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body),{policyMode:'uat_family',minSafeProbability:0.65})).status,'review');
  body.results[0].category_scores.sexual=0.34;
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body),{policyMode:'uat_family',minSafeProbability:0.65})).status,'approved');
});
