import test from 'node:test';
import assert from 'node:assert/strict';
import { moderateImageOpenAI, MODERATION_REQUEST_TIMEOUT_MS } from './openai-moderation.mjs';

const url = 'data:image/jpeg;base64,/9j/4AA=';
const categories = () => ({sexual:false,'sexual/minors':false,'self-harm':false,'self-harm/intent':false,'self-harm/instructions':false,violence:false,'violence/graphic':false});
const category_scores = () => Object.fromEntries(Object.keys(categories()).map(k=>[k,0.001]));
const category_applied_input_types = () => ({sexual:['image'],'sexual/minors':['image'],'self-harm':['image'],'self-harm/intent':['image'],'self-harm/instructions':['image'],violence:['image'],'violence/graphic':['image']});
const clean = () => ({results:[{flagged:false,categories:categories(),category_scores:category_scores(),category_applied_input_types:category_applied_input_types()}]});
const fake = (body, ok=true) => async (endpoint, init) => {
  assert.equal(endpoint, 'https://api.openai.com/v1/moderations');
  assert.equal(init.method, 'POST');
  assert.equal(init.signal instanceof AbortSignal, true);
  assert.equal(MODERATION_REQUEST_TIMEOUT_MS, 8000);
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
test('OpenAI scores are not mapped to the former provider threshold',async()=>{
  const body=clean();body.results[0].category_scores.sexual=0.82;
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).status,'approved');
});
test('provider errors, malformed payloads, and missing key fail closed',async()=>{
  assert.equal((await moderateImageOpenAI('test-secret',url,fake({},false))).status,'unavailable');
  assert.equal((await moderateImageOpenAI('test-secret',url,fake({results:[{flagged:false,categories:{},category_scores:{}}]}))).status,'unavailable');
  assert.equal((await moderateImageOpenAI('',url,fake(clean()))).status,'unavailable');
  assert.equal((await moderateImageOpenAI('test-secret','not-an-image',fake(clean()))).status,'unavailable');
});

test('every image-applicable category and score is required and validated',async()=>{
  const body=clean();delete body.results[0].categories['sexual/minors'];
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).status,'unavailable');
  for(const category of ['sexual','self-harm','self-harm/intent','self-harm/instructions','violence','violence/graphic']){
    const missing=clean();delete missing.results[0].categories[category];
    assert.equal((await moderateImageOpenAI('test-secret',url,fake(missing))).status,'unavailable',category+' missing flag');
    const invalid=clean();invalid.results[0].category_scores[category]=NaN;
    assert.equal((await moderateImageOpenAI('test-secret',url,fake(invalid))).status,'unavailable',category+' invalid score');
    const notApplied=clean();notApplied.results[0].category_applied_input_types[category]=[];
    assert.equal((await moderateImageOpenAI('test-secret',url,fake(notApplied))).status,'unavailable',category+' not applied');
  }
});
test('text-only child-protection category never clears an image as safe',async()=>{
  const body=clean();
  body.results[0].category_applied_input_types['sexual/minors']=[];
  assert.deepEqual(await moderateImageOpenAI('test-secret',url,fake(body)),{approved:false,status:'review',reason:'child-protection-review'});
  body.results[0].category_applied_input_types['sexual/minors']=['image'];
  body.results[0].categories['sexual/minors']=true;
  assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).reason,'child-protection');
});
test('each image-applicable flagged category maps to a sanitized reason',async()=>{
  const expected={sexual:'sexual-content','violence/graphic':'graphic-violence','self-harm':'unsafe-content','self-harm/intent':'unsafe-content','self-harm/instructions':'unsafe-content',violence:'unsafe-content'};
  for(const [category,reason] of Object.entries(expected)){
    const body=clean();body.results[0].categories[category]=true;
    assert.equal((await moderateImageOpenAI('test-secret',url,fake(body))).reason,reason);
  }
});
test('fetch abort and provider exceptions fail closed without leaking details',async()=>{
  const secretError=new Error('provider response included secret test-secret');
  const result=await moderateImageOpenAI('test-secret',url,async(_endpoint,init)=>{assert.equal(init.signal instanceof AbortSignal,true);throw secretError;});
  assert.deepEqual(result,{approved:false,status:'unavailable',reason:'moderation-unavailable'});
});
test('bounded request timeout aborts a stalled provider fetch and returns sanitized unavailable',async()=>{
  const original=Object.getOwnPropertyDescriptor(AbortSignal,'timeout');
  Object.defineProperty(AbortSignal,'timeout',{configurable:true,value:ms=>{
    assert.equal(ms,MODERATION_REQUEST_TIMEOUT_MS);const controller=new AbortController();setImmediate(()=>controller.abort());return controller.signal;
  }});
  try{
    const result=await moderateImageOpenAI('test-secret',url,(_endpoint,init)=>new Promise((_resolve,reject)=>
      init.signal.addEventListener('abort',()=>reject(Error('timeout details test-secret')),{once:true})
    ));
    assert.deepEqual(result,{approved:false,status:'unavailable',reason:'moderation-unavailable'});
  }finally{Object.defineProperty(AbortSignal,'timeout',original);}
});
