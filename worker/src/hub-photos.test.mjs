import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {normalizeHubPhotos,prepareHubPhotoLinks,hubPhotoLinksStatement,attachVisibleHubPhotos,hubPhotoMediaId,hubPhotosEnabled} from './hub-photos.js';
const owner={family_id:'f',user_id:'owner',role:'owner'},guest={family_id:'f',user_id:'guest',role:'guest'};
const make=(id,caption='')=>({memoryId:id,caption});
function dbFixture(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE family_media(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,media_type TEXT,moderation_status TEXT);
 CREATE TABLE app_settings(key TEXT,family_id TEXT,scope TEXT,value_json TEXT,updated_by TEXT,updated_at TEXT,PRIMARY KEY(key,family_id,scope));
 INSERT INTO family_media VALUES ('a','f','private','image','approved'),('b','f','shared','image','approved'),('c','f','shared','image','pending_review'),('d','other','shared','image','approved'),('e','f','shared','video','approved');
 INSERT INTO app_settings(key,family_id,scope,value_json) VALUES('album.audience.shared','f','family','true');`);
 const db={prepare(sql){return {bind(...args){return {all:async()=>({results:raw.prepare(sql).all(...args)}),run:async()=>raw.prepare(sql).run(...args)}}}}};
 return {raw,db};
}
test('feature disabled by default; input bounded; optional captions; order and unique media',()=>{
 assert.equal(hubPhotosEnabled({}),false);assert.equal(hubPhotosEnabled({HUB_MULTI_PHOTO_PILOT:'true'}),true);
 assert.deepEqual(normalizeHubPhotos([{memoryId:'a'},make('b','caption')]),[make('a'),make('b','caption')]);
 for(const input of [[],null,Array(10).fill(make('a')),[make('a'),make('a')],[make('a','x'.repeat(301))],[{memoryId:'a',caption:5}],[{memoryId:''}]])assert.equal(normalizeHubPhotos(input),null);
});
test('only active-family approved images; guest must have shared source album',async()=>{
 const {db,raw}=dbFixture();try{
  const photos=await prepareHubPhotoLinks(db,owner,[make('b','first'),make('a','second')]);
  assert.deepEqual(photos.map(p=>p.memoryId),['b','a']);assert.equal(new Set(photos.map(p=>p.photoId)).size,2);
  for(const id of ['c','d','e','missing'])assert.equal(await prepareHubPhotoLinks(db,owner,[make(id)]),null);
  assert.equal(await prepareHubPhotoLinks(db,guest,[make('a')]),null);
  assert.equal((await prepareHubPhotoLinks(db,guest,[make('b')])).length,1);
 }finally{raw.close();}
});
test('bounded visible links; no cross-family link leakage; ownership, ordering, photo identity',async()=>{
 const {db,raw}=dbFixture();try{
  const photos=await prepareHubPhotoLinks(db,owner,[make('a','first'),make('b','second')]);
  await hubPhotoLinksStatement(db,owner,'post',photos,'date').run();
  const post={id:'post',memoryId:'a',audience:'guests'};
  const [p,legacy]=await attachVisibleHubPhotos(db,guest,[post,{id:'legacy',memoryId:'b'}]);
  assert.deepEqual(p.photos,photos);assert.equal(legacy.photos,undefined);
  assert.equal(hubPhotoMediaId(p,photos[1].photoId),'b');assert.equal(hubPhotoMediaId(p,'b'),null);
  const wrong=await attachVisibleHubPhotos(db,{...owner,family_id:'other'},[post]);assert.equal(wrong[0].photos,undefined);
  raw.exec("UPDATE family_media SET moderation_status='pending_review' WHERE id='b'");
  assert.deepEqual(await attachVisibleHubPhotos(db,guest,[post]),[]);
  const [member]=await attachVisibleHubPhotos(db,owner,[post]);assert.deepEqual(member.photos.map(x=>x.memoryId),['a']);assert.equal(hubPhotoMediaId(member,photos[1].photoId),null);
  raw.exec("UPDATE app_settings SET value_json='invalid' WHERE key='hub.photos.post'");
  assert.deepEqual(await attachVisibleHubPhotos(db,guest,[post]),[]);
 }finally{raw.close();}
});
