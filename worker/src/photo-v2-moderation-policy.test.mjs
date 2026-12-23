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

test('provider failure fails closed',async()=>{
 const r=await moderatePhotoV2({
  run:async()=>{throw Error('offline')}
 },'fixture');
 assert.equal(r.status,'unavailable');
});

test('single request with three questions',async()=>{
 let calls=0;
 const r=await moderatePhotoV2({
  run:async(model,input)=>{
   calls++;
   assert.equal(Object.keys(input.questions).length,3);
   return fixture();
  }
 },'fixture');
 assert.equal(calls,1);
 assert.equal(r.approved,true);
});

test('input contains all protection categories',()=>{
 assert.equal(
  Object.keys(buildModerationInput('fixture').questions).length,
  3
 );
});
