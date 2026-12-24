import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './index.js';

test('post interactions enforce session, family, audience, origin and idempotency',async()=>{
 const raw=new DatabaseSync(':memory:');
 try {
 raw.exec(`CREATE TABLE users(id PRIMARY KEY,email,display_name,status);
 CREATE TABLE sessions(id,user_id,family_id,token_hash,expires_at);
 CREATE TABLE family_members(user_id,family_id,role,status);
 CREATE TABLE families(id PRIMARY KEY,name);
 CREATE TABLE family_hub_posts(id PRIMARY KEY,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at);
 CREATE TABLE app_settings(key,family_id,scope,value_json);
 CREATE TABLE family_media(id,family_id,media_type,moderation_status,album_id);
 CREATE TABLE family_guest_permissions(family_id,user_id,permission,enabled);
 INSERT INTO users VALUES('g','g@example.test','Guest','active'),('o','o@example.test','Owner','active');
 INSERT INTO families VALUES('f','Family'),('other','Other');
 INSERT INTO family_members VALUES('g','f','guest','active'),('o','f','owner','active'),('o','other','owner','active');
 INSERT INTO family_hub_posts VALUES
 ('shared','f','o','Shared','family','2026-01-01',NULL,NULL),
 ('private','f','o','Private','family','2026-01-01',NULL,NULL),
 ('foreign','other','o','Foreign','family','2026-01-01',NULL,NULL),
 ('deleted','f','o','Deleted','family','2026-01-01',NULL,'2026-02-01'),
 ('linked','f','o','Linked','family','2026-01-01',NULL,NULL);
 INSERT INTO app_settings VALUES('hub.audience.shared','f','family','true'),('hub.audience.deleted','f','family','true'),('hub.audience.linked','f','family','true'),('hub.memory.linked','f','family','"media"');
 INSERT INTO family_media VALUES('media','f','photo','approved','album');
 INSERT INTO app_settings(key,family_id,scope,value_json) VALUES('feature:controlled_family_beta:f',NULL,'platform','true');`);
 raw.exec(readFileSync(new URL('../migrations/0017_hub_post_interactions.sql',import.meta.url),'utf8'));
 const token='a'.repeat(64), ownerToken='b'.repeat(64);
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 raw.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run('s','g','f',hash,'2099-01-01');
 const ownerHash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ownerToken))).toString('hex');
 raw.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run('owner-session','o','f',ownerHash,'2099-01-01');
 const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>raw.prepare(sql).get(...args),all:async()=>({results:raw.prepare(sql).all(...args)}),run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}})}}}}}};
 const req=(id,method='GET',body,authenticated=true,origin='https://fixture.test',sessionToken=token)=>worker.fetch(new Request('https://fixture.test/api/family/hub/interactions?postId='+id,{method,headers:{origin,'content-type':'application/json',...(authenticated?{cookie:'jn_session='+sessionToken}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 assert.equal((await req('shared','GET',undefined,false)).status,401);
 assert.equal((await req('shared','POST',{body:'bad'},true,'https://other.test')).status,403);
 for(const id of ['private','foreign','deleted','missing']){
  assert.equal((await req(id)).status,404);
  assert.equal((await req(id,'POST',{body:'denied'})).status,404);
  assert.equal((await req(id,'PUT',{active:true})).status,404);
 }
 // A guest-shared post grants access to its approved attachment, not its source album.
 assert.equal((await req('linked')).status,200);
 assert.equal((await req('linked','POST',{body:'Shared photo'})).status,200);
 assert.equal((await req('linked','PUT',{active:true})).status,200);
 raw.exec("UPDATE family_media SET moderation_status='pending' WHERE id='media'");
 assert.equal((await req('linked')).status,404);
 raw.exec("UPDATE family_media SET moderation_status='approved' WHERE id='media'");
 raw.exec("DELETE FROM app_settings WHERE key='hub.audience.linked'");
 assert.equal((await req('linked')).status,404);
 assert.equal((await req('shared','POST',{body:' '})).status,400);
 assert.equal((await req('shared','POST',{body:'x'.repeat(2001)})).status,400);
 assert.equal((await req('shared','PUT',{active:'true'})).status,400);
 let response=await req('shared','POST',{body:'  Hello  '});
 assert.equal(response.status,200);
 assert.equal((await response.json()).comments[0].body,'Hello');
 for(let i=0;i<2;i++){response=await req('shared','PUT',{active:true});assert.equal(response.status,200);assert.equal((await response.json()).count,1);}
 // Independent sessions see the aggregate, but only their own reaction state.
 const owner=(method='GET',body)=>req('shared',method,body,true,'https://fixture.test',ownerToken);
 assert.deepEqual(await (await owner()).json().then(({count,mine})=>({count,mine})),{count:1,mine:false});
 assert.deepEqual(await (await owner('PUT',{active:true})).json().then(({count,mine})=>({count,mine})),{count:2,mine:true});
 assert.deepEqual(await (await req('shared')).json().then(({count,mine})=>({count,mine})),{count:2,mine:true});
 response=await req('shared','PUT',{active:false});assert.equal((await response.json()).count,1);
 assert.deepEqual(await (await owner()).json().then(({count,mine})=>({count,mine})),{count:1,mine:true});
 assert.deepEqual(await (await req('shared')).json().then(({count,mine})=>({count,mine})),{count:1,mine:false});
 assert.equal((await owner()).headers.get('cache-control'),'no-store');
 assert.equal((await owner('PUT',{active:false})).status,200);
 assert.equal((await (await req('shared')).json()).count,0);
 raw.exec("DELETE FROM app_settings WHERE key='hub.audience.shared'");
 assert.equal((await req('shared')).status,404);
 raw.exec("UPDATE family_members SET status='removed' WHERE user_id='g'");
 assert.equal((await req('shared')).status,401);
 assert.equal(raw.prepare('SELECT COUNT(*) AS n FROM hub_post_comments').get().n,2);
 }finally{raw.close()}
});
