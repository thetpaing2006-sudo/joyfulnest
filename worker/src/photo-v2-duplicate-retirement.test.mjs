import test from 'node:test';
import assert from 'node:assert/strict';
import {PhotoV2DurableJournal}
 from './photo-v2-durable-journal.mjs';

const scope=JSON.stringify([
 'family-a','user-a','request-a'
]);

const receipt={
 kind:'duplicate-archive',
 payloadHash:'a'.repeat(64),
 duplicateIndices:[0,2]
};

function fixture(initial){
 let row=initial,writes=0;

 const journal=new PhotoV2DurableJournal({
  storage:{
   async transaction(fn){
    return fn({
     async get(){return structuredClone(row)},
     async put(key,value){
      row=structuredClone(value);
      writes++;
     }
    });
   }
  }
 },{});

 async function call(
  operation='reject-duplicate-unstarted',
  recovery=receipt,
  requestScope=scope
 ){
  const response=await journal.fetch(new Request(
   'https://photo-journal.internal/journal',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
     scope:requestScope,operation,recovery
    })
   }
  ));
  return response.json();
 }

 return {
  call,
  row:()=>structuredClone(row),
  writes:()=>writes
 };
}

test('unstarted request retires with exact receipt',async()=>{
 const f=fixture();
 assert.deepEqual(await f.call(),{ok:true,value:true});
 assert.deepEqual(f.row(),{
  scope,rejected:true,recovery:receipt
 });
 assert.equal(f.writes(),1);
});

test('same retirement is idempotent',async()=>{
 const f=fixture();
 await f.call();
 assert.deepEqual(await f.call(),{ok:true,value:true});
 assert.equal(f.writes(),1);
});

test('changed payload cannot replace receipt',async()=>{
 const f=fixture();
 await f.call();
 const out=await f.call(undefined,{
  ...receipt,payloadHash:'b'.repeat(64)
 });
 assert.equal(out.value,false);
 assert.deepEqual(f.row().recovery,receipt);
 assert.equal(f.writes(),1);
});

test('changed duplicate indices cannot replace receipt',async()=>{
 const f=fixture();
 await f.call();
 const out=await f.call(undefined,{
  ...receipt,duplicateIndices:[1]
 });
 assert.equal(out.value,false);
 assert.equal(f.writes(),1);
});

for(const [name,initial] of [
 ['started',{scope,sealed:false}],
 ['sealed',{scope,sealed:true}],
 ['published',{scope,sealed:true,
  publicationReceipt:{batchId:'batch-a'}}],
 ['moderation-rejected',{scope,rejected:true,
  recovery:{payloadHash:'a'.repeat(64),
   photoIndex:0,reason:'unsafe-content'}}]
]){
 test(`${name} request cannot be retired`,async()=>{
  const f=fixture(initial);
  assert.equal((await f.call()).value,false);
  assert.deepEqual(f.row(),initial);
  assert.equal(f.writes(),0);
 });
}

test('malformed duplicate receipts fail closed',async()=>{
 const f=fixture();
 for(const indices of [[],[0,0],[2,1],[-1],[9],[1.5],null]){
  const out=await f.call(undefined,{
   ...receipt,duplicateIndices:indices
  });
  assert.equal(out.ok,false);
  assert.equal(out.code,'invalid-journal-manifest');
 }
 assert.equal(f.writes(),0);
});

test('lost response recovery returns exact receipt',async()=>{
 const f=fixture();
 await f.call();
 assert.deepEqual(await f.call('rejection-recovery'),{
  ok:true,value:receipt
 });
});

test('retired request cannot resolve provider route',async()=>{
 const f=fixture();
 await f.call();
 const out=await f.call('route');
 assert.equal(out.ok,false);
 assert.equal(out.code,'reservation-rejected');
});

test('cross-family scope cannot retire request',async()=>{
 const initial={scope,sealed:false};
 const f=fixture(initial);
 const out=await f.call(undefined,receipt,
  JSON.stringify(['family-b','user-a','request-a']));
 assert.equal(out.ok,false);
 assert.equal(out.code,'invalid-journal-scope');
 assert.equal(f.writes(),0);
});
