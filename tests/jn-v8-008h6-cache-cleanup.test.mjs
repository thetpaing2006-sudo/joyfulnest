// Local SQLite + R2 double: no real object deletion or Cloudflare calls.
// Rehearse legacy cache schema compatibility without migration 0022.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {photoKey,expireCache,savePhoto,recoverPendingCache,archivePilot,purgeDeletedMediaCache,releaseRecoveryCache} from '../worker/src/photo-r2-pilot.js';
const day=86400000;
function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 for(const n of ['0013_photo_r2_pilot.sql','0014_drive_request_budget.sql'])
  db.exec(readFileSync(new URL('../worker/migrations/'+n,import.meta.url),'utf8'));
 db.exec("CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json TEXT,scope TEXT,family_id TEXT,updated_at TEXT)");
 const calls={delete:[],put:[]};let failDelete=false,afterSelect=null;
 const wrap={prepare(sql){return {bind(...args){return {
  first:async()=>{const r=db.prepare(sql).get(...args)??null;if(afterSelect)await afterSelect(sql,r);return r;},
  all:async()=>{const results=db.prepare(sql).all(...args);if(afterSelect)await afterSelect(sql,results);return {results};},
  run:async()=>({success:true,meta:{changes:Number(db.prepare(sql).run(...args).changes)}})
 };}};}};
 const get=key=>db.prepare("SELECT * FROM photo_r2_pilot_objects WHERE object_key=?").get(key)??null;
 const env={DB:wrap,PHOTO_R2_PILOT:'true',PHOTOS:{
  async delete(key){assert.equal(get(key)?.state,'deleting','deletion must own a durable claim');calls.delete.push(key);if(failDelete)throw Error('synthetic delete failure');},
  async put(key,stream){assert.equal(get(key)?.state,'pending');calls.put.push(key);await stream.cancel();}
 }};
 const seed=({family='family1',media='media1',kind='viewer',drive='drive1',bytes=10,state='ready',expiry=0}={})=>{
  const key=photoKey(family,media,kind,drive);
  db.prepare("INSERT INTO photo_r2_pilot_objects VALUES(?,?,?,?,?,?,?,?)").run(key,family,media,kind,bytes,drive,state,expiry);
  return key;
 };
 const expires=(key,expiry)=>db.prepare("UPDATE photo_r2_pilot_objects SET expires_at=? WHERE object_key=?").run(expiry,key);
 const setting=(key,value,time='now')=>db.prepare("INSERT INTO app_settings VALUES(?,?,'platform',NULL,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at").run(key,JSON.stringify(value),time);
 const activity=(family,time)=>setting('platform.storage.activity:'+family,true,new Date(time).toISOString());
 const policy=()=>setting('platform.storage.policy.v1',{r2MB:2,familyMB:1,thumbnailMB:1});
 return {db,env,calls,get,seed,expires,activity,policy,failDelete:v=>failDelete=v,afterSelect:fn=>afterSelect=fn};
}
const image=()=>new Blob([new Uint8Array(100000)],{type:'image/jpeg'});
test('08H.6 expired sweep skips a row renewed after candidate selection',async t=>{
 const h=fixture(t),key=h.seed(),fresh=Date.now()+day;
 h.afterSelect((sql,rows)=>{if(sql.includes('ORDER BY expires_at LIMIT 100')&&rows.length){h.expires(key,fresh);}});
 await expireCache(h.env,false);assert.deepEqual(h.calls.delete,[]);assert.equal(h.get(key).state,'ready');assert.equal(h.get(key).expires_at,fresh);
});
test('08H.6 unchanged expired candidate still cleans up; future entry remains',async t=>{
 const h=fixture(t),expired=h.seed(),fresh=h.seed({media:'media2',expiry:Date.now()+day});
 await expireCache(h.env,false);assert.deepEqual(h.calls.delete,[expired]);assert.equal(h.get(expired),null);assert.equal(h.get(fresh).state,'ready');
});
test('08H.6 inactive sweep rechecks recent family activity before claiming',async t=>{
 const h=fixture(t),key=h.seed({expiry:Date.now()+day});h.activity('family1',Date.now()-91*day);
 h.afterSelect((sql,rows)=>{if(sql.includes('SELECT o.object_key')&&rows.length)h.activity('family1',Date.now());});
 await expireCache(h.env);assert.deepEqual(h.calls.delete,[]);assert.equal(h.get(key).state,'ready');
 h.afterSelect(null);h.activity('family1',Date.now()-91*day);
 await expireCache(h.env);assert.deepEqual(h.calls.delete,[key]);assert.equal(h.get(key),null);
});
test('08H.6 inactive sweep also skips a row independently renewed after selection',async t=>{
 const h=fixture(t),key=h.seed({expiry:Date.now()+day});h.activity('family1',Date.now()-91*day);const renewed=Date.now()+2*day;
 h.afterSelect((sql,rows)=>{if(sql.includes('SELECT o.object_key')&&rows.length)h.expires(key,renewed);});
 await expireCache(h.env);assert.deepEqual(h.calls.delete,[]);assert.equal(h.get(key).expires_at,renewed);
});
test('08H.6 legacy replacement of an expired key cannot overwrite a concurrently renewed cache',async t=>{
 const h=fixture(t),key=h.seed(),renewed=Date.now()+day;
 h.afterSelect((sql,row)=>{if(sql.startsWith('SELECT object_key,state,expires_at')&&row)h.expires(key,renewed);});
 assert.equal(await savePhoto(h.env,'family1','media1','viewer',image(),'drive1'),false);
 assert.deepEqual(h.calls,{delete:[],put:[]});assert.equal(h.get(key).expires_at,renewed);
});
test('08H.6 capacity eviction cannot delete another family newly renewed cache',async t=>{
 const h=fixture(t);h.policy();const key=h.seed({family:'family2',bytes:950000}),renewed=Date.now()+day;
 h.afterSelect((sql,rows)=>{if(sql.includes('LIMIT 8')&&rows.length)h.expires(key,renewed);});
 assert.equal(await savePhoto(h.env,'family1','new','viewer',image(),'new-drive'),false);
 assert.deepEqual(h.calls,{delete:[],put:[]});assert.equal(h.get(key).expires_at,renewed);
});
test('08H.6 same-family partition capacity eviction requires the observed expiry',async t=>{
 const h=fixture(t);h.policy();const key=h.seed({bytes:950000,expiry:Date.now()+day}),renewed=Date.now()+2*day;
 h.afterSelect((sql,rows)=>{if(sql.includes('LIMIT 8')&&rows.length)h.expires(key,renewed);});
 assert.equal(await savePhoto(h.env,'family1','new','viewer',image(),'new-drive'),false);
 assert.deepEqual(h.calls,{delete:[],put:[]});assert.equal(h.get(key).expires_at,renewed);
 h.afterSelect(null);
 assert.equal(await savePhoto(h.env,'family1','new','viewer',image(),'new-drive'),true);
 assert.deepEqual(h.calls.delete,[key]);assert.deepEqual(h.calls.put,[photoKey('family1','new','viewer','new-drive')]);
});
test('08H.6 expired deletion failure retains reservation; bounded pending recovery waits for lease then retries',async t=>{
 const h=fixture(t),key=h.seed();h.failDelete(true);await expireCache(h.env,false);
 assert.equal(h.get(key).state,'deleting');assert.ok(h.get(key).expires_at>Date.now());assert.equal(h.get(key).bytes,10);
 h.failDelete(false);await recoverPendingCache(h.env);assert.deepEqual(h.calls.delete,[key]);
 h.expires(key,0);await recoverPendingCache(h.env);assert.deepEqual(h.calls.delete,[key,key]);assert.equal(h.get(key),null);
});
test('08H.6 explicit archive, exact media purge, and recovery release still delete intended fresh cache',async t=>{
 const h=fixture(t),a=h.seed({expiry:Date.now()+day}),b=h.seed({family:'family2',expiry:Date.now()+day}),c=h.seed({family:'family3',expiry:Date.now()+day}),d=h.seed({family:'family2',media:'another',expiry:Date.now()+day});
 assert.deepEqual(await archivePilot(h.env,{family_id:'family1',role:'owner'}),{released:1,remaining:0,archived:true});
 await purgeDeletedMediaCache(h.env,'family2','media1');
 assert.equal(await releaseRecoveryCache(h.env,h.get(c)),true);
 assert.deepEqual(h.calls.delete,[a,b,c]);assert.ok(h.get(d));assert.equal(h.get(a),null);assert.equal(h.get(b),null);assert.equal(h.get(c),null);
});
