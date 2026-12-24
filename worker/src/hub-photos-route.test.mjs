import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import worker from './index.js';

test('pilot Worker route: atomic creation, legacy compatibility, guest scope, indexed media authorization',async()=>{
 const raw=new DatabaseSync(':memory:');
 const oldCaches=globalThis.caches,oldFetch=globalThis.fetch;
 const pending=[];
 try{
 raw.exec(`CREATE TABLE users(id PRIMARY KEY,email,display_name,status);
 CREATE TABLE sessions(id,user_id,family_id,token_hash,expires_at);
 CREATE TABLE family_members(user_id,family_id,role,status);
 CREATE TABLE families(id PRIMARY KEY,name);
 CREATE TABLE family_hub_posts(id PRIMARY KEY,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at);
 CREATE TABLE app_settings(key PRIMARY KEY,family_id,scope,value_json,updated_by,updated_at);
 CREATE TABLE family_media(id PRIMARY KEY,family_id,media_type,moderation_status,album_id,drive_file_id,mime_type,file_name);
 CREATE TABLE family_guest_permissions(family_id,user_id,permission,enabled);
 CREATE TABLE event_outbox(id PRIMARY KEY,family_id,actor_user_id,event_type,resource_id,created_at,available_at,status DEFAULT 'pending',attempts DEFAULT 0,lease_until,lease_token,last_error);
 CREATE TABLE notifications(id PRIMARY KEY,recipient_user_id,family_id,actor_user_id,event_type,resource_id,created_at,UNIQUE(recipient_user_id,event_type,resource_id));
 CREATE TABLE audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at);
 CREATE TABLE hub_post_comments(id,family_id,post_id,author_user_id);
 CREATE TABLE hub_post_reactions(family_id,post_id,user_id);
 CREATE TABLE drive_request_budget(scope,bucket,period,requests,PRIMARY KEY(scope,bucket,period));
 INSERT INTO users VALUES('g','g@example.test','Guest','active'),('o','o@example.test','Owner','active'),('x','x@example.test','Other','active');
 INSERT INTO families VALUES('f','Family'),('other','Other');
 INSERT INTO family_members VALUES('g','f','guest','active'),('o','f','owner','active'),('x','other','owner','active');
 INSERT INTO family_media VALUES('a','f','image','approved','private','da','image/webp','a.webp'),('b','f','image','approved','shared','db','image/webp','b.webp'),('z','other','image','approved','shared','dz','image/webp','z.webp'),('p','f','image','pending_review','shared','dp','image/webp','p.webp');
 INSERT INTO app_settings(key,family_id,scope,value_json) VALUES('album.audience.shared','f','family','true');
 INSERT INTO family_hub_posts VALUES('legacy','f','o','Legacy','family','2026-01-01','2026-01-01',NULL);
 INSERT INTO app_settings(key,family_id,scope,value_json) VALUES('hub.memory.legacy','f','family','"a"'),('hub.audience.legacy','f','family','true');
 INSERT INTO app_settings(key,family_id,scope,value_json) VALUES('feature:controlled_family_beta:f',NULL,'platform','true');`);
 const tokens={owner:'a'.repeat(64),guest:'b'.repeat(64),other:'c'.repeat(64)};
 for(const [role,id,f] of [['owner','o','f'],['guest','g','f'],['other','x','other']]){
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tokens[role]))).toString('hex');
  raw.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(role,id,f,hash,'2099-01-01');
 }
 const bind=(sql,args)=>({
  first:async()=>raw.prepare(sql).get(...args),
  all:async()=>({results:raw.prepare(sql).all(...args)}),
  run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}}),
  execute:()=>/\bRETURNING\b/i.test(sql)?{results:raw.prepare(sql).all(...args)}:{meta:{changes:raw.prepare(sql).run(...args).changes}}
 });
 const env={DB:{prepare(sql){return{bind:(...args)=>bind(sql,args)}},
  async batch(stmts){raw.exec('BEGIN');try{const result=stmts.map(x=>x.execute());raw.exec('COMMIT');return result;}catch(e){raw.exec('ROLLBACK');throw e;}}}};
 globalThis.caches={default:{match:async req=>new Response(new URL(req.url).pathname,{headers:{'content-type':'image/webp'}})}};
 const ctx={waitUntil:p=>pending.push(p)};
 const req=(path,method='GET',body,role='owner',origin='https://fixture.test')=>worker.fetch(new Request('https://fixture.test'+path,{method,headers:{origin,'Content-Type':'application/json',...(role?{cookie:'jn_session='+tokens[role]}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,ctx);
 const list='/api/family/hub/posts',media='/api/family/hub/post-media?postId=';
 const input={body:'',audience:'guests',photos:[{memoryId:'b',caption:'first'},{memoryId:'a',caption:'second'}]};
 assert.equal((await req(list,'POST',input)).status,400,'disabled by default');
 env.HUB_MULTI_PHOTO_PILOT='true';
 assert.equal((await req(list,'POST',input,null)).status,401);
 assert.equal((await req(list,'POST',input,'owner','https://foreign.test')).status,403);
 assert.equal((await req(list,'POST',{...input,photos:[{memoryId:'z'}]})).status,400);
 assert.equal((await req(list,'POST',{...input,photos:[{memoryId:'p'}]})).status,400);
 assert.equal((await req(list,'POST',input,'guest')).status,403);
 assert.equal(raw.prepare('SELECT count(*) n FROM family_hub_posts').get().n,1);
 const response=await req(list,'POST',input);assert.equal(response.status,201,await response.clone().text());
 const post=(await response.json()).post;assert.equal(post.body,'');assert.equal(post.memoryId,'b');
 assert.deepEqual(post.photos.map(p=>[p.memoryId,p.caption]),[['b','first'],['a','second']]);
 await Promise.allSettled(pending.splice(0));
 assert.equal(raw.prepare("SELECT count(*) n FROM app_settings WHERE key=?").get('hub.photos.'+post.id).n,1);
 assert.equal(raw.prepare("SELECT count(*) n FROM event_outbox WHERE resource_id=?").get(post.id).n,1);
 const listGuest=(await (await req(list,'GET',undefined,'guest')).json()).posts;
 assert.deepEqual(listGuest.find(p=>p.id===post.id).photos,post.photos);
 assert.equal(listGuest.find(p=>p.id==='legacy').memoryId,'a');
 assert.equal(listGuest.find(p=>p.id==='legacy').photos,undefined);
 const fallback=await req(media+post.id,'GET',undefined,'guest');assert.equal(fallback.status,200);assert.ok((await fallback.text()).includes('/f/b/content'));
 const old=await req(media+'legacy','GET',undefined,'guest');assert.equal(old.status,200);assert.ok((await old.text()).includes('/f/a/content'));
 const target=media+post.id+'&photoId='+post.photos[1].photoId;
 const ok=await req(target,'GET',undefined,'guest');assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'private, no-store');assert.ok((await ok.text()).includes('/f/a/content'));
 assert.equal((await req(media+post.id+'&photoId=a','GET',undefined,'guest')).status,404);
 assert.equal((await req(target,'GET',undefined,'other')).status,404);
 assert.equal((await req(target,'GET',undefined,null)).status,401);
 raw.exec("UPDATE family_media SET moderation_status='pending_review' WHERE id='a'");
 assert.equal((await req(target,'GET',undefined,'guest')).status,404);
 assert.equal((await req(target,'GET',undefined,'owner')).status,404);
 const remaining=(await (await req(list+'?postId='+post.id)).json()).posts[0];assert.deepEqual(remaining.photos.map(x=>x.memoryId),['b']);
 assert.equal((await (await req(list+'?postId='+post.id,'GET',undefined,'guest')).json()).posts.length,0);
 assert.equal((await req(list+'?postId='+post.id,'DELETE',undefined,'guest')).status,404);
 assert.equal(raw.prepare("SELECT count(*) n FROM app_settings WHERE key=?").get('hub.photos.'+post.id).n,1);
 assert.equal((await req(list+'?postId='+post.id,'DELETE')).status,200);
 assert.equal(raw.prepare("SELECT count(*) n FROM app_settings WHERE key=?").get('hub.photos.'+post.id).n,0);
 assert.equal(raw.prepare("SELECT count(*) n FROM family_media").get().n,4,'linked Memory must not be deleted with post');
 assert.equal((await req(target,'GET',undefined,'owner')).status,404);
 const plain=await req(list,'POST',{body:'Legacy text'});assert.equal(plain.status,201);
 await Promise.allSettled(pending.splice(0));
 // Real Worker video post media route with synthetic Drive OAuth and range.
 // The album is primary-only; the explicitly guest-shared post is the scope.
 raw.exec(`CREATE TABLE family_memory_albums(id,family_id,drive_account_id);
 CREATE TABLE family_drive_connections(family_id,refresh_token_encrypted,updated_at);
 INSERT INTO family_memory_albums VALUES('private','f',NULL);
 INSERT INTO family_media VALUES('clip','f','video','approved','private','dv','video/mp4','clip.mp4');
 INSERT INTO family_hub_posts VALUES('video-post','f','o','Video','family','2026-01-01','2026-01-01',NULL);
 INSERT INTO app_settings(key,family_id,scope,value_json) VALUES('hub.memory.video-post','f','family','"clip"'),('hub.audience.video-post','f','family','true');`);
 env.TOKEN_ENCRYPTION_KEY='00'.repeat(32);
 const key=await crypto.subtle.importKey('raw',new Uint8Array(32),'AES-GCM',false,['encrypt']),iv=new Uint8Array(12);
 const sealed=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode('fixture-refresh'));
 raw.prepare("INSERT INTO family_drive_connections VALUES('f',?,'now')").run(Buffer.from(iv).toString('hex')+'.'+Buffer.from(sealed).toString('hex'));
 let calls=0,cacheCalls=0,revoke=false;
 globalThis.caches={default:{match:async()=>{cacheCalls++;return null;},put:async()=>{cacheCalls++;}}};
 globalThis.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.origin==='https://oauth2.googleapis.com')return Response.json({access_token:'fixture-token',expires_in:3600});
  assert.equal(u.origin,'https://www.googleapis.com');assert.equal(u.pathname,'/drive/v3/files/dv');
  assert.equal(new Headers(opts.headers).get('Range'),'bytes=0-1');calls++;
  if(revoke)raw.exec("DELETE FROM app_settings WHERE key='hub.audience.video-post'");
  return new Response(new Uint8Array([1,2]),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-1/100','Content-Length':'2'}});
 };
 const play=role=>worker.fetch(new Request('https://fixture.test'+media+'video-post',{headers:{cookie:'jn_session='+tokens[role],Range:'bytes=0-1'}}),env,ctx);
 let video=await play('guest');assert.equal(video.status,206,await video.clone().text());assert.equal(video.headers.get('content-range'),'bytes 0-1/100');assert.equal((await video.arrayBuffer()).byteLength,2);
 assert.equal(cacheCalls,0);assert.equal(calls,1);
 assert.equal((await play('other')).status,404);assert.equal(calls,1);
 revoke=true;video=await play('guest');assert.equal(video.status,404);assert.equal(calls,2);assert.equal(cacheCalls,0);
 assert.equal((await play('guest')).status,404);assert.equal(calls,2);
 assert.equal((await req('/__jn_photo_v2_internal_edge/hash')).status,404);
 }finally{await Promise.allSettled(pending);globalThis.caches=oldCaches;globalThis.fetch=oldFetch;raw.close();}
});
