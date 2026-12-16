import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(
 new URL("../../app.js",import.meta.url),"utf8"
);

const start=source.indexOf("function refreshVisibleHubInteractions(){");
const end=source.indexOf('window.addEventListener("jn-live-hub-interactions"',start);
const recoveryStart=source.indexOf("let hubInteractionRecoveryTimer;");
const recoveryEnd=source.indexOf("let hubInteractionLastPoll=0;",recoveryStart);

assert.ok(start>=0&&end>start);
assert.ok(recoveryStart>=0&&recoveryEnd>recoveryStart);

function setup(){
 let timer,requests=0,keyboard=false,typing=false,visible=true;
 const listeners=new Map();
 const panel={
  dataset:{},
  getBoundingClientRect:()=>visible
   ? {top:10,bottom:100}
   : {top:900,bottom:1000},
  getClientRects:()=>[{}],
  dispatchEvent(){
   requests++;
   delete panel.dataset.refreshPending;
  }
 };
 const document={
  hidden:false,
  body:{classList:{contains:()=>keyboard}},
  activeElement:{matches:()=>typing},
  addEventListener(){},
  querySelectorAll(selector){
   return selector.includes("data-refresh-pending")
    ? panel.dataset.refreshPending==="true"?[panel]:[]
    : [panel];
  }
 };
 const window={
  currentJoyfulnestUser:{id:"u1",familyId:"f1"},
  addEventListener(name,fn){listeners.set(name,fn)}
 };
 const context=vm.createContext({
  window,document,innerHeight:800,Event,
  setTimeout(fn){timer=fn;return 1},
  clearTimeout(){timer=null}
 });
 vm.runInContext(
  source.slice(start,end)+source.slice(recoveryStart,recoveryEnd),
  context
 );
 return {
  panel,document,window,
  keyboard(v){keyboard=v},
  typing(v){typing=v},
  visible(v){visible=v},
  refresh(){vm.runInContext("refreshVisibleHubInteractions()",context)},
  recover(){
   vm.runInContext("recoverPendingHubInteractions()",context);
   timer?.();
  },
  change(){listeners.get("jn-session-change")()},
  count(){return requests}
 };
}

test("visible interaction refreshes",()=>{
 const s=setup();s.refresh();
 assert.equal(s.count(),1);
});

test("offscreen interaction is deferred",()=>{
 const s=setup();s.visible(false);s.refresh();
 assert.equal(s.count(),0);
 assert.equal(s.panel.dataset.refreshPending,"true");
});

test("scroll into view recovers pending interaction",()=>{
 const s=setup();s.visible(false);s.refresh();
 s.visible(true);s.recover();
 assert.equal(s.count(),1);
});

test("keyboard blocks pending recovery",()=>{
 const s=setup();s.panel.dataset.refreshPending="true";
 s.keyboard(true);s.recover();
 assert.equal(s.count(),0);
 s.keyboard(false);s.recover();
 assert.equal(s.count(),1);
});

test("typing blocks pending recovery",()=>{
 const s=setup();s.panel.dataset.refreshPending="true";
 s.typing(true);s.recover();
 assert.equal(s.count(),0);
 s.typing(false);s.recover();
 assert.equal(s.count(),1);
});

test("hidden browser blocks recovery",()=>{
 const s=setup();s.panel.dataset.refreshPending="true";
 s.document.hidden=true;s.recover();
 assert.equal(s.count(),0);
});

test("session change clears pending interaction",()=>{
 const s=setup();s.panel.dataset.refreshPending="true";
 s.change();s.recover();
 assert.equal(s.count(),0);
});

test("no pending interaction means no request",()=>{
 const s=setup();s.recover();
 assert.equal(s.count(),0);
});
