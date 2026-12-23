import test from 'node:test';
import assert from 'node:assert/strict';
import {PhotoV2DurableJournal}
 from './photo-v2-durable-journal.mjs';

const scope=JSON.stringify([
 'family-a','user-a','request-a'
]);

async function inspect(row,requestedScope=scope){
 let writes=0;
 const journal=new PhotoV2DurableJournal({
  storage:{
   async transaction(fn){
    return fn({
     async get(){return row},
     async put(){writes++;throw Error('unexpected write')}
    });
   }
  }
 },{});

 const response=await journal.fetch(new Request(
  'https://photo-journal.internal/journal',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({
    scope:requestedScope,
    operation:'reservation-state'
   })
  }
 ));

 const body=await response.json();
 assert.equal(writes,0);
 return {status:response.status,...body};
}

for(const [name,row,expected] of [
 ['unstarted',undefined,'unstarted'],
 ['started',{scope,sealed:false},'started'],
 ['sealed',{scope,sealed:true},'sealed'],
 ['published',{scope,sealed:true,
  publicationReceipt:{batchId:'batch-a'}},'published'],
 ['rejected',{scope,rejected:true},'rejected']
]){
 test(`read-only state: ${name}`,async()=>{
  assert.deepEqual(await inspect(row),{
   status:200,ok:true,value:expected
  });
 });
}

test('rejects mismatched reservation scope',async()=>{
 const out=await inspect({scope,sealed:true},
  JSON.stringify(['family-b','user-a','request-a']));
 assert.equal(out.status,409);
 assert.equal(out.ok,false);
 assert.equal(out.code,'invalid-journal-scope');
});
