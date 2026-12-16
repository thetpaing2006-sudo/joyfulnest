import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(
 new URL("../../app.js",import.meta.url),"utf8"
);

const start=source.indexOf("let hubInteractionLastPoll=0;");
const end=source.indexOf(
 'window.addEventListener("jn-session-expired",()=>clearInterval(hubInteractionTimer))',
 start
);

assert.ok(start>=0&&end>start,"Polling source not found");

function setup(){
 let now=1000000,tick,requests=0;
 const listeners=new Map();
 const user={id:"u1",familyId:"f1",role:"owner"};
 const window={
  currentJoyfulnestUser:user,
  JoyfulnestHubLiveHealth:null,
  addEventListener(name,fn){listeners.set(name,fn)}
 };
 const document={hidden:false};
 const navigator={onLine:true};
 const context=vm.createContext({
  window,document,navigator,
  Date:{now:()=>now},
  setInterval(fn){tick=fn;return 1},
  refreshVisibleHubInteractions(){requests++}
 });

 vm.runInContext(source.slice(start,end),context);

 function healthy(){
  window.JoyfulnestHubLiveHealth={
   userId:user.id,
   familyId:user.familyId,
   role:user.role,
   pongAt:now,
   interactionCapability:true,
   socket:{readyState:1}
  };
 }

 return {
  window,document,navigator,user,healthy,
  advance(ms){now+=ms},
  tick(){tick()},
  count(){return requests},
  isHealthy(){
   return vm.runInContext(
    "hubInteractionLiveHealthy()",context
   )
  },
  sessionChange(){listeners.get("jn-session-change")()}
 };
}

test("healthy connection uses 300-second interval",()=>{
 const s=setup();
 s.healthy();s.tick();
 for(let i=0;i<14;i++){
  s.advance(20000);s.healthy();s.tick();
 }
 assert.equal(s.count(),1);
 s.advance(20000);s.healthy();s.tick();
 assert.equal(s.count(),2);
});

test("disconnected connection uses 20-second interval",()=>{
 const s=setup();
 s.tick();s.advance(20000);s.tick();
 assert.equal(s.count(),2);
});

test("stale pong restores fallback",()=>{
 const s=setup();
 s.healthy();s.tick();
 s.advance(80000);s.tick();
 assert.equal(s.count(),2);
});

test("closed socket is unhealthy",()=>{
 const s=setup();s.healthy();
 s.window.JoyfulnestHubLiveHealth.socket.readyState=3;
 assert.equal(s.isHealthy(),false);
});

test("offline browser is unhealthy",()=>{
 const s=setup();s.healthy();
 s.navigator.onLine=false;
 assert.equal(s.isHealthy(),false);
});

test("family mismatch is unhealthy",()=>{
 const s=setup();s.healthy();
 s.user.familyId="f2";
 assert.equal(s.isHealthy(),false);
});

test("role mismatch is unhealthy",()=>{
 const s=setup();s.healthy();
 s.user.role="guest";
 assert.equal(s.isHealthy(),false);
});

test("user mismatch is unhealthy",()=>{
 const s=setup();s.healthy();
 s.user.id="u2";
 assert.equal(s.isHealthy(),false);
});

test("hidden browser does not poll",()=>{
 const s=setup();
 s.document.hidden=true;s.tick();
 assert.equal(s.count(),0);
});

test("signed-out browser does not poll",()=>{
 const s=setup();
 s.window.currentJoyfulnestUser=null;s.tick();
 assert.equal(s.count(),0);
});

test("session change clears connection health",()=>{
 const s=setup();s.healthy();
 s.sessionChange();
 assert.equal(s.window.JoyfulnestHubLiveHealth,null);
 assert.equal(s.isHealthy(),false);
});

test("connection recovery restores slow polling",()=>{
 const s=setup();
 s.tick();s.advance(20000);s.tick();
 s.healthy();s.advance(20000);s.tick();
 assert.equal(s.count(),2);
});


test("legacy backend retains fast polling",()=>{
 const s=setup();
 s.healthy();
 delete s.window.JoyfulnestHubLiveHealth.interactionCapability;
 assert.equal(s.isHealthy(),false);
 s.tick();s.advance(20000);s.tick();
 assert.equal(s.count(),2);
});

test("unsupported capability retains fallback",()=>{
 const s=setup();
 s.healthy();
 s.window.JoyfulnestHubLiveHealth.interactionCapability=false;
 assert.equal(s.isHealthy(),false);
});
