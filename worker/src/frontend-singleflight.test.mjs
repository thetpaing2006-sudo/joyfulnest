import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source=readFileSync(
  new URL("../../assets/js/portal-api.js",import.meta.url),
  "utf8"
);

const HOME="/family/home?date=2026-12-16";
const MEMBERS="/family/members";

function setup(){
  const calls=[];
  const listeners=new Map();

  const window={
    currentJoyfulnestUser:{
      id:"u1",familyId:"f1",role:"owner"
    },
    addEventListener(name,fn){
      if(!listeners.has(name))listeners.set(name,[]);
      listeners.get(name).push(fn);
    },
    dispatchEvent(event){
      for(const fn of listeners.get(event.type)||[])fn(event);
    },
    location:{replace(){}}
  };

  vm.runInNewContext(source,{
    window,Headers,FormData,Blob,ArrayBuffer,Event,
    fetch:(url,options)=>new Promise((resolve,reject)=>{
      calls.push({url,options,resolve,reject});
    })
  });

  function finish(index,status=200){
    calls[index].resolve(new Response(
      JSON.stringify({members:[{id:"m1"}],value:1}),
      {status,headers:{"content-type":"application/json"}}
    ));
  }

  return {window,calls,finish,api:window.JoyfulnestAPI};
}

test("concurrent member reads share one fetch",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request(MEMBERS);
  assert.equal(x.calls.length,1);
  x.finish(0);
  await Promise.all([a,b]);
});

test("concurrent home reads share one fetch",async()=>{
  const x=setup();
  const a=x.api.request(HOME);
  const b=x.api.request(HOME);
  assert.equal(x.calls.length,1);
  x.finish(0);
  await Promise.all([a,b]);
});

test("completed response is not cached",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  x.finish(0);
  await a;
  const b=x.api.request(MEMBERS);
  assert.equal(x.calls.length,2);
  x.finish(1);
  await b;
});

test("callers receive independent payload objects",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request(MEMBERS);
  x.finish(0);
  const [p,q]=await Promise.all([a,b]);
  p.members[0].id="changed";
  assert.equal(q.members[0].id,"m1");
});

test("different dates remain independent",async()=>{
  const x=setup();
  const a=x.api.request(HOME);
  const b=x.api.request(
    "/family/home?date=2026-12-17"
  );
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("family switch rejects stale shared response",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  x.window.currentJoyfulnestUser={
    id:"u1",familyId:"f2",role:"owner"
  };
  const b=x.api.request(MEMBERS);
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await assert.rejects(a,e=>e.status===409);
  await b;
});

test("session event invalidates pending reads",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  x.window.dispatchEvent(new Event("jn-session-change"));
  const b=x.api.request(MEMBERS);
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await assert.rejects(a,e=>e.status===409);
  await b;
});

test("mutation invalidates earlier reads",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request("/family/profile",{
    method:"PATCH",body:{name:"Updated"}
  });
  x.finish(0);x.finish(1);
  await assert.rejects(a,e=>e.status===409);
  await b;
});

test("abortable requests remain independent",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS,{
    signal:new AbortController().signal
  });
  const b=x.api.request(MEMBERS,{
    signal:new AbortController().signal
  });
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("custom headers bypass deduplication",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS,{headers:{"X-Test":"a"}});
  const b=x.api.request(MEMBERS,{headers:{"X-Test":"a"}});
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("authentication requests remain independent",async()=>{
  const x=setup();
  const a=x.api.getCurrentUser();
  const b=x.api.getCurrentUser();
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("failed shared request can be retried",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request(MEMBERS);
  x.finish(0,503);
  const result=await Promise.allSettled([a,b]);
  assert.ok(result.every(r=>r.status==="rejected"));

  const c=x.api.request(MEMBERS);
  assert.equal(x.calls.length,2);
  x.finish(1);
  await c;
});


test("concurrent album reads share one fetch",async()=>{
  const x=setup();
  const a=x.api.request("/memory-albums");
  const b=x.api.request("/memory-albums");
  assert.equal(x.calls.length,1);
  x.finish(0);
  await Promise.all([a,b]);
});

test("concurrent memory reads share one fetch",async()=>{
  const x=setup();
  const a=x.api.listMemories();
  const b=x.api.listMemories();
  assert.equal(x.calls.length,1);
  x.finish(0);
  await Promise.all([a,b]);
});

test("same memory offset shares one fetch",async()=>{
  const x=setup();
  const a=x.api.request("/memories?offset=100");
  const b=x.api.request("/memories?offset=100");
  assert.equal(x.calls.length,1);
  x.finish(0);
  await Promise.all([a,b]);
});

test("different memory offsets remain independent",async()=>{
  const x=setup();
  const a=x.api.request("/memories?offset=100");
  const b=x.api.request("/memories?offset=200");
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("fresh memory requests remain independent",async()=>{
  const x=setup();
  const a=x.api.listMemories({fresh:true});
  const b=x.api.listMemories({fresh:true});
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("fresh album requests remain independent",async()=>{
  const x=setup();
  const a=x.api.request("/memory-albums?fresh=1");
  const b=x.api.request("/memory-albums?fresh=1");
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b]);
});

test("memory family switch rejects stale pagination",async()=>{
  const x=setup();
  const a=x.api.listMemories();
  x.window.currentJoyfulnestUser.familyId="f2";
  x.calls[0].resolve(new Response(
    JSON.stringify({memories:[],nextOffset:100}),
    {headers:{"content-type":"application/json"}}
  ));
  await assert.rejects(a,e=>e.status===409);
  assert.equal(x.calls.length,1);
});

test("memory role mutation rejects stale pagination",async()=>{
  const x=setup();
  const a=x.api.listMemories({fresh:true});
  x.window.currentJoyfulnestUser.role="guest";
  x.calls[0].resolve(new Response(
    JSON.stringify({memories:[],nextOffset:100}),
    {headers:{"content-type":"application/json"}}
  ));
  await assert.rejects(a,e=>e.status===409);
  assert.equal(x.calls.length,1);
});


test("presence heartbeat preserves pending reads",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request("/family/presence",{
    method:"POST",body:{active:true}
  });
  const c=x.api.request(MEMBERS);
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b,c]);
});

test("editorial heartbeat preserves pending reads",async()=>{
  const x=setup();
  const a=x.api.listMemories();
  const b=x.api.request("/family/appearance",{
    method:"POST",body:{action:"presence"}
  });
  const c=x.api.listMemories();
  assert.equal(x.calls.length,2);
  x.finish(0);x.finish(1);
  await Promise.all([a,b,c]);
});

test("appearance mutations still invalidate reads",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request("/family/appearance",{
    method:"POST",body:{action:"update"}
  });
  x.finish(0);x.finish(1);
  await assert.rejects(a,e=>e.status===409);
  await b;
});

test("presence exception rejects extra mutation fields",async()=>{
  const x=setup();
  const a=x.api.request(MEMBERS);
  const b=x.api.request("/family/appearance",{
    method:"POST",body:{action:"presence",theme:"dark"}
  });
  x.finish(0);x.finish(1);
  await assert.rejects(a,e=>e.status===409);
  await b;
});

test("successful memory pagination preserves context",async()=>{
  const x=setup();
  const a=x.api.listMemories();

  x.calls[0].resolve(new Response(
    JSON.stringify({memories:[{id:"m1"}],nextOffset:100}),
    {headers:{"content-type":"application/json"}}
  ));

  await new Promise(resolve=>setImmediate(resolve));

  assert.equal(x.calls.length,2);
  assert.equal(x.calls[1].url,"/api/memories?offset=100");

  x.calls[1].resolve(new Response(
    JSON.stringify({memories:[{id:"m2"}]}),
    {headers:{"content-type":"application/json"}}
  ));

  const photos=await a;
  assert.equal(photos.length,2);
  assert.equal(photos[0].id,"m1");
  assert.equal(photos[1].id,"m2");
});


test("stale protected success is rejected",async()=>{
 const f=setup();
 const pending=f.api.request("/family/test-context");
 const rejected=assert.rejects(pending,/Request context changed/);
 f.window.currentJoyfulnestUser.familyId="f2";
 f.window.dispatchEvent(new Event("jn-session-change"));
 f.finish(0,200);
 await rejected;
});

test("stale 401 cannot expire new family session",async()=>{
 const f=setup();
 let expired=0;
 f.window.addEventListener("jn-session-expired",()=>expired++);
 const pending=f.api.request("/family/test-context");
 const rejected=assert.rejects(pending,/Request context changed/);
 f.window.currentJoyfulnestUser.familyId="f2";
 f.window.dispatchEvent(new Event("jn-session-change"));
 f.finish(0,401);
 await rejected;
 assert.equal(expired,0);
});

test("current 401 still expires session",async()=>{
 const f=setup();
 let expired=0;
 f.window.addEventListener("jn-session-expired",()=>expired++);
 const pending=f.api.request("/family/test-context");
 const rejected=assert.rejects(pending);
 f.finish(0,401);
 await rejected;
 assert.equal(expired,1);
});

test("family round trip rejects previous response",async()=>{
 const f=setup();
 const pending=f.api.request("/family/test-context");
 const rejected=assert.rejects(pending,/Request context changed/);
 for(const familyId of ["f2","f1"]){
  f.window.currentJoyfulnestUser.familyId=familyId;
  f.window.dispatchEvent(new Event("jn-session-change"));
 }
 f.finish(0);
 await rejected;
});

test("role change rejects previous response",async()=>{
 const f=setup();
 const pending=f.api.request("/family/test-context");
 const rejected=assert.rejects(pending,/Request context changed/);
 f.window.currentJoyfulnestUser.role="guest";
 f.finish(0);
 await rejected;
});

test("logout rejects previous protected response",async()=>{
 const f=setup();
 const pending=f.api.request("/family/test-context");
 const rejected=assert.rejects(pending,/Request context changed/);
 f.window.currentJoyfulnestUser=null;
 f.window.dispatchEvent(new Event("jn-session-change"));
 f.finish(0);
 await rejected;
});
