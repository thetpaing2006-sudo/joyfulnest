import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(
 new URL("../../assets/js/registration.js",import.meta.url),
 "utf8"
);

const start=source.indexOf("function watchInbox(");
const end=source.indexOf("function openRecoveryReview(",start);
assert.ok(start>=0 && end>start);

function setup(inline=false){
 const window=new EventTarget();
 window.currentJoyfulnestUser={id:"u1",familyId:"f1"};

 const document=new EventTarget();
 document.hidden=false;

 const timers=new Map();
 const sockets=[];
 let seq=0;

 const addTimer=fn=>{
  const id=++seq;
  timers.set(id,fn);
  return id;
 };

 class WebSocket {
  static OPEN=1;
  constructor(){
   this.readyState=0;
   this.closed=false;
   sockets.push(this);
  }
  close(){
   this.closed=true;
   this.readyState=3;
  }
  send(){}
 }

 const context={
  window,document,Event,WebSocket,URL,Date,Math,
  navigator:{onLine:true},
  location:{
   href:"https://joyfulnest.life/",
   protocol:"https:"
  },
  setTimeout:addTimer,
  setInterval:addTimer,
  clearTimeout:id=>timers.delete(id),
  clearInterval:id=>timers.delete(id),
  console,
  T:en=>en
 };

 vm.runInNewContext(
  source.slice(start,end),context
 );

 const host={
  isConnected:true,
  querySelector:()=>null,
  closest:()=>null
 };

 const panel={
  hidden:false,
  querySelector:()=>null,
  remove(){}
 };

 context.watchInbox(host,inline,()=>{},panel);

 return {window,document,sockets,timers,panel};
}

test("expired session closes live socket",()=>{
 const x=setup();
 assert.equal(x.sockets.length,1);
 x.window.dispatchEvent(new Event("jn-session-expired"));
 assert.equal(x.sockets[0].closed,true);
 assert.equal(x.timers.size,0);
});

test("expired session cancels scheduled reconnect",()=>{
 const x=setup();
 x.sockets[0].onerror();
 assert.ok(x.timers.size>0);
 x.window.dispatchEvent(new Event("jn-session-expired"));
 assert.equal(x.timers.size,0);
});

test("online event cannot reconnect expired session",()=>{
 const x=setup();
 x.window.dispatchEvent(new Event("jn-session-expired"));
 x.window.dispatchEvent(new Event("online"));
 assert.equal(x.sockets.length,1);
});

test("pageshow cannot reconnect expired session",()=>{
 const x=setup();
 x.window.dispatchEvent(new Event("jn-session-expired"));
 x.window.dispatchEvent(new Event("pageshow"));
 assert.equal(x.sockets.length,1);
});

test("visibility change cannot reconnect expired session",()=>{
 const x=setup();
 x.window.dispatchEvent(new Event("jn-session-expired"));
 x.document.dispatchEvent(new Event("visibilitychange"));
 assert.equal(x.sockets.length,1);
});

test("waiting lobby socket also stops on expiry",()=>{
 const x=setup(true);
 x.window.dispatchEvent(new Event("jn-session-expired"));
 x.window.dispatchEvent(new Event("online"));
 assert.equal(x.sockets[0].closed,true);
 assert.equal(x.sockets.length,1);
 assert.equal(x.timers.size,0);
});

test("ordinary network failure still schedules reconnect",()=>{
 const x=setup();
 x.sockets[0].onerror();
 assert.ok(x.timers.size>0);
});

test("expired session clears notification panel",()=>{
 const x=setup();
 x.window.dispatchEvent(new Event("jn-session-expired"));
 assert.equal(x.panel.hidden,true);
});


test("live health uses original connection identity",()=>{
 const f=setup();
 const ws=f.sockets[0];
 ws.onmessage({data:"pong"});
 const health=f.window.JoyfulnestHubLiveHealth;
 assert.equal(health.userId,"u1");
 assert.equal(health.familyId,"f1");
 assert.equal(health.socket,ws);
});

test("family change rejects stale websocket pong",()=>{
 const f=setup();
 const ws=f.sockets[0];
 f.window.currentJoyfulnestUser.familyId="f2";
 ws.onmessage({data:"pong"});
 assert.equal(ws.closed,true);
 assert.equal(f.window.JoyfulnestHubLiveHealth,null);
});

test("role change rejects stale websocket pong",()=>{
 const f=setup();
 const ws=f.sockets[0];
 f.window.currentJoyfulnestUser.role="guest";
 ws.onmessage({data:"pong"});
 assert.equal(ws.closed,true);
 assert.equal(f.window.JoyfulnestHubLiveHealth,null);
});

test("user change rejects stale hub message",()=>{
 const f=setup();
 const ws=f.sockets[0];
 let received=0;
 f.window.addEventListener("jn-live-hub",()=>received++);
 f.window.currentJoyfulnestUser.id="u2";
 ws.onmessage({data:"hub"});
 assert.equal(received,0);
 assert.equal(ws.closed,true);
});

test("current connection accepts hub interactions",()=>{
 const f=setup();
 let received=0;
 f.window.addEventListener(
  "jn-live-hub-interactions",()=>received++
 );
 f.sockets[0].onmessage({data:"hub-interactions"});
 assert.equal(received,1);
});

test("logout rejects stale hub interactions",()=>{
 const f=setup();
 const ws=f.sockets[0];
 let received=0;
 f.window.addEventListener(
  "jn-live-hub-interactions",()=>received++
 );
 f.window.currentJoyfulnestUser=null;
 ws.onmessage({data:"hub-interactions"});
 assert.equal(received,0);
 assert.equal(ws.closed,true);
});

test("expired socket cannot restore live health",()=>{
 const f=setup();
 const ws=f.sockets[0];
 f.window.dispatchEvent(new Event("jn-session-expired"));
 ws.onmessage({data:"pong"});
 assert.equal(ws.closed,true);
 assert.equal(f.window.JoyfulnestHubLiveHealth,null);
});

test("waiting lobby retains independent identity",()=>{
 const f=setup(true);
 const ws=f.sockets[0];
 f.window.currentJoyfulnestUser=null;
 ws.onmessage({data:"pong"});
 assert.equal(ws.closed,false);
 assert.equal(f.window.JoyfulnestHubLiveHealth,undefined);
});
