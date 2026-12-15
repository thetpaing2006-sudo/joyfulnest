import test from "node:test";
import assert from "node:assert/strict";
import {
 cachedDriveToken,
 invalidateFamilyDriveTokens
} from "./drive-token.js";

test("isolated credentials cannot use cached tokens",async()=>{
 const env={};
 let calls=0;

 const connection={
  refresh_token_encrypted:"encrypted",
  updated_at:"now"
 };

 const decrypt=async value=>value;
 const record=async()=>{};

 const fetcher=async()=>{
  calls++;
  return {
   ok:true,
   json:async()=>({
    access_token:"token-"+calls,
    expires_in:3600
   })
  };
 };

 const get=(family,conn=connection,account=null)=>
  cachedDriveToken(
   env,family,account,conn,
   decrypt,record,fetcher
  );

 assert.equal(await get("source"),"token-1");
 assert.equal(await get("source"),"token-1");

 await assert.rejects(
  get("source",{
   ...connection,
   refresh_token_encrypted:""
  }),
  {code:"drive_reconnect_required"}
 );

 assert.equal(calls,1);
});

test("family cache invalidation preserves target tokens",async()=>{
 const env={};
 let calls=0;

 const connection={
  refresh_token_encrypted:"encrypted",
  updated_at:"now"
 };

 const get=(family,account=null)=>
  cachedDriveToken(
   env,family,account,connection,
   async value=>value,
   async()=>{},
   async()=>{
    calls++;
    return {
     ok:true,
     json:async()=>({
      access_token:"token-"+calls,
      expires_in:3600
     })
    };
   }
  );

 assert.equal(await get("source"),"token-1");
 assert.equal(await get("source","extra"),"token-2");
 assert.equal(await get("target"),"token-3");

 invalidateFamilyDriveTokens(env,"source");

 assert.equal(await get("target"),"token-3");
 assert.equal(await get("source"),"token-4");
 assert.equal(await get("source","extra"),"token-5");

 assert.equal(calls,5);
});
