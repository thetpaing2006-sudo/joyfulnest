import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createOwnerReviewStaging} from './owner-review-staging.mjs';

function setup(){
 const objects=new Map();
 let writes=0;

 const bucket={
  async get(key){
   const bytes=objects.get(key);
   if(!bytes)return null;
   return {
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   };
  },
  async put(key,bytes,options){
   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   assert.equal(options.httpMetadata.cacheControl,'private, no-store');
   if(objects.has(key))return null;
   objects.set(key,bytes.slice());
   writes++;
   return {};
  }
 };

 const bytes=new Uint8Array([1,2,3,4,5]);
 const identity={
  familyId:'family-a',
  requestId:'review-1',
  sha256:createHash('sha256').update(bytes).digest('hex'),
  size:bytes.length
 };

 return {
  bucket,objects,bytes,identity,
  staging:createOwnerReviewStaging(bucket),
  writes:()=>writes
 };
}

test('private staging writes and verifies exact bytes',async()=>{
 const x=setup();
 assert.equal(await x.staging.read(x.identity),null);
 assert.equal((await x.staging.stage(x.identity,x.bytes)).verified,true);
 assert.deepEqual(await x.staging.read(x.identity),x.bytes);
 assert.equal(x.writes(),1);
});

test('identical retry does not overwrite',async()=>{
 const x=setup();
 await x.staging.stage(x.identity,x.bytes);
 assert.equal((await x.staging.stage(x.identity,x.bytes)).reused,true);
 assert.equal(x.writes(),1);
});

test('wrong hash is rejected before write',async()=>{
 const x=setup();
 await assert.rejects(()=>x.staging.stage(
  {...x.identity,sha256:'0'.repeat(64)},x.bytes
 ),/review-storage-integrity-failed/);
 assert.equal(x.writes(),0);
});

test('wrong size is rejected before write',async()=>{
 const x=setup();
 await assert.rejects(()=>x.staging.stage(
  {...x.identity,size:99},x.bytes
 ),/invalid-review-bytes/);
 assert.equal(x.writes(),0);
});

test('different family and request keys remain isolated',async()=>{
 const x=setup();
 await x.staging.stage(x.identity,x.bytes);
 assert.equal(await x.staging.read(
  {...x.identity,familyId:'family-b'}
 ),null);
 assert.equal(await x.staging.read(
  {...x.identity,requestId:'review-2'}
 ),null);
});

test('malformed namespace is denied',async()=>{
 const x=setup();
 await assert.rejects(()=>x.staging.read(
  {...x.identity,familyId:'../other'}
 ),/invalid-review-family/);
});

test('corrupted stored bytes fail closed',async()=>{
 const x=setup();
 await x.staging.stage(x.identity,x.bytes);
 const key=[...x.objects.keys()][0];
 x.objects.set(key,new Uint8Array([9,9,9,9,9]));
 await assert.rejects(()=>x.staging.read(x.identity),
  /review-storage-integrity-failed/);
});

test('missing write readback fails closed',async()=>{
 const x=setup();
 x.bucket.put=async()=>({});
 await assert.rejects(()=>x.staging.stage(x.identity,x.bytes),
  /review-storage-readback-failed/);
});

test('missing R2 binding fails closed',()=>{
 assert.throws(()=>createOwnerReviewStaging(null),
  /review-storage-unavailable/);
});

test('MOD-003G verified removal is scoped and idempotent',async()=>{
 const {createOwnerReviewStaging:makeStaging}=
  await import('./owner-review-staging.mjs');

 const objects=new Map();
 const removed=[];

 const bucket={
  get:async key=>objects.get(key)||null,
  put:async()=>{},
  delete:async key=>{
   removed.push(key);
   objects.delete(key);
  }
 };

 const identity={
  familyId:'family1',
  requestId:'review1',
  sha256:'a'.repeat(64)
 };

 const target='private-owner-review/v1/family1/review1/'+'a'.repeat(64);
 const foreign='private-owner-review/v1/family2/review1/'+'a'.repeat(64);

 objects.set(target,{size:100});
 objects.set(foreign,{size:100});

 const staging=makeStaging(bucket);

 assert.deepEqual(await staging.remove(identity),{
  verified:true,alreadyAbsent:false
 });

 assert.equal(objects.has(target),false);
 assert.equal(objects.has(foreign),true);

 assert.deepEqual(await staging.remove(identity),{
  verified:true,alreadyAbsent:true
 });

 assert.deepEqual(removed,[target]);
});

test('MOD-003G removal fails closed when object remains',async()=>{
 const {createOwnerReviewStaging:makeStaging}=
  await import('./owner-review-staging.mjs');

 const staging=makeStaging({
  get:async()=>({size:100}),
  put:async()=>{},
  delete:async()=>{}
 });

 await assert.rejects(
  staging.remove({
   familyId:'family1',
   requestId:'review1',
   sha256:'a'.repeat(64)
  }),
  /review-storage-delete-readback-failed/
 );
});

test('MOD-003G removal rejects malformed identity',async()=>{
 const {createOwnerReviewStaging:makeStaging}=
  await import('./owner-review-staging.mjs');

 let calls=0;

 const staging=makeStaging({
  get:async()=>{calls++;return null;},
  put:async()=>{},
  delete:async()=>{calls++;}
 });

 await assert.rejects(
  staging.remove({
   familyId:'../family2',
   requestId:'review1',
   sha256:'a'.repeat(64)
  }),
  /invalid-review-family/
 );

 assert.equal(calls,0);
});
