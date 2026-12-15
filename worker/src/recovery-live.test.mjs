import test from 'node:test';
import assert from 'node:assert/strict';
import {revokeLiveAccess} from './hub-live.js';

test('recovery revokes source family access across all sessions',async()=>{
 const calls=[];
 const env={
  HUB_LIVE:{
   idFromName:name=>name,
   get:name=>({
    fetch:async(url,options)=>{
     const u=new URL(url);
     calls.push({
      name,
      path:u.pathname,
      tag:u.searchParams.get('tag'),
      method:options.method
     });
     return new Response(null,{status:204});
    }
   })
  }
 };

 await revokeLiveAccess(env,{
  userId:'owner',
  familyId:'source'
 });

 assert.deepEqual(calls,[
  {
   name:'inbox:owner',
   path:'/revoke',
   tag:'family:source',
   method:'POST'
  },
  {
   name:'source',
   path:'/revoke',
   tag:'user:owner',
   method:'POST'
  }
 ]);
});

test('recovery revocation never targets another family',async()=>{
 const names=[];
 const env={
  HUB_LIVE:{
   idFromName:name=>name,
   get:name=>({
    fetch:async()=>{
     names.push(name);
     return new Response(null,{status:204});
    }
   })
  }
 };

 await revokeLiveAccess(env,{
  userId:'owner',
  familyId:'source'
 });

 assert.equal(names.includes('target'),false);
 assert.equal(names.length,2);
});


test('strict recovery rejects missing live binding',async()=>{
 await assert.rejects(
  revokeLiveAccess({},{
   userId:'owner',
   familyId:'source',
   strict:true
  }),
  /Live revocation unavailable/
 );
});

test('strict recovery detects partial revocation failure',async()=>{
 const calls=[];
 const env={
  HUB_LIVE:{
   idFromName:name=>name,
   get:name=>({
    fetch:async()=>{
     calls.push(name);
     return new Response(null,{
      status:name==='source'?503:204
     });
    }
   })
  }
 };

 await assert.rejects(
  revokeLiveAccess(env,{
   userId:'owner',
   familyId:'source',
   strict:true
  }),
  /Live revocation failed/
 );

 assert.equal(calls.length,2);
});

test('strict recovery succeeds when both channels revoke',async()=>{
 const env={
  HUB_LIVE:{
   idFromName:name=>name,
   get:name=>({
    fetch:async()=>new Response(null,{status:204})
   })
  }
 };

 assert.equal(await revokeLiveAccess(env,{
  userId:'owner',
  familyId:'source',
  strict:true
 }),true);
});
