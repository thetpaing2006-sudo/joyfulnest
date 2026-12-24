import test from 'node:test';
import assert from 'node:assert/strict';

import {
 parseModerationRejection
} from '../assets/js/v8/photo-moderation-warning.mjs';

const base={
 code:'photo-owner-review-unavailable',
 photoIndex:0,
 reason:'uncertain-content',
 draftUnlockAllowed:true
};

test('MOD-004E preserves exact review request ID',()=>{
 const result=parseModerationRejection({
  ...base,ownerReviewRequestId:'or-review-1'
 },1);

 assert.equal(result.ownerReviewRequestId,'or-review-1');
 assert.equal(result.moderationStatus,'review');
 assert.equal(result.draftUnlockAllowed,false);
});

test('MOD-004E malformed review ID cannot unlock draft',()=>{
 for(const value of [
  '',null,123,'../review','a/b','x'.repeat(129)
 ]){
  const result=parseModerationRejection({
   ...base,ownerReviewRequestId:value
  },1);

  assert.equal(result.ownerReviewRequestId,undefined);
  assert.equal(result.draftUnlockAllowed,false);
 }
});

test('MOD-004E existing no-review rejection contract preserved',()=>{
 const result=parseModerationRejection(base,1);

 assert.equal(result.ownerReviewRequestId,undefined);
 assert.equal(result.draftUnlockAllowed,true);
});

test('MOD-004E blocked verdict cannot carry approval identity',()=>{
 const result=parseModerationRejection({
  ...base,
  code:'photo-moderation-rejected',
  ownerReviewRequestId:'or-review-1'
 },1);

 assert.equal(result.moderationStatus,'blocked');
 assert.equal(result.ownerReviewRequestId,undefined);
 assert.equal(result.draftUnlockAllowed,false);
});

test('MOD-004E invalid photo index fails closed',()=>{
 for(const photoIndex of [-1,1,1.5,null]){
  assert.equal(parseModerationRejection({
   ...base,photoIndex,
   ownerReviewRequestId:'or-review-1'
  },1),null);
 }
});

import {
 createV2Publication
} from '../assets/js/v8/photo-ui-v2.local.mjs';

function reviewPublicationFixture(destination='living'){
 let identity='owner1:family1';
 let approved=false;
 let ids=0;
 let disposed=false;

 const calls=[];

 const item={
  id:'photo1',
  caption:'Original caption',
  result:{
   productionReady:false,
   status:'candidate',
   privateAssets:{
    sourceHash:'a'.repeat(64),
    archive:new Blob(['archive'],{type:'image/jpeg'}),
    supplement:null
   },
   cacheCandidates:{
    viewer:new Blob(['viewer'],{type:'image/webp'}),
    thumbnail:new Blob(['thumbnail'],{type:'image/webp'})
   }
  }
 };

 const draft={
  destination,
  albumId:destination==='memory'?'album1':null,
  audience:'family',
  items:[item],
  body:destination==='living'?'Original family post':''
 };

 const client={
  async publish(input,body){
   calls.push({input,body});

   if(!approved){
    throw Object.assign(Error('review-pending'),{
     code:'photo-owner-review-unavailable',
     photoIndex:0,
     reason:'uncertain-content',
     ownerReviewRequestId:'or-review-1',
     draftUnlockAllowed:true
    });
   }

   return {
    photoIds:['published-photo1'],
    postId:destination==='living'?'published-post1':null
   };
  },

  dispose(){disposed=true;}
 };

 const publication=createV2Publication({
  client,
  identity:()=>identity,
  newId:()=>`request-${++ids}`
 });

 return {
  publication,draft,calls,
  approve(){approved=true;},
  changeIdentity(){identity='owner2:family2';},
  idCount:()=>ids,
  isDisposed:()=>disposed
 };
}

for(const destination of ['living','memory']){

 test(`MOD-004E ${destination}: pending review preserves locked draft`,async()=>{
  const f=reviewPublicationFixture(destination);

  await assert.rejects(
   ()=>f.publication.publish(f.draft),
   e=>e.ownerReviewRequestId==='or-review-1'
  );

  assert.equal(f.publication.locked,true);
  assert.equal(f.idCount(),1);
  assert.equal(f.calls.length,1);

  f.publication.dispose();
 });

 test(`MOD-004E ${destination}: repeated pending retry preserves exact payload`,async()=>{
  const f=reviewPublicationFixture(destination);

  await assert.rejects(()=>f.publication.publish(f.draft));
  await assert.rejects(()=>f.publication.publish(f.draft));

  assert.equal(f.calls.length,2);
  assert.equal(f.idCount(),1);
  assert.strictEqual(f.calls[0].input,f.calls[1].input);
  assert.equal(f.calls[0].body,f.calls[1].body);
  assert.equal(f.publication.locked,true);

  f.publication.dispose();
 });

 test(`MOD-004E ${destination}: approval retries original payload`,async()=>{
  const f=reviewPublicationFixture(destination);

  await assert.rejects(()=>f.publication.publish(f.draft));

  const original=f.calls[0];

  f.approve();

  const result=await f.publication.publish(f.draft);

  assert.deepEqual(result.photoIds,['published-photo1']);
  assert.equal(f.calls.length,2);
  assert.equal(f.idCount(),1);
  assert.strictEqual(f.calls[1].input,original.input);
  assert.equal(f.calls[1].body,original.body);
  assert.equal(f.calls[1].input.photos[0].caption,'Original caption');

  f.publication.dispose();

  assert.equal(f.publication.locked,false);
  assert.equal(f.isDisposed(),true);
 });

 test(`MOD-004E ${destination}: changed draft rejected before transport`,async()=>{
  const f=reviewPublicationFixture(destination);

  await assert.rejects(()=>f.publication.publish(f.draft));

  const original=f.draft.items[0];

  const changed=[
   {...f.draft,body:'Changed body'},
   {...f.draft,audience:'guests'},
   {...f.draft,albumId:'another-album'},
   {...f.draft,items:[]},
   {...f.draft,items:[{...original,caption:'Changed caption'}]},
   {...f.draft,items:[{...original,id:'different-photo'}]},
   {...f.draft,items:[{
    ...original,
    result:{
     ...original.result,
     privateAssets:{
      ...original.result.privateAssets,
      sourceHash:'b'.repeat(64)
     }
    }
   }]}
  ];

  for(const draft of changed){
   await assert.rejects(
    ()=>f.publication.publish(draft),
    /photo-v2-body-changed/
   );
  }

  assert.equal(f.calls.length,1);
  assert.equal(f.idCount(),1);
  assert.equal(f.publication.locked,true);

  f.publication.dispose();
 });

 test(`MOD-004E ${destination}: session change prevents approved retry`,async()=>{
  const f=reviewPublicationFixture(destination);

  await assert.rejects(()=>f.publication.publish(f.draft));

  f.approve();
  f.changeIdentity();

  await assert.rejects(
   ()=>f.publication.publish(f.draft),
   /photo-v2-session-changed/
  );

  assert.equal(f.calls.length,1);

  f.publication.dispose();
 });

}


test('MOD-005B actual backend pending code preserves review identity',()=>{
 const result=parseModerationRejection({
  ...base,
  code:'photo-owner-review-pending',
  ownerReviewRequestId:'or-review-1'
 },1);

 assert.equal(result.code,'photo-owner-review-pending');
 assert.equal(result.ownerReviewRequestId,'or-review-1');
 assert.equal(result.moderationStatus,'review');
 assert.equal(result.draftUnlockAllowed,false);
});

test('MOD-005B pending code never permits draft unlock',()=>{
 for(const extra of [
  {},
  {ownerReviewRequestId:null},
  {ownerReviewRequestId:'invalid/id'},
  {ownerReviewRequestId:'or-review-1'}
 ]){
  const result=parseModerationRejection({
   ...base,
   code:'photo-owner-review-pending',
   draftUnlockAllowed:true,
   ...extra
  },1);

  assert.equal(result.draftUnlockAllowed,false);
 }
});
