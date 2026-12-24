import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from './index.js';

test('guest can delete only their own post in their active family, with same origin', async()=>{
 const raw=new DatabaseSync(':memory:');
 raw.exec(`CREATE TABLE users(id,email,display_name,status);
 CREATE TABLE sessions(id,user_id,family_id,token_hash,expires_at);
 CREATE TABLE family_members(user_id,family_id,role,status);
 CREATE TABLE families(id,name);
 CREATE TABLE family_hub_posts(id,family_id,author_user_id,deleted_at,updated_at);
 CREATE TABLE audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at);
 CREATE TABLE hub_post_comments(id,family_id,post_id,author_user_id);
 CREATE TABLE hub_post_reactions(family_id,post_id,user_id);
 CREATE TABLE notifications(family_id,event_type,resource_id);
 CREATE TABLE app_settings(key,family_id,scope,value_json);
 INSERT INTO notifications VALUES('f','family_post','mine'),('other','family_post','mine'),('f','memory_upload','mine'),('f','family_post','theirs');
 INSERT INTO users VALUES('g','g@example.test','Guest','active');
 INSERT INTO families VALUES('f','Family'),('other','Other');
 INSERT INTO family_members VALUES('g','f','guest','active');
 INSERT INTO family_hub_posts VALUES('mine','f','g',NULL,NULL),('theirs','f','owner',NULL,NULL),('elsewhere','other','g',NULL,NULL);`);
 const token='a'.repeat(64);
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 raw.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run('s','g','f',hash,'2099-01-01');
 const env={DB:{
  prepare(sql){return {bind(...args){return {first:async()=>raw.prepare(sql).get(...args),run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}})}}}},
  async batch(statements){raw.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await statement.run());raw.exec('COMMIT');return results;}catch(error){raw.exec('ROLLBACK');throw error;}}
 }};
 const req=(id,origin='https://fixture.test',authenticated=true)=>worker.fetch(new Request('https://fixture.test/api/family/hub/posts?postId='+id,{method:'DELETE',headers:{origin,...(authenticated?{cookie:'jn_session='+token}:{})}}),env,{});
 assert.equal((await req('mine','https://other.test')).status,403);
 assert.equal((await req('mine',undefined,false)).status,401);
 // Advanced Sharing OFF (no row) denies the delete and changes nothing.
 assert.equal((await req('mine')).status,403);
 raw.exec("INSERT INTO app_settings VALUES('feature:controlled_family_beta:f',NULL,'platform','true')");
 assert.equal((await req('theirs')).status,404);
 assert.equal((await req('elsewhere')).status,404);
 assert.equal((await req('mine')).status,200);
 assert.equal(raw.prepare("SELECT count(*) n FROM notifications WHERE family_id='f' AND event_type='family_post' AND resource_id='mine'").get().n,0);
 assert.equal(raw.prepare('SELECT count(*) n FROM notifications').get().n,3);
 assert.equal((await req('mine')).status,404);
 assert.equal(raw.prepare('SELECT count(*) n FROM family_hub_posts WHERE deleted_at IS NOT NULL').get().n,1);
 raw.exec("UPDATE family_members SET status='removed'");
 assert.equal((await req('theirs')).status,401);
});
