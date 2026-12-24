import test from 'node:test';
import assert from 'node:assert/strict';
import {createProductionPhotoGalleryClient} from '../assets/js/v8/photo-gallery-v2-client.local.mjs';
import {createV2Publication} from '../assets/js/v8/photo-ui-v2.local.mjs';
const pending={code:'photo-owner-review-pending',photoIndex:0,reason:'child-protection-review',moderationStatus:'review',ownerReviewPending:true,ownerReviewRequestId:'or-request-1-0',draftUnlockAllowed:false};
function fixture(destination, responses){
 let count=0;const calls=[];
 const client=createProductionPhotoGalleryClient({origin:'https://joyfulnest.life',identity:()=> 'owner1:family1',authorize:async()=>true,request:async(url,opts)=>{assert.equal(url,'https://joyfulnest.life/api/family/photo-v2/publish');calls.push(opts);const [status,data]=responses.shift();return Response.json(data,{status});}});
 const publication=createV2Publication({client,identity:()=> 'owner1:family1',newId:()=>`request-${++count}`});
 const draft={destination,albumId:destination==='memory'?'album1':null,audience:'family',body:destination==='living'?'Family post':'',items:[{id:'photo1',caption:'Original',result:{productionReady:false,status:'candidate',privateAssets:{sourceHash:'a'.repeat(64),archive:new Blob(['archive'],{type:'image/jpeg'}),supplement:null},cacheCandidates:{viewer:new Blob(['viewer'],{type:'image/webp'}),thumbnail:new Blob(['thumbnail'],{type:'image/webp'})}}}]};
 return {publication,draft,calls,count:()=>count};
}
for(const destination of ['living','memory']){
 test(`${destination}: HTTP pending, unchanged retry, publication receipt`,async()=>{
 const f=fixture(destination,[[202,pending],[202,pending],[200,{published:true,earlyAccess:true,productionReady:false,batchId:'batch1',postId:destination==='living'?'post1':null,photoIds:['photo1']}]]);
 for(let i=0;i<2;i++){await assert.rejects(()=>f.publication.publish(f.draft),e=>e.code===pending.code&&e.ownerReviewRequestId===pending.ownerReviewRequestId&&e.draftUnlockAllowed===false);assert.equal(f.publication.locked,true);}
 await assert.rejects(()=>f.publication.publish({...f.draft,items:[{...f.draft.items[0],caption:'Changed'}]}),e=>e.code==='photo-v2-body-changed');
 assert.equal(f.calls.length,2);const result=await f.publication.publish(f.draft);assert.equal(result.published,true);assert.equal(f.count(),1);assert.equal(f.calls.length,3);f.publication.dispose();
 });
 test(`${destination}: malformed pending ID fails closed`,async()=>{const f=fixture(destination,[[202,{...pending,ownerReviewRequestId:'../invalid'}]]);await assert.rejects(()=>f.publication.publish(f.draft),e=>e.code==='photo-v2-invalid-review-response');assert.equal(f.publication.locked,true);f.publication.dispose();});
}
