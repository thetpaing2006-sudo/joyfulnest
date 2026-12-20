import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {chooseMemorySlides,pickMemoryFrameV2,frameReason,anniversarySQL} from "./memory-election-v2.js";

const TODAY="2026-12-20";
const p=(id,albumId,extra={})=>({id,albumId,createdAt:"2024-01-01",...extra});
test("anniversary first using actual photo date, not date of upload; album date only when photo date absent",()=>{
 assert.equal(frameReason(p("x","a",{photoDate:"2022-12-20",createdAt:"2026-12-18"}),TODAY),"on_this_day");
 assert.equal(frameReason(p("x","a",{photoDate:"2022-01-01",momentDate:"2024-12-20"}),TODAY),"meaningful");
 assert.equal(frameReason(p("x","a",{momentDate:"2024-12-20"}),TODAY),"on_this_day");
 assert.equal(frameReason(p("x","a",{createdAt:"2024-12-20"}),TODAY),"rediscover");
 assert.equal(frameReason(p("x","a"),TODAY,new Map([["a","birthday"]])),"birthday");
});
test("deterministic daily selection, diversity, cooldown, and bounded adaptive count",()=>{
 const rows=[];
 for(let i=0;i<12;i++)rows.push(p("a"+i,"a",{photoDate:"2023-12-20"}));
 for(let a of ["b","c","d"])for(let i=0;i<4;i++)rows.push(p(a+i,a,{createdAt:"2026-12-18"}));
 const prior=[{day:"2026-12-19",slides:[{id:"b0"},{id:"b1"},{id:"c0"}]}];
 const slides=chooseMemorySlides(rows,TODAY,prior);
 assert.equal(slides.length,8);assert.equal(slides[0].reason,"on_this_day");
 assert.deepEqual(slides.map(s=>s.id),chooseMemorySlides([...rows].reverse(),TODAY,prior).map(s=>s.id));
 assert.equal(new Set(slides.map(s=>s.id)).size,8);
 for(let album of ["a","b","c","d"])assert.ok(slides.filter(s=>s.albumId===album).length<=2);
 assert.ok(!slides.some(s=>["b0","b1","c0"].includes(s.id)));
 assert.equal(chooseMemorySlides(rows.filter(s=>s.albumId==="b"),TODAY).length,4);
 assert.equal(chooseMemorySlides([],TODAY).length,0);
 assert.equal(chooseMemorySlides(rows.filter(s=>s.albumId==="b"||s.albumId==="c"),TODAY).length,6);
});
function fixture(index=true){
 const sql=new DatabaseSync(":memory:"),calls=[];
 sql.exec(`
 CREATE TABLE family_memory_albums(id TEXT PRIMARY KEY,family_id TEXT,name TEXT,moment_date TEXT,about_notes TEXT,created_at TEXT,deletion_state TEXT);
 CREATE INDEX albums_family ON family_memory_albums(family_id,id);
 CREATE TABLE family_media(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,uploaded_by TEXT,media_type TEXT,moderation_status TEXT,created_at TEXT,photo_date TEXT,caption TEXT);
 CREATE INDEX idx_media_album_summary ON family_media(family_id,album_id,moderation_status,media_type,created_at DESC,id DESC);
 CREATE INDEX idx_family_media_gallery ON family_media(family_id,moderation_status,created_at DESC);
 CREATE TABLE users(id TEXT PRIMARY KEY,display_name TEXT,status TEXT);
 CREATE TABLE family_members(family_id TEXT,user_id TEXT,status TEXT,PRIMARY KEY(family_id,user_id));
 CREATE TABLE family_calendar_events(family_id TEXT,linked_album_id TEXT,type TEXT,visibility TEXT,event_date TEXT,deleted_at TEXT);
 CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL,scope TEXT,family_id TEXT,updated_at TEXT);
 CREATE TABLE private_room_media(id TEXT,owner_user_id TEXT,family_id TEXT,photo_date TEXT);
 INSERT INTO private_room_media VALUES ('private-diary','u','f','2023-12-20');
 INSERT INTO users VALUES ('u','Alex','active'),('other','Other Family','active'),('former','Former member','active');
 INSERT INTO family_members VALUES ('f','u','active'),('foreign','other','active');
 INSERT INTO family_memory_albums VALUES
 ('a','f','Trip','2023-12-20','Family memory','2023-01-01','active'),
 ('b','f','Daily life',NULL,NULL,'2024-01-01','active'),
 ('c','f','Celebration',NULL,NULL,'2024-01-01','active'),
 ('dead','f','Deleting',NULL,NULL,'2024-01-01','deleting'),
 ('other','foreign','Other',NULL,NULL,'2024-01-01','active');
 INSERT INTO family_calendar_events VALUES ('f','c','birthday','private','2026-12-20',NULL);
 `);
 const insert=sql.prepare("INSERT INTO family_media VALUES (?,?,?,?,?,?,?,?,?)");
 for(const [id,album,family,user,type,status,date,photoDate] of [
 ["ann","a","f","u","image","approved","2024-01-01","2023-12-20"],
 ["ann2","a","f","u","image","approved","2025-01-01",null],
 ["photo-b1","b","f","u","image","approved","2026-12-19",null],
 ["photo-b2","b","f","former","image","approved","2024-06-01",null],
 ["photo-c1","c","f","u","image","approved","2024-02-01",null],
 ["photo-c2","c","f","u","image","approved","2024-03-01",null],
 ["photo-c3","c","f","u","image","approved","2024-04-01",null],
 ["pending","a","f","u","image","pending_review","2024-01-01","2023-12-20"],
 ["video","a","f","u","video","approved","2024-01-01","2023-12-20"],
 ["deleted","dead","f","u","image","approved","2024-01-01","2023-12-20"],
 ["foreign","other","foreign","other","image","approved","2024-01-01","2023-12-20"],
 ["mismatch","other","f","u","image","approved","2024-01-01","2023-12-20"],
 ["unfiled",null,"f","u","image","approved","2024-01-01","2023-12-20"]])insert.run(id,family,album,user,type,status,date,photoDate,"");
 if(index)sql.exec(readFileSync(new URL("../migrations/0021_memory_frame_anniversary_index.sql",import.meta.url),"utf8"));
 const db={prepare(query){return {bind(...args){return {
  all:async()=>{calls.push(query);return {results:sql.prepare(query).all(...args)}},
  first:async()=>{calls.push(query);return sql.prepare(query).get(...args)},
  run:async()=>{calls.push(query);const result=sql.prepare(query).run(...args);return {meta:{changes:Number(result.changes)}}}
 }}}},batch:async statements=>Promise.all(statements.map(s=>s.all()))};
 return {sql,db,calls};
}
test("production-shaped D1 queries honor family, active album, image, approved and private-room separation",async()=>{
 const {sql,db,calls}=fixture();
 try{
  const plan=sql.prepare("EXPLAIN QUERY PLAN "+anniversarySQL).all("f","12-20",TODAY);
  assert.ok(plan.some(r=>r.detail.includes("idx_memory_frame_anniversary")));
  const first=await pickMemoryFrameV2(db,"f",TODAY);
  assert.equal(first.version,2);assert.equal(first.slides.length,6);
  assert.equal(first.slides[0].reason,"on_this_day");
  for(const id of ["pending","video","deleted","foreign","mismatch","private-diary","unfiled"])assert.ok(!first.slides.some(r=>r.id===id),id);
  assert.ok(!first.slides.some(r=>r.reason==="birthday"),"private calendar event is not a reason");
  assert.equal(first.slides.find(r=>r.id==="ann").contributorName,"Alex");
  assert.equal(first.slides.find(r=>r.id==="photo-b2")?.contributorName,"");
  assert.ok(calls.length<=30,"bounded first-day candidate statements");
  calls.length=0;
  sql.prepare("UPDATE users SET display_name='Alex updated' WHERE id='u'").run();
  const second=await pickMemoryFrameV2(db,"f",TODAY);
  assert.deepEqual(second.slides.map(r=>r.id),first.slides.map(r=>r.id));
  assert.equal(second.slides.find(r=>r.id==="ann").contributorName,"Alex updated");
  assert.equal(calls.length,2,"same-day slate should read history and revalidate only");
  const cachedPlan=sql.prepare("EXPLAIN QUERY PLAN "+calls[1]).all("f",...second.slides.map(p=>p.id));
  assert.ok(cachedPlan.some(r=>r.detail.includes("SEARCH m USING INDEX")&&r.detail.includes("id=?")),JSON.stringify(cachedPlan));

  sql.prepare("UPDATE family_media SET moderation_status='blocked' WHERE id=?").run(first.slides[0].id);
  const recovered=await pickMemoryFrameV2(db,"f",TODAY);
  assert.ok(!recovered.slides.some(r=>r.id===first.slides[0].id));
  assert.ok(first.slides.slice(1).every(p=>recovered.slides.some(r=>r.id===p.id)));
  assert.ok(!sql.prepare("SELECT value_json FROM app_settings WHERE family_id='f'").get().value_json.includes("Alex"));
  const foreign=await pickMemoryFrameV2(db,"foreign",TODAY);
  assert.deepEqual(foreign.slides.map(r=>r.id),["foreign"]);
 }finally{sql.close()}
});
test("absent index safely falls back without storing a selection or scanning photo dates",async()=>{
 const {sql,db}=fixture(false);
 try{assert.equal(await pickMemoryFrameV2(db,"f",TODAY),null);assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM app_settings").get().n,0)}
 finally{sql.close()}
});
