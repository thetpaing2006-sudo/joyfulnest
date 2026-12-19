import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(
 new URL('../../app.js',import.meta.url),'utf8'
);

const start=source.indexOf('async function getDriveUploadStatus(');
const end=source.indexOf('const memoryFileInput=',start);

assert.ok(start>=0&&end>start);

for(const code of [
 'drive_reconnect_required',
 'drive_unavailable'
]){
 for(const operation of ['status','relay','finalize','fallback']){
  test(`${operation}: ${code} stops immediately`,async()=>{
   let calls=0;

   const context=vm.createContext({
    FormData,
    File,
    encodeURIComponent,
    homeText:(en)=>en,
    memoryFileMime:file=>file.type,
    setTimeout:()=>{throw new Error('Unexpected retry');},
    fetch:async()=>{
     calls++;

     if(operation==='relay'&&calls===1){
      return {
       ok:true,
       json:async()=>({nextOffset:0})
      };
     }

     return {
      ok:false,
      status:code==='drive_unavailable'?503:409,
      json:async()=>({code,error:'Drive unavailable'})
     };
    }
   });

   vm.runInContext(source.slice(start,end),context);

   const file=new File(['test'],'test.jpg',{
    type:'image/jpeg'
   });

   let result;

   if(operation==='status'){
    result=context.getDriveUploadStatus('session');
   }else if(operation==='relay'){
    result=context.uploadThroughWorkerRelay(
     file,{sessionId:'session'},()=>{}
    );
   }else if(operation==='finalize'){
    result=context.finalizeDriveUpload(
     'session','file',null,null
    );
   }else{
    result=context.uploadMemoryViaWorker(
     file,'Album','',null,null
    );
   }

   await assert.rejects(result,error=>error.code===code);
   assert.equal(calls,operation==='relay'?2:1);
  });
 }
}

const batchStart=source.indexOf(
 '    // Validate the album'
);
const batchEnd=source.indexOf(
 '    // Release only the saved batch.',batchStart
);

assert.ok(batchStart>=0&&batchEnd>batchStart);

const batchSource=source.slice(batchStart,batchEnd);

for(const scenario of [
 {name:'authorization failure',results:['blocked'],calls:1,saved:0,failed:6},
 {name:'all successful',results:[],calls:6,saved:6,failed:0},
 {name:'duplicate then success',results:['duplicate'],calls:6,saved:5,failed:1},
 {name:'all duplicates',results:Array(6).fill('duplicate'),calls:6,saved:0,failed:6},
 {name:'authorization failure after duplicate',results:['duplicate','blocked'],calls:2,saved:0,failed:6},
 {name:'authorization failure during parallel batch',results:['ok','blocked'],calls:3,saved:2,failed:4}
]){
 test(`batch: ${scenario.name}`,async()=>{
  const context=vm.createContext({
   results:scenario.results,
   homeText:en=>en
  });

  const result=await vm.runInContext(`
   (async()=>{
    const files=Array.from({length:6},(_,i)=>i);
    const errors=[],calls=[];
    let uploaded=0,failed=0,driveBlocked=false;

    async function uploadOne(file,index){
     calls.push(index);
     const outcome=results[index]||'ok';

     if(outcome==='blocked'){
      driveBlocked=true;
      failed++;
     }else if(outcome==='duplicate'){
      failed++;
     }else{
      uploaded++;
     }
    }

    ${batchSource}

    return {
     calls:calls.length,
     uploaded,
     failed
    };
   })()
  `,context);

  assert.equal(result.calls,scenario.calls);
  assert.equal(result.uploaded,scenario.saved);
  assert.equal(result.failed,scenario.failed);
 });
}
