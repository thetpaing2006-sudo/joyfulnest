import assert from "node:assert/strict";
import {FamilyHubLive,connectHub,notifyHub} from "../src/hub-live.js";
globalThis.WebSocketRequestResponsePair=class {};
const channels=new Map(),messages=[];
const env={HUB_LIVE:{idFromName:id=>id,get:id=>channels.get(id)}};
for(const id of ["one","two"]){
 const socket={readyState:1,send:msg=>messages.push([id,msg])};
 const closed=[];
 const untagged={readyState:1,send:()=>assert.fail("Untagged socket received a signal"),close:code=>closed.push(code)};
 const live=new FamilyHubLive({setWebSocketAutoResponse(){},getWebSockets:()=>[socket,untagged],getTags:s=>s===socket?["family:"+id]:[]});
 channels.set(id,{fetch:async(url,options)=>{const response=await live.fetch(new Request(url,options));assert.deepEqual(closed,[1008]);return response;}});
}
await notifyHub(env,"one");
assert.deepEqual(messages,[["one","refresh"]]);
for(const session of [null,{family_id:"one",role:"guest"}])assert.equal((await connectHub(new Request("https://example.org"),env,session)).status,403);
const client={close:code=>assert.equal(code,1008)};
new FamilyHubLive({setWebSocketAutoResponse(){}}).webSocketMessage(client,"refresh");
assert.equal(messages.length,1);
