import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectDuplicatePreflight as inspect}
 from './photo-v2-duplicate-preflight.mjs';

const A='a'.repeat(64),B='b'.repeat(64);
const session={family_id:'family-a',user_id:'user-a'};

function fixture(state){
 let reads=0;
 return {
  options:{
   session,requestId:'request-a',
   archiveHashes:[B,A],
   journal:{
    async lookupReservationState(s,r){
     assert.equal(s,session);
     assert.equal(r,'request-a');
     return state;
    }
   },
   db:{
    prepare(sql){
     reads++;
     return {
      bind(family,sha,requestId){
       if(sql.includes('photo_v2_batches')){
        assert.equal(family,'family-a');
        assert.equal(sha,'user-a');
        assert.equal(requestId,'request-a');
        return {async first(){return null}};
       }
       assert.equal(family,'family-a');
       return {
        async first(){return sha===A?{ok:1}:null}
       };
      }
     };
    }
   }
  },
  reads:()=>reads
 };
}

test('unstarted request checks duplicate hashes',async()=>{
 const f=fixture('unstarted');
 assert.deepEqual(await inspect(f.options),{
  state:'unstarted',checked:true,duplicateIndices:[1]
 });
 assert.equal(f.reads(),3);
});

for(const state of ['started','sealed','published','rejected']){
 test(`${state} preserves existing recovery path`,async()=>{
  const f=fixture(state);
  assert.deepEqual(await inspect(f.options),{
   state,checked:false,duplicateIndices:[]
  });
  assert.equal(f.reads(),0);
 });
}

test('unknown journal state fails closed',async()=>{
 const f=fixture('unknown');
 await assert.rejects(inspect(f.options),{
  code:'invalid-reservation-state'
 });
 assert.equal(f.reads(),0);
});

test('journal failure never falls back to lookup',async()=>{
 const f=fixture('unstarted');
 f.options.journal.lookupReservationState=async()=>{
  throw Error('journal unavailable');
 };
 await assert.rejects(inspect(f.options),/journal unavailable/);
 assert.equal(f.reads(),0);
});


test('existing D1 publication skips duplicate lookup',async()=>{
 const f=fixture('unstarted');
 let reads=0;

 f.options.db.prepare=sql=>{
  reads++;
  assert.match(sql,/photo_v2_batches/);
  return {
   bind(...args){
    assert.deepEqual(args,[
     'family-a','user-a','request-a'
    ]);
    return {async first(){return {ok:1}}};
   }
  };
 };

 assert.deepEqual(await inspect(f.options),{
  state:'published',
  checked:false,
  duplicateIndices:[]
 });
 assert.equal(reads,1);
});
