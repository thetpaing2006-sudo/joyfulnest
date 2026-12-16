import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(
 new URL("./index.js",import.meta.url),"utf8"
);

const start=source.indexOf("const memoryContentMatch =");
const end=source.indexOf(
 'if (url.pathname === "/api/memories/moderation"',start
);

assert.ok(start>=0&&end>start);

async function route(session,method="GET"){
 const calls=[];
 const context={
  url:new URL("https://test.invalid/api/memories/m1/content"),
  request:{method},
  env:{},
  getSession:async()=>session,
  json:(body,status)=>({body,status}),
  handleGuestMemories:async(r,e,s,id)=>{
   calls.push(["guest",s.family_id,id]);
   return {status:200};
  },
  handleServeApprovedMemory:async(r,e,s,id)=>{
   calls.push(["member",s.family_id,id]);
   return {status:200};
  }
 };
 const response=await vm.runInNewContext(
  "(async()=>{"+source.slice(start,end)+"})()",context
 );
 return {response,calls};
}

test("unauthenticated original access is rejected",async()=>{
 const r=await route(null);
 assert.equal(r.response.status,401);
 assert.equal(r.calls.length,0);
});

test("guest original access requires shared album handler",async()=>{
 const r=await route({role:"guest",family_id:"f1"});
 assert.deepEqual(r.calls,[["guest","f1","m1"]]);
});

for(const role of ["owner","admin","adult","child"]){
 test(role+" retains normal original access",async()=>{
  const r=await route({role,family_id:"f1"});
  assert.deepEqual(r.calls,[["member","f1","m1"]]);
 });
}

test("non-GET request does not serve original",async()=>{
 const r=await route({role:"guest",family_id:"f1"},"POST");
 assert.equal(r.calls.length,0);
});
