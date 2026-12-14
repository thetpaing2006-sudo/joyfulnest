import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from './index.js';
test('guest album index and album contents expose only shared approved media in active family',async()=>{
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE users(id,email,display_name,status);CREATE TABLE sessions(id,user_id,family_id,token_hash,expires_at);CREATE TABLE family_members(user_id,family_id,role,status);CREATE TABLE families(id,name);
 CREATE TABLE app_settings(key,value_json,scope,family_id,updated_at,updated_by);
 CREATE TABLE family_memory_albums(id,family_id,name,moment_date,about_notes,created_at);
 CREATE TABLE family_media(id,family_id,album_id,caption,media_type,moderation_status,created_at);
 INSERT INTO users VALUES('g','g@example.test','Guest','active');INSERT INTO families VALUES('f','Family');INSERT INTO family_members VALUES('g','f','guest','active');
 INSERT INTO family_memory_albums VALUES('shared','f','Shared',NULL,NULL,'2026-01-01'),('private','f','Private',NULL,NULL,'2026-01-01'),('foreign','x','Foreign',NULL,NULL,'2026-01-01');
 INSERT INTO app_settings VALUES('album.audience.shared','true','family','f',NULL,NULL),('album.audience.foreign','true','family','x',NULL,NULL);
 INSERT INTO family_media VALUES('ok','f','shared','OK','image','approved','2026-01-01'),('pending','f','shared','Pending','image','pending_review','2026-01-02'),('secret','f','private','Secret','image','approved','2026-01-01'),('foreignphoto','x','foreign','Foreign','image','approved','2026-01-01');`);
 const token='a'.repeat(64),hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');raw.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run('s','g','f',hash,'2099-01-01');
 const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>raw.prepare(sql).get(...args),all:async()=>({results:raw.prepare(sql).all(...args)})}}}}}};
 const req=q=>worker.fetch(new Request('https://fixture.test/api/family/shared-memories?'+q,{headers:{cookie:'jn_session='+token}}),env,{});
 const result=await req('albums=1');assert.equal(result.status,200);const data=await result.json();assert.deepEqual(data.albums.map(a=>[a.id,a.count,a.coverId]),[['shared',1,'ok']]);
 for(const id of ['private','foreign']){const denied=await req('albumId='+id);assert.equal(denied.status,404);assert.deepEqual(await denied.json(),{error:'Album not found.'});}
 assert.deepEqual((await (await req('albumId=shared')).json()).memories.map(x=>x.id),['ok']);
 raw.exec("UPDATE app_settings SET value_json='false' WHERE key='album.audience.shared'");
 assert.deepEqual((await (await req('albums=1')).json()).albums,[]);
});
