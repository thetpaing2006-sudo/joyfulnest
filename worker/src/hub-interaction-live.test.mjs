import test from "node:test";
import assert from "node:assert/strict";
import {
 FamilyHubLive,
 notifyHubInteractions
} from "./hub-live.js";

globalThis.WebSocketRequestResponsePair=class {};

function setup(){
 const messages=[],closed=[],requests=[];
 const sockets=[
  {id:"family-one",tags:["user:u1","family:f1"],readyState:1},
  {id:"family-two",tags:["user:u1","family:f2"],readyState:1},
  {id:"other-account",tags:["user:u2","family:f1"],readyState:1},
  {id:"waiting",tags:["waiting:w1"],readyState:1},
  {id:"untagged",tags:[],readyState:1},
  {id:"closed",tags:["family:f1"],readyState:3}
 ];
 for(const s of sockets){
  s.send=msg=>messages.push([s.id,msg]);
  s.close=code=>closed.push([s.id,code]);
 }
 const live=new FamilyHubLive({
  setWebSocketAutoResponse(){},
  getWebSockets:()=>sockets,
  getTags:s=>s.tags
 });
 const env={
  HUB_LIVE:{
   idFromName:id=>id,
   get:id=>({
    fetch:async(url,options)=>{
     requests.push({id,url});
     return live.fetch(new Request(url,options));
    }
   })
  }
 };
 return {live,env,messages,closed,requests};
}

test("signal reaches only matching family",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,["u1"],"f1");
 assert.deepEqual(s.messages,[
  ["family-one","hub-interactions"]
 ]);
});

test("other family session remains isolated",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,["u1"],"f2");
 assert.deepEqual(s.messages,[
  ["family-two","hub-interactions"]
 ]);
});

test("untagged socket is closed",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,["u1"],"f1");
 assert.deepEqual(s.closed,[["untagged",1008]]);
});

test("missing family is rejected",async()=>{
 const s=setup();
 const response=await s.live.fetch(new Request(
  "https://hub.internal/hub-interactions",
  {method:"POST"}
 ));
 assert.equal(response.status,400);
 assert.equal(s.messages.length,0);
});

test("unknown family receives no signal",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,["u1"],"unknown");
 assert.equal(s.messages.length,0);
});

test("duplicate recipients are deduplicated",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,["u1","u1",null],"f1");
 assert.equal(s.requests.length,1);
 assert.equal(s.messages.length,1);
});

test("empty recipients require no DO requests",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,[],"f1");
 assert.equal(s.requests.length,0);
});

test("missing family requires no DO requests",async()=>{
 const s=setup();
 await notifyHubInteractions(s.env,["u1"],null);
 assert.equal(s.requests.length,0);
});

test("missing live binding is safe",async()=>{
 await notifyHubInteractions({},["u1"],"f1");
});

test("failed delivery does not reject mutation workflow",async()=>{
 const s=setup();
 s.env.HUB_LIVE.get=()=>({
  fetch:async()=>new Response(null,{status:503})
 });
 await assert.doesNotReject(
  notifyHubInteractions(s.env,["u1"],"f1")
 );
});
