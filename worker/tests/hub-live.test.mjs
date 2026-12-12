import assert from "node:assert/strict";
import {FamilyHubLive,connectHub,notifyHub} from "../src/hub-live.js";
globalThis.WebSocketRequestResponsePair=class {};
const channels=new Map(),messages=[];
const env={HUB_LIVE:{idFromName:id=>id,get:id=>channels.get(id)}};
for(const id of ["one","two"]){
 const live=new FamilyHubLive({setWebSocketAutoResponse(){},getWebSockets:()=>[{send:msg=>messages.push([id,msg])}]});
 channels.set(id,{fetch:(url,options)=>live.fetch(new Request(url,options))});
}
await notifyHub(env,"one");
assert.deepEqual(messages,[["one","refresh"]]);
for(const session of [null,{family_id:"one",role:"guest"}])assert.equal((await connectHub(new Request("https://example.org"),env,session)).status,403);
const client={close:code=>assert.equal(code,1008)};
new FamilyHubLive({setWebSocketAutoResponse(){}}).webSocketMessage(client,"refresh");
assert.equal(messages.length,1);
