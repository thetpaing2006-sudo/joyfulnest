import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {handleFamilyWhiteboard} from "./family-whiteboard.js";

function setupDB(){
  const db=new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE families(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY, display_name TEXT NOT NULL);
    INSERT INTO families VALUES('f1','Family One'),('f2','Family Two');
    INSERT INTO users VALUES('u1','Owner One'),('u2','Member Two'),('u3','Other Family');
  `);
  db.exec(readFileSync(new URL("../migrations/0027_family_whiteboard.sql",import.meta.url),"utf8"));
  const wrap={
    prepare(sql){
      return {
        bind(...args){
          return {
            async first(){return db.prepare(sql).get(...args)||null;},
            async all(){return {results:db.prepare(sql).all(...args)};},
            async run(){const r=db.prepare(sql).run(...args);return {meta:{changes:r.changes}};}
          };
        }
      };
    }
  };
  return {db,env:{DB:wrap}};
}

const req=(path,method="GET",body)=>new Request("http://127.0.0.1:8792"+path,{
  method,
  headers:body?{"Content-Type":"application/json"}:{},
  body:body?JSON.stringify(body):undefined
});

test("rejects unauthenticated and guest access",async()=>{
  const {env}=setupDB();
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard"),env,null)).status,401);
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard"),env,{family_id:"f1",user_id:"u2",role:"guest"})).status,403);
});

test("returns 503 migration required before table exists on production host",async()=>{
  const db=new DatabaseSync(":memory:");
  const env={DB:{prepare(sql){return {bind(...args){return {async all(){return {results:db.prepare(sql).all(...args)};}};}};}}};
  const prodReq=new Request("https://joyfulnest.life/api/family/whiteboard");
  const res=await handleFamilyWhiteboard(prodReq,env,{family_id:"f1",user_id:"u1",role:"owner"});
  assert.equal(res.status,503);
  assert.equal((await res.json()).code,"WHITEBOARD_MIGRATION_REQUIRED");
});

test("create, pin, check, isolate across families, and enforce author/admin edit & delete",async()=>{
  const {env}=setupDB();
  const s1={family_id:"f1",user_id:"u1",role:"owner"};
  const s2={family_id:"f1",user_id:"u2",role:"child"};
  const sOther={family_id:"f2",user_id:"u3",role:"owner"};

  // Validation
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"   "}),env,s1)).status,400);
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"Buy milk",kind:"bogus"}),env,s1)).status,400);
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"Buy milk",color:"neon"}),env,s1)).status,400);

  // Create
  const c1=await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"Buy milk tonight",kind:"todo",color:"sage"}),env,s2);
  assert.equal(c1.status,201);
  const {id,item}=await c1.json();
  assert.equal(item.authorName,"Member Two");
  assert.equal(item.kind,"todo");
  assert.equal(item.color,"sage");
  assert.equal(item.pinned,false);
  assert.equal(item.completed,false);

  // Family isolation
  const listOther=await (await handleFamilyWhiteboard(req("/api/family/whiteboard"),env,sOther)).json();
  assert.equal(listOther.items.length,0);
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard/"+id,"PATCH",{pinned:true}),env,sOther)).status,404);
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard/"+id,"DELETE"),env,sOther)).status,404);

  // Member creates another note; child cannot edit/delete owner's note
  const c2=await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"Doctor at 10 AM",kind:"reminder",color:"amber",pinned:true}),env,s1);
  const {id:id2}=await c2.json();
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard/"+id2,"PATCH",{body:"Hacked"}),env,s2)).status,403);
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard/"+id2,"DELETE"),env,s2)).status,403);

  // Child CAN pin/complete family board item
  const check=await handleFamilyWhiteboard(req("/api/family/whiteboard/"+id,"PATCH",{completed:true,pinned:false}),env,s2);
  assert.equal(check.status,200);
  assert.equal((await check.json()).item.completed,true);

  // Pinned orders first
  const list1=await (await handleFamilyWhiteboard(req("/api/family/whiteboard"),env,s1)).json();
  assert.deepEqual(list1.items.map(x=>x.id),[id2,id]);

  // Owner (admin) can remove child's note (soft delete)
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard/"+id,"DELETE"),env,s1)).status,200);
  const listAfter=await (await handleFamilyWhiteboard(req("/api/family/whiteboard"),env,s1)).json();
  assert.deepEqual(listAfter.items.map(x=>x.id),[id2]);

  // Scheduled To-do stores dueDate, dueTime, and linkedEventId
  const c3=await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"Pay electric bill",kind:"todo",color:"amber",dueDate:"2026-12-25",dueTime:"09:30",linkedEventId:"ev-1"}),env,s1);
  assert.equal(c3.status,201);
  const j3=await c3.json();
  assert.equal(j3.item.dueDate,"2026-12-25");
  assert.equal(j3.item.dueTime,"09:30");
  assert.equal(j3.item.linkedEventId,"ev-1");
  assert.equal((await handleFamilyWhiteboard(req("/api/family/whiteboard","POST",{body:"Bad time",kind:"todo",dueTime:"99:99"}),env,s1)).status,400);
});
