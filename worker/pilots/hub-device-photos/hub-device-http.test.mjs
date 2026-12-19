import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildDevicePhotoPlan,reserveDevicePhotos,recordDeviceAllocation,verifyDevicePhoto,sealDeviceBatch,abandonDeviceBatch} from './hub-device-photos.mjs';
import {createDeviceDriveAdapter} from './hub-device-drive.mjs';
import {deviceRecoveryPage,verifyDeviceRecoveryPage} from './hub-device-recovery.mjs';
import {createDeviceHubRouter} from './hub-device-http.mjs';
import {attachDevicePosts} from './hub-device-posts.mjs';
import {devicePublishedRecoveryPage,verifyPublishedRecoveryPage} from './hub-device-post-recovery.mjs';
const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const photo=(caption='one',bytes=webp)=>({mime:'image/webp',bytes,caption});
const owner={family_id:'f',user_id:'u',role:'owner'},other={family_id:'f',user_id:'v',role:'parent'},foreign={family_id:'g',user_id:'w',role:'owner'};
const now=new Date('2026-12-19T09:00:00Z'),late=new Date(+now+3600000);
function fixture(t){
 const raw=new DatabaseSync(':memory:');t.after(()=>raw.close());
 raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE family_members(family_id TEXT,user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE family_drive_accounts(id TEXT,family_id TEXT,refresh_token_encrypted TEXT);
 CREATE TABLE family_drive_connections(family_id TEXT,refresh_token_encrypted TEXT);
 INSERT INTO users VALUES('u','active'),('v','active'),('w','active'),('guest','active');
 INSERT INTO family_members VALUES('f','u','owner','active'),('f','v','parent','active'),('g','w','owner','active'),('f','guest','guest','active');
 INSERT INTO family_drive_accounts VALUES('a','f','fixture'),('b','g','fixture');
 INSERT INTO family_drive_connections VALUES('f','fixture'),('g','fixture');`);
 raw.exec(readFileSync(new URL('./hub-device-photo-draft.sql',import.meta.url),'utf8'));
 raw.exec(readFileSync(new URL('./hub-device-drive-draft.sql',import.meta.url),'utf8'));
 raw.exec(`CREATE TABLE family_hub_posts(id TEXT PRIMARY KEY,family_id TEXT,author_user_id TEXT,body TEXT,visibility TEXT,created_at TEXT,updated_at TEXT,deleted_at TEXT);
 CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json TEXT,scope TEXT,family_id TEXT,updated_by TEXT,updated_at TEXT);
 CREATE TABLE event_outbox(id TEXT PRIMARY KEY,family_id TEXT,actor_user_id TEXT,event_type TEXT,resource_id TEXT,created_at TEXT,available_at TEXT);
 INSERT INTO family_hub_posts VALUES('old','f','u','legacy text','family','2026-01-01','2026-01-01',NULL);`);
 raw.exec(readFileSync(new URL('./hub-device-post-draft.sql',import.meta.url),'utf8'));
 const stmt=(sql,args)=>({run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}}),first:async()=>raw.prepare(sql).get(...args),all:async()=>({results:raw.prepare(sql).all(...args)}),sql,args});
 const db={prepare:sql=>({bind:(...args)=>stmt(sql,args)}),batch:async statements=>{
  raw.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());raw.exec('COMMIT');return results;}catch(e){raw.exec('ROLLBACK');throw e;}
 }};
 return {raw,db};
}
const reserve=(db,p=[photo()],extra={})=>reserveDevicePhotos(db,owner,{requestId:'req',driveAccountId:'a',photos:p,...extra},now);
const allocate=(db,b,p,n='file',s=owner,c=now)=>recordDeviceAllocation(db,s,{batchId:b.batchId,photoId:p.id,driveFileId:n},c);
const verify=(db,b,p,n='file',bytes=webp,s=owner,c=now)=>verifyDevicePhoto(db,s,{batchId:b.batchId,photoId:p.id,driveFileId:n,observedBytes:bytes},c);
function mock(t,overrides={}){
 const {db,raw}=fixture(t);const files=new Map(),calls=[],state={root:'root',folder:'folder',account:'a',allow:true,capacity:true,moderation:true,lose:false,conflict:false,corrupt:false,wrongFolder:false};
 let generated=0;
 const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
 async function request(f,path,opts,source){
  assert.equal(f,'f');assert.equal(source,'hub-device-photo');assert.equal(opts.headers.Authorization,'Bearer fake-a');
  const u=new URL(path),method=opts.method||'GET';calls.push({path,method});assert.equal(u.origin,'https://www.googleapis.com');
  if(u.pathname.endsWith('/generateIds'))return json({ids:['file-'+(++generated)]});
  if(method==='POST'){
   assert.match(opts.headers['Content-Type'],/^multipart\/related; boundary=jn_/);
   const buf=Buffer.from(opts.body),prefix=buf.indexOf('\r\n\r\n')+4,metaEnd=buf.indexOf('\r\n--jn_',prefix);
   const metadata=JSON.parse(buf.subarray(prefix,metaEnd).toString());
   const bodyStart=buf.indexOf('\r\n\r\n',metaEnd)+4,bodyEnd=buf.indexOf('\r\n--jn_',bodyStart);
   const bytes=Buffer.from(buf.subarray(bodyStart,bodyEnd));
   // Drive bytes are sent only after the ledger ID exists.
   assert.equal(raw.prepare('SELECT drive_file_id FROM hub_device_photos WHERE id=?').get(metadata.appProperties.photoId).drive_file_id,metadata.id);
   assert.match(metadata.name,/^jn-hub-.*\.webp$/);assert.deepEqual(metadata.parents,['folder']);
   if(files.has(metadata.id))return json({},409);
   files.set(metadata.id,{metadata:{...metadata,trashed:false,size:String(bytes.length)},bytes});
   if(state.lose){state.lose=false;throw Error('simulated lost response');}
   if(state.conflict){state.conflict=false;return json({},409);}
   return json({id:metadata.id});
  }
  const file=u.pathname.split('/').at(-1);
  if(file===state.folder)return json({id:file,trashed:false,mimeType:'application/vnd.google-apps.folder',parents:[state.wrongFolder?'foreign':state.root],appProperties:{joyfulnestPurpose:'hub-device-folder',familyId:'f'}});
  const stored=files.get(file);if(!stored)return json({},404);
  if(u.searchParams.get('alt')==='media'){
   const bytes=Buffer.from(stored.bytes);if(state.corrupt)bytes[40]^=1;
   return new Response(bytes,{headers:{'Content-Type':'image/webp','Content-Length':String(bytes.length)}});
  }
  return json(stored.metadata);
 }
 const adapter=createDeviceDriveAdapter({db,request,resolveTarget:async(f,a)=>{assert.equal(f,'f');assert.equal(a,'a');return {drive_account_id:state.account,root_folder_id:state.root,folder_id:state.folder,token:'fake-a'};},checkWriteAllowed:async()=>state.allow,checkCapacity:async()=>state.capacity,approvePhoto:async()=>state.moderation,clock:()=>now,...overrides});
 const upload=(b,p=b.photos[0],bytes=webp,s=owner)=>adapter.upload(s,{batchId:b.batchId,photoId:p.id,bytes});
 return {db,raw,files,calls,state,adapter,upload};
}
const guest={family_id:'f',user_id:'guest',role:'guest'};
const origin='https://local-fixture.test',path='/api/family/hub/device';
function setup(t){
 const m=mock(t),state={canPost:true,calls:0,active:0,peak:0,selected:'a'};
 const runtime={clock:()=>now,canPost:async()=>state.canPost,selectDriveAccount:async()=>state.selected,checkWriteAllowed:async()=>m.state.allow,
 drive:{...m.adapter,upload:async(...args)=>{state.calls++;state.active++;state.peak=Math.max(state.peak,state.active);try{return await m.adapter.upload(...args);}finally{state.active--;}}}};
 const sessions={owner,other,foreign,guest},getSession=async req=>sessions[req.headers.get('X-Fixture-Member')]||null;
 const router=createDeviceHubRouter({db:m.db,getSession,runtime,enabled:true});
 const disabled=createDeviceHubRouter({db:m.db,getSession,runtime});
 const req=(endpoint,method='GET',body,role='owner',requestOrigin=origin,handler=router)=>{
  const headers={'X-Fixture-Member':role||'',Origin:requestOrigin};
  if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
  return handler(new Request(origin+path+endpoint,{method,headers,...(body?{body}:{})}));
 };
 const form=(requestId='req',captions=['one','two'],data=webp,mime='image/webp')=>{
  const f=new FormData();f.append('requestId',requestId);f.append('captions',JSON.stringify(captions));
  for(const c of captions)f.append('photos',new Blob([data],{type:mime}),'original-file.heic');
  return f;
 };
 const prep=async(...args)=>{const r=await req('/prepare','POST',form(...args));assert.equal(r.status,200,await r.clone().text());return r.json();};
 const pub=(batchId,body='Family story',audience='family',role='owner')=>req('/publish','POST',{batchId,body,audience},role);
 return {...m,driveState:m.state,state,runtime,req,form,prep,pub,disabled};
}
test('complete HTTP flow: bounded two-photo upload, seal, atomic post/outbox, private media and legacy passthrough',async t=>{
 const m=setup(t),b=await m.prep();
 assert.equal(b.photos.length,2);assert.equal(m.state.peak,2);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM family_hub_posts').get().n,1,'no post until publish');
 const result=await m.pub(b.batchId);assert.equal(result.status,201);const {postId}=await result.json();
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM event_outbox').get().n,1);
 const mapped=await attachDevicePosts(m.db,owner,[{id:'old',body:'legacy text'},{id:postId,body:'Family story'}]);
 assert.equal(mapped[0].photos,undefined);
 assert.deepEqual(mapped[1].photos.map(p=>p.caption),['one','two']);
 assert.equal(mapped[1].photos[0].drive_file_id,undefined);
 const uri='/media?postId='+postId+'&photoId='+b.photos[0].photoId;
 const media=await m.req(uri);assert.equal(media.status,200);assert.equal(media.headers.get('cache-control'),'private, no-store');assert.deepEqual(Buffer.from(await media.arrayBuffer()),webp);
 assert.equal((await m.req(uri,'GET',undefined,'guest')).status,404);
 assert.equal((await m.req(uri,'GET',undefined,'foreign')).status,404);
 assert.equal((await m.req(uri,'GET',undefined,null)).status,401);
 assert.deepEqual(await attachDevicePosts(m.db,guest,[{id:postId}]),[]);
});
test('shared post permits guest read only, private switch and soft delete revoke delivery',async t=>{
 const m=setup(t),b=await m.prep(),post=await (await m.pub(b.batchId,'Shared','guests')).json();
 const uri='/media?postId='+post.postId+'&photoId='+b.photos[1].photoId;
 assert.equal((await m.req(uri,'GET',undefined,'guest')).status,200);
 assert.equal((await attachDevicePosts(m.db,guest,[{id:post.postId}]))[0].photos.length,2);
 m.raw.prepare('DELETE FROM app_settings WHERE key=?').run('hub.audience.'+post.postId);
 assert.equal((await m.req(uri,'GET',undefined,'guest')).status,404);
 m.raw.prepare("UPDATE family_hub_posts SET deleted_at='2026-12-19' WHERE id=?").run(post.postId);
 assert.equal((await m.req(uri)).status,404);
 assert.equal(m.files.size,2,'soft deletion not Drive deletion');
});
test('pilot off, unauthorized, cross-origin, guest and denied owner posting fail before writes',async t=>{
 const m=setup(t);
 assert.equal((await m.req('/prepare','POST',m.form(),'owner',origin,m.disabled)).status,404);
 assert.equal((await m.req('/prepare','POST',m.form(),null)).status,401);
 assert.equal((await m.req('/prepare','POST',m.form(),'owner','https://foreign.test')).status,403);
 assert.equal((await m.req('/prepare','POST',m.form(),'guest')).status,403);
 m.state.canPost=false;assert.equal((await m.req('/prepare','POST',m.form())).status,403);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM hub_device_batches').get().n,0);
 assert.equal(m.files.size,0);
});
test('repeat preparation and publication idempotent; changed bytes or text conflicts',async t=>{
 const m=setup(t),b=await m.prep(),r=await m.prep();
 assert.equal(r.batchId,b.batchId);assert.equal(r.reused,true);assert.equal(m.files.size,2);
 assert.equal((await m.req('/prepare','POST',m.form('req',['changed','two']))).status,409);
 const a=await (await m.pub(b.batchId)).json();const repeat=await m.pub(b.batchId);
 assert.equal(repeat.status,200);assert.equal((await repeat.json()).postId,a.postId);
 assert.equal((await m.pub(b.batchId,'Changed')).status,409);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM event_outbox').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM family_hub_posts').get().n,2);
});
test('failed upload resumes same request and pinned account; incomplete publish denied',async t=>{
 const m=setup(t);m.driveState.lose=true;
 const failed=await m.req('/prepare','POST',m.form('resume',['one']));assert.equal(failed.status,503);
 const batch=m.raw.prepare('SELECT id FROM hub_device_batches').get().id;
 assert.equal((await m.pub(batch)).status,404);
 m.state.selected='other-account';
 const b=await m.prep('resume',['one']);assert.equal(b.batchId,batch);assert.equal(m.files.size,1);
 assert.equal((await m.pub(b.batchId)).status,201);
});
test('atomic publication rollback if event outbox fails; retry produces one post',async t=>{
 const m=setup(t),b=await m.prep();
 m.raw.exec("CREATE TRIGGER fail_outbox BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'forced failure'); END");
 assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM family_hub_posts').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM hub_device_posts').get().n,0);
 m.raw.exec('DROP TRIGGER fail_outbox');
 assert.equal((await m.pub(b.batchId)).status,201);
});
test('oversized, invalid MIME, count, metadata and unknown form fields rejected',async t=>{
 const m=setup(t);
 assert.equal((await m.req('/prepare','POST',m.form('x',Array(10).fill('x')))).status,400);
 assert.equal((await m.req('/prepare','POST',m.form('x',['x'],webp,'image/jpeg'))).status,400);
 assert.equal((await m.req('/prepare','POST',m.form('x',['x'],Buffer.alloc(250001)))).status,400);
 const extra=m.form();extra.append('driveAccountId','foreign');assert.equal((await m.req('/prepare','POST',extra)).status,400);
 const huge=new FormData();huge.append('requestId','y');huge.append('captions','["a"]');huge.append('photos',new Blob([Buffer.alloc(2400000)],{type:'image/webp'}),'huge.webp');
 assert.equal((await m.req('/prepare','POST',huge)).status,413);
 assert.equal(m.files.size,0);
});
test('recovery exports publication, caption, audience and verifies bytes; revocation denies reads',async t=>{
 const m=setup(t),b=await m.prep(),result=await (await m.pub(b.batchId,'Story','guests')).json();
 const page=await devicePublishedRecoveryPage(m.db,'f');
 assert.equal(page.items.length,2);
 for(const item of page.items){assert.equal(item.publication.post_id,result.postId);assert.equal(item.publication.audience,'guests');assert.equal(item.publication.body,'Story');}
 assert.equal(await verifyPublishedRecoveryPage(m.adapter,page),true);
 m.raw.exec("UPDATE family_members SET status='removed' WHERE user_id='guest'");
 assert.equal((await m.req('/media?postId='+result.postId+'&photoId='+b.photos[0].photoId,'GET',undefined,'guest')).status,403);
});
