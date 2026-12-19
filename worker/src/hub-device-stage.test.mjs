import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './index.js';
import {deviceStageConfigured} from './hub-device-runtime.mjs';
const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const origin='https://stage-fixture.test',base='/api/family/hub/device';
const flags={HUB_DEVICE_PHOTO_PILOT:'true',HUB_DEVICE_SCHEMA_READY:'true',HUB_DEVICE_STAGING_ONLY:'true',HUB_DEVICE_STAGING_FAMILY:'f',HUB_DEVICE_STAGING_FOLDER:'folder',HUB_DEVICE_STAGING_ACCOUNT:'PRIMARY',HUB_DEVICE_STAGING_ORIGIN:origin};
test('test gate requires explicit apex opt-in, exact origin and family configuration',()=>{
 assert.equal(deviceStageConfigured({},new Request(origin+base)),false);
 assert.equal(deviceStageConfigured(flags,new Request(origin+base)),true);
 assert.equal(deviceStageConfigured(flags,new Request('https://joyfulnest.life'+base)),false);
 for(const url of ['https://joyfulnest.life','https://www.joyfulnest.life']){assert.equal(deviceStageConfigured({...flags,HUB_DEVICE_STAGING_ORIGIN:url},new Request(url+base)),false);assert.equal(deviceStageConfigured({...flags,HUB_DEVICE_STAGING_ORIGIN:url,HUB_DEVICE_TEST_APEX:'true'},new Request(url+base)),true);}
});
test('real Worker entrypoint: authenticated staging upload, Drive protocol, guest list/media, notification and recovery guard',async t=>{
 const raw=new DatabaseSync(':memory:');const originalFetch=globalThis.fetch;const pending=[];t.after(async()=>{await Promise.allSettled(pending);globalThis.fetch=originalFetch;raw.close();});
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
 CREATE TABLE family_recovery_jobs(id PRIMARY KEY,source_family_id,target_family_id);
 CREATE TABLE family_drive_connections(family_id PRIMARY KEY,root_folder_id,google_account_email,refresh_token_encrypted,updated_at);
 CREATE TABLE family_drive_accounts(id PRIMARY KEY,family_id,root_folder_id,google_account_email,refresh_token_encrypted,updated_at);
 INSERT INTO users VALUES('o','o@example.test','Owner','active'),('g','g@example.test','Guest','active'),('x','x@example.test','Other','active'),('p','p@example.test','Parent','active');
 INSERT INTO families VALUES('f','Family'),('other','Other');
 INSERT INTO family_members VALUES('o','f','owner','active'),('g','f','guest','active'),('p','f','parent','active'),('x','other','owner','active');
 INSERT INTO family_hub_posts VALUES('old','f','o','Old text','family','2026-01-01','2026-01-01',NULL);
 `);
 raw.exec(readFileSync(new URL('../pilots/hub-device-photos/staging-schema.sql',import.meta.url),'utf8'));
 const tokens={owner:'a'.repeat(64),guest:'b'.repeat(64),other:'c'.repeat(64),parent:'d'.repeat(64)};
 for(const [role,user,f] of [['owner','o','f'],['guest','g','f'],['other','x','other'],['parent','p','f']]){
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(tokens[role]))).toString('hex');raw.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(role,user,f,hash,'2099-01-01');}
 const keyBytes=Buffer.alloc(32,7),iv=Buffer.alloc(12,2),key=await crypto.subtle.importKey('raw',keyBytes,'AES-GCM',false,['encrypt']);
 const encrypted=Buffer.from(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode('fixture-refresh')));
 raw.prepare('INSERT INTO family_drive_connections VALUES(?,?,?,?,?)').run('f','root','fixture@example.test',iv.toString('hex')+'.'+encrypted.toString('hex'),'2026-01-01');
 const bind=(sql,args)=>({first:async()=>raw.prepare(sql).get(...args),all:async()=>({results:raw.prepare(sql).all(...args)}),run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}}),execute:()=>/\bRETURNING\b/i.test(sql)?{results:raw.prepare(sql).all(...args)}:{meta:{changes:raw.prepare(sql).run(...args).changes}}});
 const env={...flags,HUB_DEVICE_STAGING_FOLDER:'AUTO',GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture',TOKEN_ENCRYPTION_KEY:keyBytes.toString('hex'),AI:{run:async()=>({answers:{content_safety:{choice:'safe',confidence:1,probabilities:{safe:1}}}})},DB:{prepare(sql){return{bind:(...args)=>bind(sql,args)}},async batch(stmts){raw.exec('BEGIN');try{const r=stmts.map(s=>s.execute());raw.exec('COMMIT');return r;}catch(e){raw.exec('ROLLBACK');throw e;}}}};
 const files=new Map();let idCounter=0,oauth=0,postCalls=0,folderCalls=0,folderMeta=null;
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 globalThis.fetch=async(input,options={})=>{
  const u=new URL(typeof input==='string'?input:input.url);
  if(u.hostname==='oauth2.googleapis.com'){oauth++;assert.equal(options.body.get('refresh_token'),'fixture-refresh');return json({access_token:'fixture-token',expires_in:3600});}
  assert.equal(u.hostname,'www.googleapis.com','no unexpected network request');
  assert.equal(new Headers(options.headers).get('authorization'),'Bearer fixture-token');
  if(u.pathname.endsWith('/about'))return json({storageQuota:{limit:'1000000000000',usage:'1000'}});
  if(u.pathname.endsWith('/generateIds'))return json({ids:['file-'+(++idCounter)]});
  if(options.method==='POST'&&u.pathname==='/drive/v3/files'){
   folderCalls++;const m=JSON.parse(options.body);assert.equal(m.mimeType,'application/vnd.google-apps.folder');assert.equal(raw.prepare('SELECT folder_id FROM hub_device_stage_folder').get().folder_id,m.id);folderMeta={...m,trashed:false};return json({id:m.id});
  }
  if(options.method==='POST'){
   postCalls++;const buf=Buffer.from(options.body),start=buf.indexOf('\r\n\r\n')+4,end=buf.indexOf('\r\n--jn_',start),metadata=JSON.parse(buf.subarray(start,end).toString()),data=buf.indexOf('\r\n\r\n',end)+4,tail=buf.indexOf('\r\n--jn_',data);
   const bytes=buf.subarray(data,tail);assert.equal(raw.prepare('SELECT drive_file_id FROM hub_device_photos WHERE id=?').get(metadata.appProperties.photoId).drive_file_id,metadata.id);
   files.set(metadata.id,{meta:{...metadata,trashed:false,size:String(bytes.length)},bytes});return json({id:metadata.id});
  }
  const id=u.pathname.split('/').at(-1);
  if(folderMeta?.id===id)return json(folderMeta);
  const file=files.get(id);if(!file)return json({},404);
  return u.searchParams.get('alt')==='media'?new Response(file.bytes,{headers:{'Content-Type':'image/webp','Content-Length':String(file.bytes.length)}}):json(file.meta);
 };
 const ctx={waitUntil:p=>pending.push(p)};
 const req=(path,method='GET',body,role='owner',site=origin)=>{const h={Origin:site,...(role?{cookie:'jn_session='+tokens[role]}:{})};if(body&&!(body instanceof FormData)){h['Content-Type']='application/json';body=JSON.stringify(body);}return worker.fetch(new Request(site+path,{method,headers:h,...(body?{body}:{})}),env,ctx)};
 assert.equal((await req(base+'/capability','GET',undefined,'owner','https://joyfulnest.life')).status,404);
 assert.equal((await req(base+'/capability','GET',undefined,null)).status,401);
 assert.equal((await req(base+'/capability','GET',undefined,'other')).status,404);
 assert.equal((await (await req(base+'/capability')).json()).enabled,false);
 assert.equal((await req(base+'/provision','POST',{},'guest')).status,403);
 assert.equal((await req(base+'/provision','POST',{})).status,200);
 assert.equal((await req(base+'/provision','POST',{})).status,200);
 assert.equal(folderCalls,1);
 assert.equal((await (await req(base+'/capability')).json()).enabled,true);
 assert.equal((await (await req(base+'/capability','GET',undefined,'guest')).json()).enabled,false);
 raw.prepare("INSERT INTO app_settings(key,family_id,scope,value_json) VALUES(?,NULL,'platform',?)").run('auth.permissions.f.p',JSON.stringify({denied:['hubPost']}));
 assert.equal((await (await req(base+'/capability','GET',undefined,'parent')).json()).enabled,false);
 const form=new FormData();form.append('requestId','r');form.append('captions','["One","Two"]');form.append('photos',new Blob([webp],{type:'image/webp'}),'a.webp');form.append('photos',new Blob([webp],{type:'image/webp'}),'b.webp');
 const staged=await req(base+'/prepare','POST',form);assert.equal(staged.status,200,await staged.clone().text());const b=await staged.json();assert.equal(b.photos.length,2);assert.equal(postCalls,2);assert.ok(oauth>=1);
 assert.throws(()=>raw.exec("INSERT INTO family_recovery_jobs VALUES('j','f','other')"),/recovery reconciliation/);
 assert.throws(()=>raw.exec("DELETE FROM family_drive_connections WHERE family_id='f'"),/reference this Drive/);
 const pub=await req(base+'/publish','POST',{batchId:b.batchId,body:'Family moment',audience:'guests'});assert.equal(pub.status,201,await pub.clone().text());const {postId}=await pub.json();
 await Promise.allSettled(pending.splice(0));
 assert.equal(raw.prepare("SELECT count(*) n FROM event_outbox WHERE resource_id=?").get(postId).n,1);
 assert.equal(raw.prepare("SELECT count(*) n FROM notifications WHERE resource_id=? AND recipient_user_id='p'").get(postId).n,1);
 const list=await (await req('/api/family/hub/posts','GET',undefined,'guest')).json();const post=list.posts.find(x=>x.id===postId);assert.deepEqual(post.photos.map(p=>p.caption),['One','Two']);
 const url=base+'/media?postId='+postId+'&photoId='+b.photos[1].photoId;
 const media=await req(url,'GET',undefined,'guest');assert.equal(media.status,200,await media.clone().text());assert.deepEqual(Buffer.from(await media.arrayBuffer()),webp);
 assert.equal((await req(url,'GET',undefined,'other')).status,404);
 assert.equal((await req('/api/family/hub/posts?postId='+postId,'DELETE')).status,200);
 assert.equal((await req(url,'GET',undefined,'guest')).status,404);
 assert.equal(files.size,2,'physical deletion deliberately unavailable in staging');
});
