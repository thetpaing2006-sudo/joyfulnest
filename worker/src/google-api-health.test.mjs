import test from "node:test";
import assert from "node:assert/strict";
import {cachedDriveToken,invalidateDriveToken} from "./drive-token.js";
import {budgetedDriveFetch,estimatedDriveUnits,retryWait} from "./drive-budget.js";
import {storageConsistencyAudit} from "./storage-audit.js";
import {DatabaseSync} from "node:sqlite";
const url="https://www.googleapis.com/drive/v3/files/abc?alt=media";
test("token reuse, expiry margin, family/credential isolation, rejected token",async()=>{
 const env={},metrics=[],record=async(e,keys)=>metrics.push(...keys),connection={refresh_token_encrypted:"encrypted",updated_at:"x"};
 let time=0,calls=0;
 const fetcher=async()=>({ok:true,json:async()=>({access_token:"token"+(++calls),expires_in:3600})});
 const get=(family="a",conn=connection)=>cachedDriveToken(env,family,null,conn,async x=>x,record,fetcher,()=>time);
 assert.equal(await get(),"token1");assert.equal(await get(),"token1");assert.equal(calls,1);
 assert.equal(await get("b"),"token2");assert.equal(await get("a",{...connection,refresh_token_encrypted:"changed"}),"token3");
 invalidateDriveToken(env,"Bearer token1");assert.equal(await get(),"token4");
 time=3540000;assert.equal(await get(),"token5");assert.ok(metrics.includes("oauth:refresh:cache-hit"));
});
test("invalid grant cooldown preserves reconnect code",async()=>{
 const env={},metrics=[];
 let calls=0,time=0;
 const connection={refresh_token_encrypted:"x"};

 const f=()=>cachedDriveToken(
  env,"a",null,connection,
  async x=>x,
  async(e,k)=>metrics.push(...k),
  async()=>{
   calls++;
   return {ok:false,json:async()=>({error:"invalid_grant"})};
  },
  ()=>time
 );

 await assert.rejects(f(),{code:"drive_reconnect_required"});
 await assert.rejects(f(),{code:"drive_reconnect_required"});
 assert.equal(calls,1);

 time=299999;
 await assert.rejects(f(),{code:"drive_reconnect_required"});
 assert.equal(calls,1);

 time=300000;
 await assert.rejects(f(),{code:"drive_reconnect_required"});
 assert.equal(calls,2);
 assert.equal(metrics.length,2);
});

test("new credentials bypass invalid grant cooldown",async()=>{
 const env={};
 let calls=0;

 const get=(credential)=>cachedDriveToken(
  env,"a",null,
  {refresh_token_encrypted:credential},
  async x=>x,async()=>{},
  async()=>{
   calls++;
   return calls===1
    ? {ok:false,json:async()=>({error:"invalid_grant"})}
    : {ok:true,json:async()=>({
       access_token:"new-token",expires_in:3600
      })};
  },
  ()=>0
 );

 await assert.rejects(get("old"),{code:"drive_reconnect_required"});
 assert.equal(await get("new"),"new-token");
 assert.equal(calls,2);

 await assert.rejects(get("old"),{code:"drive_reconnect_required"});
 assert.equal(calls,2);
});

test("temporary OAuth failures are not negatively cached",async()=>{
 const env={};
 let calls=0;

 const get=()=>cachedDriveToken(
  env,"a",null,
  {refresh_token_encrypted:"x"},
  async x=>x,async()=>{},
  async()=>{
   calls++;
   return {ok:false,json:async()=>({error:"temporarily_unavailable"})};
  },
  ()=>0
 );

 await assert.rejects(get(),{code:"drive_unavailable"});
 await assert.rejects(get(),{code:"drive_unavailable"});
 assert.equal(calls,2);
});

test("documented weights exclude unclassified requests",()=>{
 assert.equal(estimatedDriveUnits(new URL(url),"GET"),200);
 assert.equal(estimatedDriveUnits(new URL("https://www.googleapis.com/drive/v3/files"),"GET"),100);
 assert.equal(estimatedDriveUnits(new URL("https://www.googleapis.com/drive/v3/about"),"GET"),5);
 assert.equal(estimatedDriveUnits(new URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable"),"POST"),50);
 assert.equal(estimatedDriveUnits(new URL("https://www.googleapis.com/upload/drive/v3/files?upload_id=secret"),"PUT"),null);
 assert.equal(estimatedDriveUnits(new URL("https://lh3.googleusercontent.com/photo"),"GET"),null);
});
function dbMock(){const metrics=[];let reservations=0;return {metrics,get reservations(){return reservations;},env:{DB:{prepare(sql){return {bind(...args){return {args,first:async()=>null,run:async()=>{reservations++;return {meta:{changes:4}};}};}};},batch:async rows=>metrics.push(...rows.map(x=>x.args))}}};}
test("GET transient error retries with fresh budget, weighted measurement and recovered metric",async()=>{
 const db=dbMock();let calls=0;const delays=[];
 const r=await budgetedDriveFetch(db.env,"a",url,{},"test",{fetcher:async()=>new Response("ok",{status:++calls===1?503:200}),sleep:async ms=>delays.push(ms)});
 assert.equal(r.status,200);assert.equal(calls,2);assert.equal(db.reservations,2);assert.equal(delays.length,1);
 assert.equal(db.metrics.filter(x=>x[0]==="kpi:drive:estimated-units").reduce((n,x)=>n+x[3],0),400);
 assert.ok(db.metrics.some(x=>x[0]==="kpi:drive:retry-recovered"));
});
test("writes and permission errors are not replayed; long Retry-After is respected",async()=>{
 for(const [method,status,headers,body] of [["POST",503,{},"error"],["GET",403,{},'{"error":{"errors":[{"reason":"insufficientPermissions"}]}}'],["GET",429,{"Retry-After":"60"},"busy"],["GET",401,{},"unauthorized"]]){
  const db=dbMock();let calls=0;const r=await budgetedDriveFetch(db.env,"a",url,{method},"test",{fetcher:async()=>{calls++;return new Response(body,{status,headers});},sleep:async()=>assert.fail("unexpected retry")});
  assert.equal(r.status,status);assert.equal(await r.text(),body);assert.equal(calls,1);
 }
 assert.equal(retryWait(new Response("",{status:429,headers:{"Retry-After":"60"}}),0),null);
});
test("GET rate-limit 403 is retried at most twice",async()=>{
 const db=dbMock();let calls=0;const r=await budgetedDriveFetch(db.env,"a",url,{},"test",{fetcher:async()=>{calls++;return new Response('{"error":{"errors":[{"reason":"userRateLimitExceeded"}]}}',{status:403});},sleep:async()=>{}});
 assert.equal(r.status,403);assert.equal(calls,3);
});
test("Drive audit is admin-only, family scoped and paginated",async()=>{
 const sql=new DatabaseSync(":memory:");sql.exec(`CREATE TABLE families(id TEXT);CREATE TABLE family_memory_albums(id TEXT,family_id TEXT,drive_account_id TEXT,drive_folder_id TEXT);CREATE TABLE family_drive_accounts(id TEXT,family_id TEXT,root_folder_id TEXT);CREATE TABLE family_drive_connections(family_id TEXT,root_folder_id TEXT);
 INSERT INTO families VALUES('a'),('b');INSERT INTO family_drive_connections VALUES('a','root');INSERT INTO family_drive_accounts VALUES('foreign','b','root');
 INSERT INTO family_memory_albums VALUES('1','a',NULL,'folder'),('2','a','foreign','folder'),('3','a',NULL,''),('4','b',NULL,'folder');`);
 const env={GLOBAL_ADMIN_USER_ID:"admin",DB:{prepare(q){const s=sql.prepare(q);return {bind(...args){return {first:async()=>s.get(...args),all:async()=>({results:s.all(...args)})};}}}}};
 const req=cursor=>new Request("https://joyfulnest.life/api/admin/storage/audit?familyId=a&mode=drive&limit=2"+(cursor?"&cursor="+cursor:""));
 assert.equal((await storageConsistencyAudit(req(),env,{role:"owner",user_id:"other"})).status,403);
 const admin={role:"owner",user_id:"admin"},one=await (await storageConsistencyAudit(req(),env,admin)).json();
 assert.deepEqual(one.counts,{ok:1,mapped_account_missing:1});assert.equal(one.nextCursor,"2");assert.equal(one.externalFilesVerified,false);
 const two=await (await storageConsistencyAudit(req(one.nextCursor),env,admin)).json();assert.deepEqual(two.counts,{album_folder_missing:1});assert.equal(two.nextCursor,null);sql.close();
});
