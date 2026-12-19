import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {recoveryRows} from './recovery-kinds.js';
import {parseLinks,prepareHubPhotoLinks,remapHubPhotoLinksStatement,attachVisibleHubPhotos,hubPhotoMediaId} from './hub-photos.js';
function fixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE family_hub_posts(id TEXT,family_id TEXT,body TEXT);
 CREATE TABLE app_settings(key TEXT,family_id TEXT,scope TEXT,value_json TEXT,PRIMARY KEY(key,family_id,scope));
 CREATE TABLE family_media(id TEXT,family_id TEXT,moderation_status TEXT,media_type TEXT);
 CREATE TABLE memory_delete_jobs(id TEXT,family_id TEXT);
 INSERT INTO family_hub_posts VALUES('legacy','f','text'),('p','f','family photo'),('p','other','private');
 INSERT INTO family_media VALUES('a','f','approved','image'),('b','f','approved','image'),('a','other','approved','image');
 INSERT INTO memory_delete_jobs VALUES('job','f'),('foreign-job','other');`);
 const photos=[{photoId:'photo-1',memoryId:'a',caption:'first'},{photoId:'photo-2',memoryId:'b',caption:'second'}];
 const add=(key,f,v)=>raw.prepare("INSERT INTO app_settings VALUES(?,?,'family',?)").run(key,f,JSON.stringify(v));
 add('hub.photos.p','f',photos);add('hub.memory.p','f','a');add('hub.audience.p','f',true);
 add('hub.photos.p','other',[{photoId:'foreign-photo',memoryId:'a',caption:'other'}]);add('hub.memory.p','other','a');
 const db={prepare(sql){return{bind(...args){return {all:async()=>({results:raw.prepare(sql).all(...args)}),run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}})}}}}};
 return {raw,db,photos};
}
test('recovery manifest preserves stable photo IDs/captions/order, audience and primary without changing legacy rows',async()=>{
 const {raw,db,photos}=fixture();try{
  const rows=await recoveryRows(db,'f','posts','');
  assert.deepEqual({...rows[0]},{id:'legacy',family_id:'f',body:'text'});
  assert.deepEqual(rows[1].hubPhotoLinks,{photos,legacyMemoryId:'a',audience:'guests'});
  const foreign=await recoveryRows(db,'other','posts','');
  assert.equal(foreign[0].hubPhotoLinks.photos[0].photoId,'foreign-photo');
  assert.equal(foreign[0].hubPhotoLinks.audience,'family');
  assert.deepEqual(await recoveryRows(db,'f','posts','p'),[]);
  const original=JSON.stringify(rows);
  assert.equal(JSON.stringify(await recoveryRows(db,'f','posts','')),original,'deterministic readback');
  raw.exec("UPDATE app_settings SET value_json=json_quote('b') WHERE family_id='f' AND key='hub.memory.p'");
  await assert.rejects(recoveryRows(db,'f','posts',''),/primary mismatch/);
  raw.exec("UPDATE app_settings SET value_json='bad' WHERE family_id='f' AND key='hub.photos.p'");
  await assert.rejects(recoveryRows(db,'f','posts',''),/Invalid multi-photo recovery data/);
 }finally{raw.close();}
});
test('duplicate merge links are scoped and guarded; distinct photo identities survive consolidation',async()=>{
 const {raw,db}=fixture();try{
  assert.equal((await remapHubPhotoLinksStatement(db,'f','a','b','foreign-job').run()).meta.changes,0);
  assert.equal((await remapHubPhotoLinksStatement(db,'f','a','b','missing').run()).meta.changes,0);
  assert.equal((await remapHubPhotoLinksStatement(db,'f','a','b','job').run()).meta.changes,1);
  raw.exec("UPDATE app_settings SET value_json=json_quote('b') WHERE family_id='f' AND key='hub.memory.p'");
  raw.exec("UPDATE family_media SET moderation_status='deleting' WHERE family_id='f' AND id='a'");
  const rows=await recoveryRows(db,'f','posts','legacy');const photos=rows[0].hubPhotoLinks.photos;
  assert.deepEqual(photos,[{photoId:'photo-1',memoryId:'b',caption:'first'},{photoId:'photo-2',memoryId:'b',caption:'second'}]);
  const [visible]=await attachVisibleHubPhotos(db,{family_id:'f',role:'guest'},[{id:'p'}]);
  assert.equal(visible.photos.length,2);
  assert.equal(hubPhotoMediaId(visible,'photo-1'),'b');
  const f=await recoveryRows(db,'other','posts','');
  assert.equal(f[0].hubPhotoLinks.photos[0].memoryId,'a');
 }finally{raw.close();}
});
