import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";

const source = readFileSync(
  new URL("../../assets/js/portal-api.js", import.meta.url),
  "utf8"
);

function setup(status=401, user={id:"u1",familyId:"f1"}) {
  const calls=[];
  const events=[];
  const redirects=[];

  const window={
    currentJoyfulnestUser:user,
    dispatchEvent:e=>events.push(e.type),
    location:{replace:url=>redirects.push(url)}
  };

  const context={
    window, Headers, FormData, Blob, ArrayBuffer, Event,
    fetch:async(url,options)=>{
      calls.push(url);
      return new Response(
        JSON.stringify({error:"Unauthorized"}),
        {
          status,
          headers:{"content-type":"application/json"}
        }
      );
    }
  };

  vm.runInNewContext(source,context);

  return {
    window,context,calls,events,redirects,
    api:window.JoyfulnestAPI
  };
}

test("active family 401 expires session",async()=>{
  const x=setup();
  await assert.rejects(x.api.request("/family/home"));
  assert.deepEqual(x.redirects,["/"]);
  assert.deepEqual(x.events,["jn-session-expired"]);
});

test("concurrent 401 redirects only once",async()=>{
  const x=setup();
  await Promise.allSettled([
    x.api.request("/family/home"),
    x.api.request("/family/hub/posts")
  ]);
  assert.equal(x.redirects.length,1);
  assert.equal(x.events.length,1);
});

test("expired session blocks further HTTP requests",async()=>{
  const x=setup();
  await assert.rejects(x.api.request("/family/home"));
  await assert.rejects(x.api.request("/family/hub/posts"));
  assert.equal(x.calls.length,1);
});

test("incorrect login password does not expire session",async()=>{
  const x=setup();
  await assert.rejects(x.api.login({password:"wrong"}));
  assert.equal(x.redirects.length,0);
});

test("public session check does not redirect repeatedly",async()=>{
  const x=setup(401,null);
  await assert.rejects(x.api.getCurrentUser());
  assert.equal(x.redirects.length,0);
});

test("503 preserves normal error handling",async()=>{
  const x=setup(503);
  await assert.rejects(x.api.request("/family/home"));
  assert.equal(x.redirects.length,0);
});

test("403 does not expire valid session",async()=>{
  const x=setup(403);
  await assert.rejects(x.api.request("/family/home"));
  assert.equal(x.redirects.length,0);
});

test("network failure does not expire session",async()=>{
  const x=setup();
  x.context.fetch=async()=>{
    throw new Error("Network unavailable");
  };
  await assert.rejects(x.api.request("/family/home"));
  assert.equal(x.redirects.length,0);
});

test("stale response cannot expire another family",async()=>{
  const x=setup();
  const pending=x.api.request("/family/home");
  x.window.currentJoyfulnestUser={
    id:"u1",familyId:"f2"
  };
  await assert.rejects(pending);
  assert.equal(x.redirects.length,0);
});

test("notification 401 expires active session",async()=>{
  const x=setup();
  await assert.rejects(
    x.api.request("/auth/notifications")
  );
  assert.equal(x.redirects.length,1);
});
