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
