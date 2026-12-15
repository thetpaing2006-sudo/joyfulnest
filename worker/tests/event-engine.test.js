import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {familyPostEvent,memoryUploadEvent,finishMemoryUploadBatch,dispatchEvents} from '../src/event-engine.js';

const sql=name=>readFileSync(new URL('../migrations/'+name,import.meta.url),'utf8');
function fixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(sql('universal-notifications.sql'));
 raw.exec("INSERT INTO notifications VALUES ('old','other','f','actor','family_post','oldpost','2026-01-01','2026-01-02')");
 raw.exec(sql('memory-upload-notifications.sql'));
 assert.equal(raw.prepare("SELECT read_at FROM notifications WHERE id='old'").get().read_at,'2026-01-02');
 raw.exec(sql('event-outbox.sql'));
 raw.exec(`CREATE TABLE users(id TEXT,status TEXT);
 CREATE TABLE family_members(family_id TEXT,user_id TEXT,status TEXT,role TEXT);
 CREATE TABLE family_memory_albums(id TEXT,family_id TEXT,deletion_state TEXT NOT NULL DEFAULT 'active');
 CREATE TABLE family_hub_posts(id TEXT,family_id TEXT,deleted_at TEXT,visibility TEXT);
 INSERT INTO users VALUES ('actor','active'),('other','active'),('guest','active'),('removed','active'),('outsider','active');
 INSERT INTO family_members VALUES ('f','actor','active','owner'),('f','other','active','parent'),('f','guest','active','guest'),('f','removed','removed','parent'),('f2','outsider','active','owner');
 INSERT INTO family_memory_albums(id,family_id) VALUES ('album','f');
 INSERT INTO family_hub_posts VALUES ('post','f',NULL,'family');`);
 const db={
  prepare(query){return {bind(...params){return {run:async()=>query.includes('RETURNING recipient_user_id')?{results:raw.prepare(query).all(...params)}:{meta:{changes:raw.prepare(query).run(...params).changes}},all:async()=>({results:raw.prepare(query).all(...params)})}}}},
  async batch(stmts){raw.exec('BEGIN');try{const result=[];for(const s of stmts)result.push(await s.run());raw.exec('COMMIT');return result}catch(e){raw.exec('ROLLBACK');throw e}}
 };
 return {db,raw};
}
test('20 files in one batch produce one notification per eligible recipient; completion is idempotent',async()=>{
 const {db,raw}=fixture(),now=new Date().toISOString(),batchId=crypto.randomUUID();
 const args={familyId:'f',actorId:'actor',albumId:'album',batchId,now};
 for(let i=0;i<20;i++)await memoryUploadEvent(db,{...args,mediaId:crypto.randomUUID()}).run();
 assert.equal(raw.prepare("SELECT count(*) n FROM event_outbox").get().n,1);
 assert.equal(await dispatchEvents(db),0);
 const signals=[];
 await finishMemoryUploadBatch(db,args);
 await dispatchEvents(db,20,ids=>signals.push(...ids));
 await finishMemoryUploadBatch(db,args);
 await dispatchEvents(db,20,ids=>signals.push(...ids));
 assert.deepEqual(signals,['other']);
 const rows=raw.prepare("SELECT recipient_user_id,event_type,resource_id FROM notifications WHERE event_type='memory_upload'").all();
 assert.equal(rows.length,1);
 assert.equal(rows[0].recipient_user_id,'other');
 assert.equal(rows[0].resource_id,'album:actor:'+batchId);
 await memoryUploadEvent(db,{...args,mediaId:crypto.randomUUID()}).run();
 await dispatchEvents(db);
 assert.equal(raw.prepare("SELECT count(*) n FROM notifications WHERE event_type='memory_upload'").get().n,1);
 const second=crypto.randomUUID();
 await memoryUploadEvent(db,{...args,batchId:second,mediaId:crypto.randomUUID()}).run();
 await finishMemoryUploadBatch(db,{...args,batchId:second});
 await dispatchEvents(db);
 assert.equal(raw.prepare("SELECT count(*) n FROM notifications WHERE event_type='memory_upload'").get().n,2);
});
test('empty batch, wrong actor, lost browser fallback, standalone upload, and family posts',async()=>{
 const {db,raw}=fixture(),now=new Date().toISOString(),batchId=crypto.randomUUID();
 const args={familyId:'f',actorId:'actor',albumId:'album',batchId,now};
 await finishMemoryUploadBatch(db,args);
 assert.equal(await dispatchEvents(db),0);
 await memoryUploadEvent(db,{...args,mediaId:crypto.randomUUID()}).run();
 await finishMemoryUploadBatch(db,{...args,actorId:'other'});
 assert.equal(await dispatchEvents(db),0);
 raw.prepare("UPDATE event_outbox SET available_at=?").run(now);
 await dispatchEvents(db);
 await memoryUploadEvent(db,{...args,batchId:null,mediaId:crypto.randomUUID()}).run();
 await familyPostEvent(db,{...args,resourceId:'post'}).run();
 await dispatchEvents(db);
 assert.equal(raw.prepare("SELECT count(*) n FROM notifications WHERE event_type='memory_upload'").get().n,2);
 assert.equal(raw.prepare("SELECT count(*) n FROM notifications WHERE event_type='family_post' AND resource_id='post'").get().n,1);
});
