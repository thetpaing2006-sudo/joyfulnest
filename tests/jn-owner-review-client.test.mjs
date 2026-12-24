import test from 'node:test';
import assert from 'node:assert/strict';
import {
 createOwnerReviewClient
} from '../assets/js/v8/owner-review-client.mjs';

function setup(data,status=200){
 const calls=[];
 const client=createOwnerReviewClient({
  fetcher:async(path,options)=>{
   calls.push({path,options});
   return Response.json(data,{status});
  }
 });
 return {client,calls};
}

test('Owner Review lists pending requests by default',async()=>{
 const requests=[{requestId:'review-1',status:'pending'}];
 const {client,calls}=setup({requests});

 assert.deepEqual(await client.list(),requests);
 assert.equal(calls[0].path,
  '/api/family/owner-review?status=pending');
});

test('Owner Review uses private request options',async()=>{
 const {client,calls}=setup({requests:[]});
 await client.list();

 const options=calls[0].options;

 assert.equal(options.credentials,'same-origin');
 assert.equal(options.cache,'no-store');
 assert.equal(options.redirect,'error');
 assert.equal(options.headers.Accept,'application/json');
});

test('Owner Review rejects invalid status before fetch',async()=>{
 const {client,calls}=setup({requests:[]});

 await assert.rejects(
  client.list('invalid'),
  /invalid-owner-review-status/
 );

 assert.equal(calls.length,0);
});

test('Owner Review retrieves exact request identity',async()=>{
 const request={requestId:'review-1',status:'pending'};
 const {client,calls}=setup({request});

 assert.deepEqual(await client.get('review-1'),request);
 assert.equal(calls[0].path,
  '/api/family/owner-review/review-1');
});

test('Owner Review rejects unsafe request identifiers',async()=>{
 const {client,calls}=setup({});

 for(const id of [
  '../private','a/b','a?b','a#b','%2f','',null
 ]){
  await assert.rejects(
   client.get(id),
   /invalid-owner-review-id/
  );
 }

 assert.equal(calls.length,0);
});

test('Owner Review rejects mismatched response identity',async()=>{
 const {client}=setup({
  request:{requestId:'different-review'}
 });

 await assert.rejects(
  client.get('review-1'),
  /invalid-owner-review-response/
 );
});

test('Owner Review rejects malformed or oversized lists',async()=>{
 for(const data of [
  {},
  {requests:null},
  {requests:{}},
  {requests:Array.from({length:101},()=>({}))}
 ]){
  const {client}=setup(data);

  await assert.rejects(
   client.list(),
   /invalid-owner-review-response/
  );
 }
});

test('Owner Review fails closed on HTTP errors',async()=>{
 for(const status of [401,403,404,409,503]){
  const {client}=setup({error:'fixture'},status);

  await assert.rejects(
   client.list(),
   e=>e.message==='owner-review-request-failed'&&
      e.status===status
  );
 }
});

test('MOD-004C.2 preview returns private JPEG Blob',async()=>{
 const bytes=new Uint8Array([255,216,1,2,255,217]);
 let calls=0;
 const client=createOwnerReviewClient({
  fetcher:async(url,options)=>{
   calls++;
   assert.equal(url,'/api/family/owner-review/review-1/preview');
   assert.equal(options.method,'GET');
   assert.equal(options.credentials,'same-origin');
   assert.equal(options.cache,'no-store');
   assert.equal(options.redirect,'error');
   assert.equal(options.headers.Accept,'image/jpeg');
   return new Response(bytes,{
    headers:{'Content-Type':'image/jpeg','Content-Length':'6'}
   });
  }
 });
 const blob=await client.preview('review-1');
 assert.equal(calls,1);
 assert.equal(blob.type,'image/jpeg');
 assert.equal(blob.size,6);
 assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes);
});

test('MOD-004C.2 preview rejects unsafe identifiers',async()=>{
 let calls=0;
 const client=createOwnerReviewClient({
  fetcher:async()=>{calls++;throw Error('unexpected-fetch');}
 });
 for(const id of ['../review','a/b','',null,'a?b']){
  await assert.rejects(()=>client.preview(id));
 }
 assert.equal(calls,0);
});

test('MOD-004C.2 preview rejects unauthorized responses',async()=>{
 for(const status of [401,403,404,409,503]){
  const client=createOwnerReviewClient({
   fetcher:async()=>new Response(null,{status})
  });
  await assert.rejects(
   ()=>client.preview('review-1'),
   error=>error.status===status
  );
 }
});

test('MOD-004C.2 preview rejects unexpected MIME types',async()=>{
 for(const type of ['text/html','image/png','application/json']){
  const client=createOwnerReviewClient({
   fetcher:async()=>new Response('invalid',{
    headers:{'Content-Type':type}
   })
  });
  await assert.rejects(()=>client.preview('review-1'));
 }
});

test('MOD-004C.2 preview rejects invalid declared sizes',async()=>{
 for(const size of ['0','-1','abc','8454287','999999999']){
  const client=createOwnerReviewClient({
   fetcher:async()=>new Response(
    new Uint8Array([255,216,255,217]),
    {headers:{
     'Content-Type':'image/jpeg',
     'Content-Length':size
    }}
   )
  });
  await assert.rejects(()=>client.preview('review-1'));
 }
});

test('MOD-004C.2 preview rejects size mismatch',async()=>{
 const client=createOwnerReviewClient({
  fetcher:async()=>new Response(
   new Uint8Array([255,216,255,217]),
   {headers:{
    'Content-Type':'image/jpeg',
    'Content-Length':'10'
   }}
  )
 });
 await assert.rejects(()=>client.preview('review-1'));
});

test('MOD-004C.2 preview rejects oversized streamed body',async()=>{
 const client=createOwnerReviewClient({
  fetcher:async()=>new Response(
   new Uint8Array(8454287),
   {headers:{'Content-Type':'image/jpeg'}}
  )
 });
 await assert.rejects(()=>client.preview('review-1'));
});

test('MOD-004C.2 preview rejects malformed JPEG boundaries',async()=>{
 for(const bytes of [
  [1,2,3,4],
  [255,216,1,2],
  [1,2,255,217],
  [255,216]
 ]){
  const client=createOwnerReviewClient({
   fetcher:async()=>new Response(
    new Uint8Array(bytes),
    {headers:{'Content-Type':'image/jpeg'}}
   )
  });
  await assert.rejects(()=>client.preview('review-1'));
 }
});


test('MOD-004D.2 accepts exact approval response',async()=>{
 const client=createOwnerReviewClient({
  fetcher:async(url,options)=>{
   assert.equal(url,'/api/family/owner-review/review-1');
   assert.equal(options.method,'PATCH');
   assert.equal(options.credentials,'same-origin');
   assert.equal(options.cache,'no-store');
   assert.equal(options.redirect,'error');
   assert.equal(options.headers['Content-Type'],'application/json');
   assert.deepEqual(JSON.parse(options.body),{
    decision:'approved',
    decisionId:'decision-1'
   });
   return Response.json({
    reused:false,
    request:{
     requestId:'review-1',
     familyId:'family1',
     status:'approved',
     decisionId:'decision-1'
    }
   });
  }
 });
 const result=await client.decide(
  'review-1','approved','decision-1'
 );
 assert.equal(result.reused,false);
 assert.equal(result.request.status,'approved');
});

test('MOD-004D.2 accepts exact rejection and replay',async()=>{
 let calls=0;
 const client=createOwnerReviewClient({
  fetcher:async(url,options)=>{
   calls++;
   assert.equal(JSON.parse(options.body).decisionId,'decision-2');
   return Response.json({
    reused:calls>1,
    request:{
     requestId:'review-1',
     familyId:'family1',
     status:'rejected',
     decisionId:'decision-2'
    }
   });
  }
 });
 const first=await client.decide(
  'review-1','rejected','decision-2'
 );
 const replay=await client.decide(
  'review-1','rejected','decision-2'
 );
 assert.equal(first.reused,false);
 assert.equal(replay.reused,true);
});

test('MOD-004D.2 rejects invalid decision inputs before fetch',async()=>{
 let calls=0;
 const client=createOwnerReviewClient({
  fetcher:async()=>{calls++;throw Error('unexpected-fetch');}
 });
 for(const args of [
  ['../review','approved','decision-1'],
  ['review-1','pending','decision-1'],
  ['review-1','approved',''],
  ['review-1','approved','a/b'],
  ['review-1','approved',null]
 ]){
  await assert.rejects(()=>client.decide(...args));
 }
 assert.equal(calls,0);
});

test('MOD-004D.2 rejects mismatched decision responses',async()=>{
 const valid={
  requestId:'review-1',
  familyId:'family1',
  status:'approved',
  decisionId:'decision-1'
 };
 for(const data of [
  null,
  {},
  {reused:'false',request:valid},
  {reused:false,request:null},
  {reused:false,request:{...valid,requestId:'other'}},
  {reused:false,request:{...valid,status:'rejected'}},
  {reused:false,request:{...valid,decisionId:'other'}},
  {reused:false,request:{...valid,familyId:''}}
 ]){
  const client=createOwnerReviewClient({
   fetcher:async()=>Response.json(data)
  });
  await assert.rejects(()=>client.decide(
   'review-1','approved','decision-1'
  ));
 }
});

test('MOD-004D.2 fails closed on decision HTTP errors',async()=>{
 for(const status of [401,403,404,409,422,503]){
  const client=createOwnerReviewClient({
   fetcher:async()=>new Response(null,{status})
  });
  await assert.rejects(
   ()=>client.decide('review-1','approved','decision-1'),
   error=>error.status===status
  );
 }
});
