import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhotoV2CapabilityGate,shouldUseProductionMemoryV2} from '../assets/js/v8/photo-ui-v2.production.mjs';
import {createProductionPhotoGalleryClient,createLocalPhotoGalleryClient} from '../assets/js/v8/photo-gallery-v2-client.local.mjs';
import {createV2Publication} from '../assets/js/v8/photo-ui-v2.local.mjs';
import {parseModerationRejection,moderationWarningText} from '../assets/js/v8/photo-moderation-warning.mjs';
const origin='https://joyfulnest.life',identity=()=>JSON.stringify(['u','f','owner']);
const cap=(o={})=>({earlyAccess:true,productionReady:false,reads:true,livingUpload:true,memoryUpload:true,save:true,...o});
const jpeg=new File(['jpeg'],'test.jpg',{type:'image/jpeg'}),video=new File(['video'],'test.mp4',{type:'video/mp4'}),draft=(file=jpeg,caption='',story='')=>({file,caption,story});
test('08H885 production gate ignores fixture flag, foreign origin and guest; default denied on non-success',async()=>{
 let calls=0;const request=async()=>{calls++;return new Response('{}',{status:404});};
 for(const o of ['https://photo-v2.fixture.test','https://other.test']){
  assert.equal((await createPhotoV2CapabilityGate({origin:o,identity,request}).capability()).reads,false);
 }
 assert.equal((await createPhotoV2CapabilityGate({origin,identity:()=>JSON.stringify(['u','f','guest']),request}).capability()).reads,false);
 assert.equal(calls,0);
 const gate=createPhotoV2CapabilityGate({origin,identity,request});assert.equal((await gate.capability()).reads,false);assert.equal(calls,1);
 assert.throws(()=>createLocalPhotoGalleryClient({enabled:true,origin,identity,request}),/disabled/);
});
test('08H885 capability validates exact server receipt, coalesces same session, album-specific write checks',async()=>{
 const calls=[];const gate=createPhotoV2CapabilityGate({origin,identity,request:async(url,opts)=>{
  calls.push(url);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
  return Response.json(cap({memoryUpload:url.includes('albumId=album1')}));
 }});
 const [a,b]=await Promise.all([gate.capability(),gate.capability()]);assert.deepEqual(a,b);assert.equal(calls.length,1);
 assert.equal(await gate.authorize('publish',{destination:'living'}),true);
 assert.equal(await gate.authorize('publish',{destination:'memory',albumId:'album1'}),true);
 assert.equal(await gate.authorize('publish',{destination:'memory',albumId:'album2'}),false);
 assert.equal(calls.length,3);
 const bad=createPhotoV2CapabilityGate({origin,identity,request:async()=>Response.json({...cap(),earlyAccess:false})});
 assert.equal((await bad.capability()).reads,false);
});
test('08H885 stale capability response cannot enable another family or session',async()=>{
 let who=identity(),finish;const gate=createPhotoV2CapabilityGate({origin,identity:()=>who,request:()=>new Promise(r=>finish=r)});
 const first=gate.capability();who=JSON.stringify(['u','other','owner']);gate.invalidate();finish(Response.json(cap()));
 assert.equal((await first).reads,false);
});
test('08H885 Memory V2 chosen only before eligible JPEG existing-album batch; ambiguous attempt never downgrades',()=>{
 const options={capability:{memoryUpload:true},albumId:'album1',drafts:[draft()]};
 assert.equal(shouldUseProductionMemoryV2(options),true);
 for(const changed of [{albumId:null},{capability:{memoryUpload:false}},{drafts:[draft(video)]},{drafts:[draft(),draft(video)]},{drafts:[draft(jpeg,'','story')]},{drafts:[draft(jpeg,'x'.repeat(301))]},{drafts:Array(10).fill(draft())}]){
  assert.equal(shouldUseProductionMemoryV2({...options,...changed}),false);
  assert.equal(shouldUseProductionMemoryV2({...options,...changed,locked:true}),true);
 }
});
test('08H885 production client rejects unauthorized action and fixture-style receipt',async()=>{
 let calls=0;const c=createProductionPhotoGalleryClient({origin,identity,authorize:async()=>false,request:async()=>{calls++;return Response.json({});}});
 await assert.rejects(c.listPost('p'),/not-ready/);assert.equal(calls,0);c.dispose();
 const missing=createProductionPhotoGalleryClient({origin,identity,authorize:async()=>true,request:async()=>Response.json({productionReady:false,photos:[],hasMore:false})});
 await assert.rejects(missing.listPost('p'),/invalid-gallery/);
});
test('08H885 production read routes accept strict DTO and scoped media only, stale response denied',async()=>{
 let who=identity(),calls=[];
 const client=createProductionPhotoGalleryClient({origin,identity:()=>who,authorize:async()=>true,request:async(url,opts)=>{
  calls.push(url);assert.equal(opts.cache,'no-store');assert.equal(new URL(url).origin,origin);
  if(url.includes('/media?'))return new Response(new Blob(['bytes'],{type:'image/webp'}));
  return Response.json({earlyAccess:true,productionReady:false,photos:[{photoId:'p',caption:'Hello',position:0,version:2}],hasMore:false});
 }});
 assert.equal((await client.listPost('post')).photos[0].photoId,'p');
 assert.equal((await client.media('post','post','p','viewer')).type,'image/webp');
 who=JSON.stringify(['u','other','owner']);await assert.rejects(client.listAlbum('a'),/session-changed/);assert.equal(calls.length,2);
});
test('08H885 production publication preserves exact request across denied/ambiguous retry with no legacy downgrade',async()=>{
 let allow=true,sends=[];
 const client=createProductionPhotoGalleryClient({origin,identity,authorize:async()=>allow,request:async(url,opts)=>{
  assert.equal(url,origin+'/api/family/photo-v2/publish');
  const raw=JSON.parse(opts.body.get('manifest'));sends.push(raw.requestId);
  return sends.length===1?new Response('{}',{status:503}):Response.json({published:true,earlyAccess:true,productionReady:false,batchId:'b',postId:'post',photoIds:['p']});
 }});
 const p=createV2Publication({client,identity,newId:()=> 'stable-id'});
 const items=[{id:'i',caption:'',result:{productionReady:false,status:'candidate',privateAssets:{archive:new Blob(['a'],{type:'image/jpeg'}),supplement:null,sourceHash:'a'.repeat(64)},cacheCandidates:{viewer:new Blob(['v'],{type:'image/webp'}),thumbnail:new Blob(['t'],{type:'image/webp'})}}}];
 const args={destination:'living',audience:'family',items,body:'Moment'};
 await assert.rejects(p.publish(args));assert.equal(p.locked,true);
 allow=false;await assert.rejects(p.publish(args),/not-ready/);assert.equal(sends.length,1);
 allow=true;assert.equal((await p.publish(args)).postId,'post');assert.deepEqual(sends,['stable-id','stable-id']);p.dispose();
});
test('Photo V2 UI preserves localized review/unavailable outcomes and unlocks only confirmed retirement',async()=>{
 for(const [code,status,reason,moderationStatus] of [
  ['photo-owner-review-unavailable',503,'child-protection-review','review'],
  ['photo-moderation-unavailable',503,'moderation-unavailable','unavailable']
 ]){
  const data={code,photoIndex:0,reason,moderationStatus,draftUnlockAllowed:true};
  const parsed=parseModerationRejection(data,1);assert.equal(parsed.moderationStatus,moderationStatus);assert.equal(parsed.code,code);
  const client=createProductionPhotoGalleryClient({origin,identity,authorize:async()=>true,request:async()=>Response.json(data,{status})});
  const p=createV2Publication({client,identity,newId:()=>code});
  const items=[{id:'i',caption:'',result:{productionReady:false,status:'candidate',privateAssets:{archive:new Blob(['a'],{type:'image/jpeg'}),supplement:null,sourceHash:'a'.repeat(64)},cacheCandidates:{viewer:new Blob(['v'],{type:'image/webp'}),thumbnail:new Blob(['t'],{type:'image/webp'})}}}];
  await assert.rejects(p.publish({destination:'living',audience:'family',items,body:'Moment'}),error=>error.code===code&&error.reason===reason&&error.moderationStatus===moderationStatus);
  assert.equal(p.locked,false);
  assert.notEqual(moderationWarningText(reason,(en,my)=>my),moderationWarningText('graphic-violence',(en,my)=>my));
  p.dispose();
 }
});

// 7M.67D.5 safe publication unlock

for(const [label,permission,index,expectedUnlock] of [
 ['confirmed',true,1,true],
 ['denied',false,1,false],
 ['missing',undefined,1,false],
 ['invalid permission','true',1,false],
 ['invalid index',true,9,false],
 ['negative index',true,-1,false]
]){
 test('7M.67D.5 '+label,async()=>{
  const sends=[];
  let serial=0;

  const items=['a','b','c'].map(x=>({
   id:x,
   caption:'Caption '+x,
   result:{
    productionReady:false,
    status:'candidate',
    privateAssets:{
     archive:new Blob([x],{type:'image/jpeg'}),
     supplement:null,
     sourceHash:x.repeat(64)
    },
    cacheCandidates:{
     viewer:new Blob(['v'],{type:'image/webp'}),
     thumbnail:new Blob(['t'],{type:'image/webp'})
    }
   }
  }));

  const client={
   async publish(input,body){
    sends.push({input,body});

    if(sends.length===1){
     throw Object.assign(
      Error('photo-moderation-rejected'),
      {
       code:'photo-moderation-rejected',
       reason:'graphic-violence',
       photoIndex:index,
       draftUnlockAllowed:permission
      }
     );
    }

    return {published:true,postId:'post'};
   },
   dispose(){}
  };

  const p=createV2Publication({
   client,
   identity:()=> 'fixture-session',
   newId:()=> 'request-'+(++serial)
  });

  const args={
   destination:'living',
   audience:'family',
   body:'Family moment',
   items
  };

  await assert.rejects(p.publish(args));
  assert.equal(p.locked,!expectedUnlock);
  assert.equal(sends.length,1);

  const remaining=[items[0],items[2]];

  if(expectedUnlock){
   assert.equal(
    (await p.publish({...args,items:remaining})).postId,
    'post'
   );

   assert.equal(sends.length,2);
   assert.notEqual(
    sends[0].input.requestId,
    sends[1].input.requestId
   );

   assert.equal(sends[1].body,'Family moment');
   assert.equal(sends[1].input.photos.length,2);

   assert.deepEqual(
    sends[1].input.photos.map(x=>x.caption),
    ['Caption a','Caption c']
   );
  }else{
   await assert.rejects(
    p.publish({...args,items:remaining}),
    /photo-v2-body-changed/
   );

   assert.equal(sends.length,1);

   await p.publish(args);

   assert.equal(
    sends[0].input.requestId,
    sends[1].input.requestId
   );
  }

  p.dispose();
 });
}


for(const [label,permission,index,expectedUnlock] of [
 ['confirmed',true,1,true],
 ['denied',false,1,false],
 ['missing',undefined,1,false],
 ['invalid permission','true',1,false],
 ['invalid index',true,9,false],
 ['negative index',true,-1,false]
]){
 test('7M.67D.5 '+label,async()=>{
  const sends=[];
  let serial=0;

  const items=['a','b','c'].map(x=>({
   id:x,
   caption:'Caption '+x,
   result:{
    productionReady:false,
    status:'candidate',
    privateAssets:{
     archive:new Blob([x],{type:'image/jpeg'}),
     supplement:null,
     sourceHash:x.repeat(64)
    },
    cacheCandidates:{
     viewer:new Blob(['v'],{type:'image/webp'}),
     thumbnail:new Blob(['t'],{type:'image/webp'})
    }
   }
  }));

  const client={
   async publish(input,body){
    sends.push({input,body});

    if(sends.length===1){
     throw Object.assign(
      Error('duplicate-publication-archive'),
      {
       code:'duplicate-publication-archive',
       reason:'graphic-violence',
       duplicateIndices:[index],
       draftUnlockAllowed:permission
      }
     );
    }

    return {published:true,postId:'post'};
   },
   dispose(){}
  };

  const p=createV2Publication({
   client,
   identity:()=> 'fixture-session',
   newId:()=> 'request-'+(++serial)
  });

  const args={
   destination:'living',
   audience:'family',
   body:'Family moment',
   items
  };

  await assert.rejects(p.publish(args));
  assert.equal(p.locked,!expectedUnlock);
  assert.equal(sends.length,1);

  const remaining=[items[0],items[2]];

  if(expectedUnlock){
   assert.equal(
    (await p.publish({...args,items:remaining})).postId,
    'post'
   );

   assert.equal(sends.length,2);
   assert.notEqual(
    sends[0].input.requestId,
    sends[1].input.requestId
   );

   assert.equal(sends[1].body,'Family moment');
   assert.equal(sends[1].input.photos.length,2);

   assert.deepEqual(
    sends[1].input.photos.map(x=>x.caption),
    ['Caption a','Caption c']
   );
  }else{
   await assert.rejects(
    p.publish({...args,items:remaining}),
    /photo-v2-body-changed/
   );

   assert.equal(sends.length,1);

   await p.publish(args);

   assert.equal(
    sends[0].input.requestId,
    sends[1].input.requestId
   );
  }

  p.dispose();
 });
}
