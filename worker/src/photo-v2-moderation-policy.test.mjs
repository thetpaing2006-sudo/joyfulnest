import test from 'node:test';
import assert from 'node:assert/strict';

import {
 buildModerationInput,
 evaluateModeration,
 moderatePhotoV2
} from './photo-v2-moderation-policy.mjs';

const safe=()=>({
 choice:'safe',
 confidence:0.95,
 probabilities:{
  safe:0.96,
  unsafe:0.01,
  manual_review:0.03
 }
});

const fixture=()=>({
 answers:{
  sexual_safety:safe(),
  violence_safety:safe(),
  child_safety:safe()
 }
});

test('all three safe decisions approve',()=>{
 assert.equal(evaluateModeration(fixture()).approved,true);
});

for(const [key,reason] of [
 ['sexual_safety','sexual-content'],
 ['violence_safety','graphic-violence'],
 ['child_safety','child-protection']
]){
 test(key+' blocks unsafe content',()=>{
  const v=fixture();
  v.answers[key].choice='unsafe';
  const r=evaluateModeration(v);
  assert.equal(r.approved,false);
  assert.equal(r.reason,reason);
 });
}

test('uncertain content requires review',()=>{
 const v=fixture();
 v.answers.child_safety.choice='manual_review';
 assert.equal(evaluateModeration(v).status,'review');
});

test('missing answer fails closed',()=>{
 const v=fixture();
 delete v.answers.child_safety;
 assert.equal(evaluateModeration(v).approved,false);
});

test('malformed score fails closed',()=>{
 const v=fixture();
 v.answers.sexual_safety.confidence=NaN;
 assert.equal(evaluateModeration(v).approved,false);
});

test('existing confidence threshold preserved',()=>{
 const v=fixture();
 v.answers.sexual_safety.confidence=0.817;
 assert.equal(evaluateModeration(v).status,'review');
});

test('unsafe takes priority over review',()=>{
 const v=fixture();
 v.answers.sexual_safety.choice='manual_review';
 v.answers.child_safety.choice='unsafe';
 assert.equal(evaluateModeration(v).status,'blocked');
});

const dataUrl='data:image/jpeg;base64,/9j/4AA=';
const cleanProviderResponse=()=>({results:[{flagged:false,categories:{sexual:false,'sexual/minors':false,'self-harm':false,'self-harm/intent':false,'self-harm/instructions':false,violence:false,'violence/graphic':false},category_scores:{sexual:0.01,'sexual/minors':0.01,'self-harm':0.01,'self-harm/intent':0.01,'self-harm/instructions':0.01,violence:0.01,'violence/graphic':0.01},category_applied_input_types:{sexual:['image'],'sexual/minors':['image'],'self-harm':['image'],'self-harm/intent':['image'],'self-harm/instructions':['image'],violence:['image'],'violence/graphic':['image']}}]});
const fakeFetch=(payload)=>async(url,init)=>{
 assert.equal(url,'https://api.openai.com/v1/moderations');
 assert.equal(JSON.parse(init.body).model,'omni-moderation-latest');
 return {ok:true,json:async()=>payload};
};
test('provider failure fails closed',async()=>{
 const r=await moderatePhotoV2('test-key',dataUrl,{fetcher:async()=>{throw Error('offline')}});
 assert.equal(r.status,'unavailable');
});
test('one OpenAI Moderation request for a photo',async()=>{
 let calls=0;
 const r=await moderatePhotoV2('test-key',dataUrl,{fetcher:async(...args)=>{calls++;return fakeFetch(cleanProviderResponse())(...args)}});
 assert.equal(calls,1);
 assert.equal(r.approved,true);
});

test('input contains all protection categories',()=>{
 assert.equal(
  Object.keys(buildModerationInput('fixture').questions).length,
  3
 );
});
