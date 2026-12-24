import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildDevicePhotoPlan,reserveDevicePhotos,recordDeviceAllocation,verifyDevicePhoto,sealDeviceBatch,abandonDeviceBatch} from './hub-device-photos.mjs';
import {createDeviceDriveAdapter} from './hub-device-drive.mjs';
import {deviceRecoveryPage,verifyDeviceRecoveryPage} from './hub-device-recovery.mjs';
import {createDeviceHubRouter} from './hub-device-http.mjs';
import {createDeviceMemoryRouting} from './hub-device-memory-intent.mjs';
import {listSharedAlbumPhotos,readSharedAlbumPhoto} from './hub-device-shared-media.mjs';
import {createDeviceNewAlbumProvisioner} from './hub-device-new-album.mjs';
import {sharedMediaReferenceState} from './hub-device-deletion.mjs';
import {deviceSharedRecoveryPage,verifyDeviceSharedRecoveryPage} from './hub-device-shared-recovery.mjs';
import {buildDeviceMemoryRouting,buildDeviceNewAlbumProvisioner} from '../../src/hub-device-runtime.mjs';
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
 raw.exec("INSERT INTO app_settings(key,value_json,scope) VALUES('feature:controlled_family_beta:f','true','platform');");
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
function setup(t,enableMemories=false,enableShared=false,enableNewAlbum=false,enableDeletion=false){
 const m=mock(t),state={canPost:true,calls:0,active:0,peak:0,selected:'a',selections:[],canSave:true,capacityGuard:null,albumProbes:[]};
 const runtime={clock:()=>now,canPost:async()=>state.canPost,selectDriveAccount:async(f,bytes)=>{state.selections.push([f,bytes]);return state.selected;},checkWriteAllowed:async()=>m.state.allow,
 drive:{...m.adapter,upload:async(...args)=>{state.calls++;state.active++;state.peak=Math.max(state.peak,state.active);try{return await m.adapter.upload(...args);}finally{state.active--;}}}};
 if(enableMemories){
  m.raw.exec(`CREATE TABLE family_memory_albums(id TEXT PRIMARY KEY,family_id TEXT,name TEXT,drive_folder_id TEXT,drive_account_id TEXT,deletion_state TEXT);
   INSERT INTO family_memory_albums VALUES('existing','f','Family trip','album-folder','a','active'),('foreign-album','g','Private','foreign-folder','b','active'),('deleting','f','Removed','removed-folder','a','deleting');`);
  m.raw.exec(readFileSync(new URL('./hub-device-memory-intent-draft.sql',import.meta.url),'utf8'));
  runtime.memoryRouting=createDeviceMemoryRouting({
   db:m.db,familyId:'f',selectDriveAccount:runtime.selectDriveAccount,
   resolveTarget:async(f,a)=>{state.albumProbes.push([f,a]);return a==='a'?{drive_account_id:a,token:'fake-a'}:null;},
   checkCapacity:async()=>state.capacityGuard,canSave:async()=>state.canSave
  });
 }
 if(enableShared){
  m.raw.exec(readFileSync(new URL('./hub-device-shared-media-draft.sql',import.meta.url),'utf8'));
  runtime.sharedMedia=true;
 }
 if(enableNewAlbum){
  m.raw.exec(`ALTER TABLE family_memory_albums ADD COLUMN created_at TEXT;
   ALTER TABLE family_memory_albums ADD COLUMN updated_at TEXT;
   ALTER TABLE family_memory_albums ADD COLUMN created_by TEXT;
   CREATE UNIQUE INDEX fixture_album_name ON family_memory_albums(family_id,name);
   ALTER TABLE family_drive_accounts ADD COLUMN root_folder_id TEXT;
   UPDATE family_drive_accounts SET root_folder_id='root' WHERE id='a';
   CREATE TABLE family_recovery_jobs(id TEXT PRIMARY KEY,source_family_id TEXT,target_family_id TEXT);`);
  m.raw.exec(readFileSync(new URL('./hub-device-new-album-draft.sql',import.meta.url),'utf8'));
  const env={DB:m.db};
  state.albumFolders=new Map();state.folderCalls=[];state.folderGenerated=0;state.folderCreated=0;
  runtime.newAlbumProvisioner=buildDeviceNewAlbumProvisioner(env,'f',{
   getConnection:async(e,f,a)=>{assert.equal(e,env);return m.raw.prepare("SELECT * FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''").get(f,a);},
   getToken:async(e,f,album,a)=>{assert.equal(e,env);assert.equal(f,'f');assert.equal(album,null);assert.equal(a,'a');return 'fake-a';},
   getFolder:async(f,a,root)=>({family_id:f,drive_account_id:a,root_folder_id:root,folder_id:'folder',state:'ready'}),
   checkCapacity:async()=>null,canSave:async()=>state.canSave,
   request:async(e,f,path,options,source)=>{
    assert.equal(e,env);assert.equal(f,'f');assert.equal(source,'hub-device-album');assert.equal(options.headers.Authorization,'Bearer fake-a');
    const url=new URL(path),method=options.method||'GET';assert.equal(url.origin,'https://www.googleapis.com');
    state.folderCalls.push([method,url.pathname]);
    const json=(body,status=200)=>Response.json(body,{status});
    if(url.pathname.endsWith('/generateIds')){
     const id='album-folder-'+(++state.folderGenerated);
     if(state.afterFolderGenerate)await state.afterFolderGenerate();
     return json({ids:state.invalidFolderIds?[id,'extra']:[id]});
    }
    if(method==='POST'){
     const metadata=JSON.parse(options.body),row=m.raw.prepare('SELECT * FROM hub_device_new_albums WHERE folder_id=?').get(metadata.id);
     assert.ok(row);assert.equal(row.state,'allocated');assert.deepEqual(metadata.parents,['root']);
     assert.equal(metadata.appProperties.albumId,row.album_id);assert.equal(metadata.appProperties.batchId,row.batch_id);
     assert.equal(metadata.appProperties.familyId,'f');assert.equal(metadata.appProperties.driveAccountKey,'account:a');
     if(state.albumFolders.has(metadata.id))return json({},409);
     state.folderCreated++;state.albumFolders.set(metadata.id,{...metadata,trashed:false});
     if(state.loseFolder){state.loseFolder=false;throw Error('Lost album create response');}
     if(state.conflictFolder){state.conflictFolder=false;return json({},409);}
     return json({id:metadata.id});
    }
    const folder=state.albumFolders.get(url.pathname.split('/').at(-1));if(!folder)return json({},404);
    if(state.afterFolderRead)await state.afterFolderRead();
    return json(state.corruptFolder?{...folder,parents:['wrong-root']}:folder);
   }
  });
 }
 if(enableDeletion){
  m.raw.exec(`UPDATE family_memory_albums SET created_by='u' WHERE family_id='f';
   CREATE TABLE family_media(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,drive_file_id TEXT,thumbnail_drive_file_id TEXT,viewer_drive_file_id TEXT);
   CREATE TABLE family_media_references(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,drive_file_id TEXT);
   CREATE TABLE memory_upload_sessions(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,status TEXT);
   CREATE TABLE memory_delete_jobs(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,media_id TEXT,job_type TEXT,status TEXT);
   CREATE TABLE hub_post_comments(id TEXT PRIMARY KEY,family_id TEXT,post_id TEXT);
   CREATE TABLE hub_post_reactions(family_id TEXT,post_id TEXT,user_id TEXT);
   CREATE TABLE notifications(id TEXT PRIMARY KEY,family_id TEXT,event_type TEXT,resource_id TEXT);`);
  m.raw.exec(readFileSync(new URL('./hub-device-deletion-draft.sql',import.meta.url),'utf8'));
  runtime.sharedDeletion=true;
 }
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
const memoryForm=(m,requestId,memories,captions=['one'])=>{
 const form=m.form(requestId,captions);
 if(memories!==undefined)form.append('memories',JSON.stringify(memories));
 return form;
};
const prepareMemories=(m,id,memories,role='owner')=>m.req('/prepare','POST',memoryForm(m,id,memories),role);
const existingMemory={saveToMemories:true,albumId:'existing'};
test('HTTP staging preserves blocked, review, and unavailable moderation outcomes without uploading',async t=>{
 const m=setup(t);
 for(const [decision,status,code,reason] of [
  [{approved:false,status:'blocked',reason:'graphic-violence'},422,'photo-moderation-rejected','graphic-violence'],
  [{approved:false,status:'review',reason:'child-protection-review'},503,'photo-owner-review-unavailable','child-protection-review'],
  [{approved:false,status:'unavailable',reason:'moderation-unavailable'},503,'photo-moderation-unavailable','moderation-unavailable']
 ]){
  m.driveState.moderation=decision;
  const response=await m.req('/prepare','POST',m.form('req-'+decision.status,['one']));
  assert.equal(response.status,status);const body=await response.json();
  assert.equal(body.code,code);assert.equal(body.reason,reason);assert.equal(body.moderationStatus,decision.status);
  assert.equal(m.calls.filter(x=>x.method==='POST').length,0);
 }
});
test('complete HTTP flow: bounded two-photo upload, seal, atomic post/outbox, private media and legacy passthrough',async t=>{
 const m=setup(t),b=await m.prep();
 assert.equal(b.photos.length,2);assert.equal(m.state.peak,2);
 assert.deepEqual(m.state.selections,[['f',2*webp.length]]);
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
 assert.deepEqual(m.state.selections,[['f',2*webp.length]]);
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
 assert.deepEqual(m.state.selections,[['f',webp.length]]);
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

test('05A OFF is the default; persisted OFF permits post-only publication with no album mutation',async t=>{
 const m=setup(t,true),r=await prepareMemories(m,'off',undefined);
 assert.equal(r.status,200,await r.clone().text());const b=await r.json();
 const row=m.raw.prepare('SELECT * FROM hub_device_memory_intents').get();
 assert.equal(row.mode,'off');assert.equal(row.album_id,null);assert.equal(row.drive_account_id,'a');
 assert.deepEqual(m.state.selections,[['f',webp.length]]);
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
});
test('05A existing album pins original account rather than selected active Drive; ON cannot publish post-only',async t=>{
 const m=setup(t,true);m.state.selected='other-account';
 const r=await prepareMemories(m,'existing-request',existingMemory);
 assert.equal(r.status,200,await r.clone().text());const b=await r.json();
 const row=m.raw.prepare('SELECT * FROM hub_device_memory_intents').get();
 assert.equal(row.mode,'existing');assert.equal(row.album_id,'existing');assert.equal(row.album_folder_id,'album-folder');
 assert.equal(row.drive_account_id,'a');assert.deepEqual(m.state.selections,[]);assert.deepEqual(m.state.albumProbes,[['f','a']]);
 assert.equal(m.raw.prepare('SELECT drive_account_id FROM hub_device_batches').get().drive_account_id,'a');
 assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_hub_posts').get().n,1);
 assert.equal(m.files.size,1);
 assert.equal((await prepareMemories(m,'existing-request',{saveToMemories:false})).status,409);
});
test('05A existing album full/unknown, foreign and deleting album fail without fallback or photo writes',async t=>{
 const m=setup(t,true);
 m.state.capacityGuard=new Response(null,{status:409});
 assert.equal((await prepareMemories(m,'full',existingMemory)).status,409);
 m.state.capacityGuard=new Response(null,{status:503});
 assert.equal((await prepareMemories(m,'unknown',existingMemory)).status,503);
 m.state.capacityGuard=null;
 assert.equal((await prepareMemories(m,'foreign',{saveToMemories:true,albumId:'foreign-album'})).status,404);
 assert.equal((await prepareMemories(m,'deleted',{saveToMemories:true,albumId:'deleting'})).status,409);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,0);
 assert.equal(m.files.size,0);assert.deepEqual(m.state.selections,[]);
});
test('05A new album normalizes name, pins selected account, rejects duplicate name and tampered retry',async t=>{
 const m=setup(t,true);
 assert.equal((await prepareMemories(m,'dupe',{saveToMemories:true,albumName:' Family trip '})).status,409);
 const r=await prepareMemories(m,'new',{saveToMemories:true,albumName:' New memories '});
 assert.equal(r.status,200,await r.clone().text());const b=await r.json();
 const row=m.raw.prepare('SELECT * FROM hub_device_memory_intents').get();
 assert.equal(row.album_name,'New memories');assert.equal(row.mode,'new');assert.equal(row.drive_account_id,'a');
 m.state.selected='other-account';
 const retry=await prepareMemories(m,'new',{saveToMemories:true,albumName:'New memories'});
 assert.equal(retry.status,200);assert.equal((await retry.json()).batchId,b.batchId);
 assert.equal((await prepareMemories(m,'new',{saveToMemories:true,albumName:'Changed'})).status,409);
 assert.deepEqual(m.state.selections,[['f',webp.length]]);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
 assert.equal(m.files.size,1);
});
test('05A failed upload retries pinned album only; changed mapping or revoked permission blocks reuse',async t=>{
 const m=setup(t,true);m.driveState.lose=true;
 assert.equal((await prepareMemories(m,'resume-memory',existingMemory)).status,503);
 const row=m.raw.prepare('SELECT * FROM hub_device_memory_intents').get();
 assert.equal(row.album_folder_id,'album-folder');
 m.state.selected='other-account';
 m.raw.exec("UPDATE family_memory_albums SET drive_folder_id='changed' WHERE id='existing'");
 assert.equal((await prepareMemories(m,'resume-memory',existingMemory)).status,409);
 m.raw.exec("UPDATE family_memory_albums SET drive_folder_id='album-folder' WHERE id='existing'");
 m.state.canSave=false;assert.equal((await prepareMemories(m,'resume-memory',existingMemory)).status,403);
 m.state.canSave=true;
 assert.equal((await prepareMemories(m,'resume-memory',existingMemory)).status,200);
 assert.deepEqual(m.state.albumProbes,[['f','a']]);assert.deepEqual(m.state.selections,[]);assert.equal(m.files.size,1);
});
test('05A malformed or unauthorized album intent rejected before reservation and legacy gate unchanged',async t=>{
 const m=setup(t,true);
 for(const value of [null,{}, {saveToMemories:'true'}, {saveToMemories:false,albumId:'existing'}, {saveToMemories:true}, {saveToMemories:true,albumId:'existing',albumName:'New'}, {saveToMemories:true,albumName:' '}, {saveToMemories:true,albumName:'n'.repeat(81)}, {saveToMemories:true,albumId:'existing',driveAccountId:'a'}])
  assert.equal((await prepareMemories(m,'bad',value)).status,400,JSON.stringify(value));
 assert.equal((await prepareMemories(m,'guest',existingMemory,'guest')).status,403);
 m.state.canSave=false;assert.equal((await prepareMemories(m,'denied',existingMemory)).status,403);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,0);
 assert.deepEqual(m.state.albumProbes,[]);assert.equal(m.files.size,0);
 const legacy=setup(t);
 assert.equal((await prepareMemories(legacy,'legacy',existingMemory)).status,400);
 assert.equal(legacy.files.size,0);
});
test('05A intent insert is atomic with reservation; draft rejects mutation and publication bypass',async t=>{
 const m=setup(t,true);
 m.raw.exec("CREATE TRIGGER forced_intent_failure BEFORE INSERT ON hub_device_memory_intents BEGIN SELECT RAISE(ABORT,'forced'); END");
 assert.equal((await prepareMemories(m,'atomic',existingMemory)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,0);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_photos').get().n,0);
 assert.equal(m.files.size,0);
 m.raw.exec('DROP TRIGGER forced_intent_failure');
 const b=await (await prepareMemories(m,'atomic',existingMemory)).json();
 assert.throws(()=>m.raw.exec("UPDATE hub_device_memory_intents SET mode='off'"),/Immutable/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_memory_intents'),/lifecycle reconciliation/);
 // SQL publication guard remains active even if the internal routing dependency goes missing.
 delete m.runtime.memoryRouting;
 assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_hub_posts').get().n,1);
});
test('05A dynamic Worker composition resolves primary/inactive exact album account, never active fallback',async t=>{
 const m=setup(t,true);
 m.raw.exec(`ALTER TABLE family_drive_accounts ADD COLUMN root_folder_id TEXT;
 ALTER TABLE family_drive_accounts ADD COLUMN is_active INTEGER;
 ALTER TABLE family_drive_accounts ADD COLUMN connected_at TEXT;
 ALTER TABLE family_drive_connections ADD COLUMN root_folder_id TEXT;
 UPDATE family_drive_accounts SET root_folder_id='root-a',is_active=0,connected_at='01' WHERE id='a';
 UPDATE family_drive_connections SET root_folder_id='root-primary' WHERE family_id='f';
 INSERT INTO family_drive_accounts(id,family_id,refresh_token_encrypted,root_folder_id,is_active,connected_at) VALUES('active','f','fixture','root-active',1,'02');
 INSERT INTO family_memory_albums VALUES('primary','f','Primary album','primary-folder',NULL,'active');`);
 const env={DB:m.db},calls=[];
 const routing=buildDeviceMemoryRouting(env,'f',{
  getConnection:async(e,f,a)=>{assert.equal(e,env);return a===null?m.raw.prepare('SELECT * FROM family_drive_connections WHERE family_id=?').get(f):m.raw.prepare('SELECT * FROM family_drive_accounts WHERE family_id=? AND id=?').get(f,a);},
  getToken:async(e,f,album,a)=>{assert.equal(e,env);assert.equal(album,null);calls.push(['token',f,a]);return 'token-'+(a??'primary');},
  checkCapacity:async(e,f,t,n)=>{calls.push(['capacity',f,t,n]);return null;},
  getFolder:async(f,a,root)=>({family_id:f,drive_account_id:a,root_folder_id:root,folder_id:'folder-'+(a??'primary'),state:'ready'}),
  canSave:async()=>true
 });
 assert.equal((await routing.plan(owner,existingMemory,123)).drive_account_id,'a');
 assert.equal((await routing.plan(owner,{saveToMemories:true,albumId:'primary'},123)).drive_account_id,null);
 assert.equal((await routing.plan(owner,{saveToMemories:true,albumName:'New'},123)).drive_account_id,'active');
 assert.deepEqual(calls.filter(x=>x[0]==='capacity').map(x=>x[2]),['token-a','token-primary','token-active']);
});

test('05A SQL guard rejects account, family and existing-album mapping mismatches',async t=>{
 const m=setup(t,true),b=await reserveDevicePhotos(m.db,owner,{requestId:'raw',driveAccountId:'a',photos:[photo()]},now);
 const stmt=m.raw.prepare('INSERT INTO hub_device_memory_intents VALUES(?,?,?,?,?,?,?)');
 for(const args of [
  [b.batchId,'g','off',null,null,null,'a'],
  [b.batchId,'f','off',null,null,null,null],
  [b.batchId,'f','existing','existing',null,'wrong-folder','a'],
  [b.batchId,'f','existing','foreign-album',null,'foreign-folder','a'],
  [b.batchId,'f','new',null,'Family trip',null,'a']
 ])assert.throws(()=>stmt.run(...args),/Invalid device album intent/);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_memory_intents').get().n,0);
});
test('05A album mapping change while bytes upload blocks sealing and later retry reconciles',async t=>{
 const m=setup(t,true),upload=m.runtime.drive.upload;
 m.runtime.drive.upload=async(...args)=>{
  const result=await upload(...args);
  m.raw.exec("UPDATE family_memory_albums SET drive_folder_id='changed-during-upload' WHERE id='existing'");
  return result;
 };
 assert.equal((await prepareMemories(m,'mapping-race',existingMemory)).status,409);
 assert.equal(m.raw.prepare('SELECT state FROM hub_device_batches').get().state,'reserved');
 assert.equal(m.files.size,1);
 m.runtime.drive.upload=upload;
 m.raw.exec("UPDATE family_memory_albums SET drive_folder_id='album-folder' WHERE id='existing'");
 assert.equal((await prepareMemories(m,'mapping-race',existingMemory)).status,200);
 assert.equal(m.files.size,1);
});

const webp2=Buffer.from('UklGRjgAAABXRUJQVlA4ICwAAACwAQCdASoIAAYAAUAiJaACdLoABGaAAP7vFQf3BmfV20r/5gn8uvl1yXAAAA==','base64');
const offIntent=a=>({mode:'off',album_id:null,album_name:null,album_folder_id:null,drive_account_id:a});
function sharedForm(m,id,memories=existingMemory){
 const f=memoryForm(m,id,memories,['first']);
 f.set('captions','["first","second"]');
 f.append('photos',new Blob([webp2],{type:'image/webp'}),'second.webp');
 return f;
}
test('05B existing album and post atomically share two physical files, ordered captions and idempotent publish',async t=>{
 const m=setup(t,true,true),r=await m.req('/prepare','POST',sharedForm(m,'shared'));
 assert.equal(r.status,200,await r.clone().text());const b=await r.json();
 assert.equal(m.files.size,2);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,2);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,0);
 const published=await m.pub(b.batchId);assert.equal(published.status,201,await published.clone().text());const {postId}=await published.json();
 const photos=(await listSharedAlbumPhotos(m.db,owner,'existing')).photos;
 assert.deepEqual(photos.map(p=>p.photoId),b.photos.map(p=>p.photoId));assert.deepEqual(photos.map(p=>p.caption),['first','second']);
 assert.ok(photos.every(p=>!('drive_file_id' in p)&&!('sha256' in p)));
 for(const [i,bytes] of [webp,webp2].entries()){
  const p=b.photos[i],album=await readSharedAlbumPhoto(m.db,owner,'existing',p.photoId,m.adapter);
  const post=await m.req('/media?postId='+postId+'&photoId='+p.photoId);
  assert.equal(album.headers.get('cache-control'),'private, no-store');
  assert.deepEqual(Buffer.from(await album.arrayBuffer()),bytes);
  assert.deepEqual(Buffer.from(await post.arrayBuffer()),bytes);
 }
 const retry=await m.pub(b.batchId);assert.equal(retry.status,200);assert.equal((await retry.json()).postId,postId);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,2);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM event_outbox').get().n,1);assert.equal(m.files.size,2);
});
test('05B exact duplicates within selection rejected before reservations or Drive requests',async t=>{
 const m=setup(t,true,true),r=await m.req('/prepare','POST',memoryForm(m,'duplicate-selection',existingMemory,['a','b']));
 assert.equal(r.status,409);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,0);
 assert.deepEqual(m.calls,[]);assert.deepEqual(m.state.selections,[]);
});
test('05B family-wide duplicate claim blocks different request/user/account before any new Drive write',async t=>{
 const m=setup(t,true,true);
 assert.equal((await prepareMemories(m,'original',existingMemory)).status,200);
 const calls=m.calls.length,original=m.raw.prepare('SELECT * FROM hub_device_media_claims').get();
 assert.equal((await prepareMemories(m,'duplicate',existingMemory,'other')).status,409);
 assert.equal((await prepareMemories(m,'duplicate-off',{saveToMemories:false})).status,409);
 await assert.rejects(reserveDevicePhotos(m.db,owner,{requestId:'other-account',driveAccountId:null,photos:[photo()],memoryIntent:offIntent(null),sharedMedia:true},now),e=>e.status===409);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,1);
 assert.deepEqual(m.raw.prepare('SELECT * FROM hub_device_media_claims').get(),original);
 assert.equal(m.calls.length,calls);assert.equal(m.files.size,1);
 const r=await reserveDevicePhotos(m.db,foreign,{requestId:'foreign-independent',driveAccountId:'b',photos:[photo()],memoryIntent:offIntent('b'),sharedMedia:true},now);
 assert.ok(r.batchId);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,2);
});
test('05B mixed duplicate batch rolls back other unique claims too',async t=>{
 const m=setup(t,true,true);assert.equal((await prepareMemories(m,'original',existingMemory)).status,200);
 const calls=m.calls.length;
 assert.equal((await m.req('/prepare','POST',sharedForm(m,'mixed'))).status,409);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_photos').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_memory_intents').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,1);
 assert.equal(m.calls.length,calls);
});
test('05B recovery reserves claim before upload, ambiguous write rejects new request but original retry reconciles',async t=>{
 const m=setup(t,true,true);m.driveState.lose=true;
 assert.equal((await prepareMemories(m,'recover',existingMemory)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,1);
 assert.equal(m.files.size,1);
 const calls=m.calls.length;
 assert.equal((await prepareMemories(m,'another',existingMemory)).status,409);assert.equal(m.calls.length,calls);
 const r=await prepareMemories(m,'recover',existingMemory);assert.equal(r.status,200);const b=await r.json();
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.equal(m.files.size,1);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,1);
});
test('05B competing reservations are serialized by unique claim, never both reserved',async t=>{
 const m=setup(t,true,true);
 // Model atomic D1 batches on the single local SQLite connection.
 let tail=Promise.resolve();const oldBatch=m.db.batch;
 m.db.batch=stmts=>{const result=tail.then(()=>oldBatch(stmts));tail=result.catch(()=>{});return result;};
 const reserveFor=(s,key)=>reserveDevicePhotos(m.db,s,{requestId:key,driveAccountId:'a',photos:[photo()],memoryIntent:offIntent('a'),sharedMedia:true},now);
 const results=await Promise.allSettled([reserveFor(owner,'first'),reserveFor(other,'second')]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(results.find(x=>x.status==='rejected').reason.status,409);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_batches').get().n,1);
});
test('05B publication rollback on outbox failure removes all album references and post, retry saves once',async t=>{
 const m=setup(t,true,true),b=await (await prepareMemories(m,'rollback',existingMemory)).json();
 m.raw.exec("CREATE TRIGGER fail_shared_outbox BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'forced'); END");
 assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,0);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_posts').get().n,0);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_hub_posts').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,1);
 m.raw.exec('DROP TRIGGER fail_shared_outbox');
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,1);assert.equal(m.files.size,1);
});
test('05B independent album/post authorization, post soft delete does not remove shared album bytes',async t=>{
 const m=setup(t,true,true),b=await (await prepareMemories(m,'private',existingMemory)).json();
 const {postId}=await (await m.pub(b.batchId,'Shared post','guests')).json(),p=b.photos[0].photoId;
 assert.equal((await m.req('/media?postId='+postId+'&photoId='+p,'GET',undefined,'guest')).status,200);
 await assert.rejects(readSharedAlbumPhoto(m.db,guest,'existing',p,m.adapter),e=>e.status===404);
 await assert.rejects(listSharedAlbumPhotos(m.db,foreign,'existing'),e=>e.status===404);
 // Connected Family membership is resolved to guest role before this helper,
 // so both guest identities receive the same album audience policy.
 m.raw.exec("INSERT INTO users VALUES('connected','active'); INSERT INTO family_members VALUES('f','connected','guest','active')");
 const connected={family_id:'f',user_id:'connected',role:'guest'};
 await assert.rejects(listSharedAlbumPhotos(m.db,connected,'existing'),e=>e.status===404);
 m.raw.exec("INSERT INTO app_settings(key,value_json,scope,family_id) VALUES('album.audience.existing','true','family','f')");
 for(const s of [guest,connected])assert.equal((await listSharedAlbumPhotos(m.db,s,'existing')).photos[0].photoId,p);
 m.raw.prepare("UPDATE family_hub_posts SET deleted_at='2026-12-20' WHERE id=?").run(postId);
 assert.equal((await m.req('/media?postId='+postId+'&photoId='+p)).status,404);
 assert.deepEqual(Buffer.from(await (await readSharedAlbumPhoto(m.db,owner,'existing',p,m.adapter)).arrayBuffer()),webp);
 m.raw.exec("DELETE FROM app_settings WHERE key='album.audience.existing'");
 await assert.rejects(readSharedAlbumPhoto(m.db,guest,'existing',p,m.adapter),e=>e.status===404);
 assert.equal(m.files.size,1);
});
test('05B album access is rechecked after asynchronous Drive readback',async t=>{
 const m=setup(t,true,true),b=await (await prepareMemories(m,'revoke',existingMemory)).json();
 assert.equal((await m.pub(b.batchId)).status,201);
 m.raw.exec("INSERT INTO app_settings(key,value_json,scope,family_id) VALUES('album.audience.existing','true','family','f')");
 const drive={readVerifiedPhoto:async(...args)=>{const data=await m.adapter.readVerifiedPhoto(...args);m.raw.exec("DELETE FROM app_settings WHERE key='album.audience.existing'");return data;}};
 await assert.rejects(readSharedAlbumPhoto(m.db,guest,'existing',b.photos[0].photoId,drive),e=>e.status===404);
});
test('05B draft guards block foreign/partial links and destructive changes while shared references exist',async t=>{
 const m=setup(t,true,true),b=await (await prepareMemories(m,'guarded',existingMemory)).json(),p=b.photos[0].photoId;
 const insert=m.raw.prepare('INSERT INTO hub_device_album_refs VALUES(?,?,?,?)');
 assert.throws(()=>insert.run('g','foreign-album',p,b.batchId),/Invalid shared album reference/);
 assert.throws(()=>insert.run('f','deleting',p,b.batchId),/Invalid shared album reference/);
 assert.throws(()=>m.raw.exec("UPDATE hub_device_media_claims SET sha256='"+'a'.repeat(64)+"'"),/Immutable/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_photos'),/lifecycle reconciliation/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_media_claims'),/lifecycle reconciliation/);
 // Directly bypassing service without album reference fails closed.
 m.raw.exec("INSERT INTO family_hub_posts VALUES('bypass','f','u','bypass','family','2026-12-19','2026-12-19',NULL)");
 assert.throws(()=>m.raw.prepare('INSERT INTO hub_device_posts VALUES(?,?,?,?)').run('bypass','f',b.batchId,'a'.repeat(64)),/Memories publication not ready/);
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.throws(()=>m.raw.exec("DELETE FROM family_memory_albums WHERE id='existing'"),/shared media references/);
 assert.throws(()=>m.raw.exec("UPDATE family_memory_albums SET deletion_state='deleting' WHERE id='existing'"),/shared media references/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_album_refs'),/lifecycle reconciliation/);
});
test('05B OFF has no album reference, new album ON remains blocked pending provisioning',async t=>{
 const m=setup(t,true,true),b=await (await prepareMemories(m,'off-shared',{saveToMemories:false})).json();
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,0);
 const form=memoryForm(m,'new-shared',{saveToMemories:true,albumName:'New'},['second']);
 form.set('photos',new Blob([webp2],{type:'image/webp'}),'second.webp');
 const response=await m.req('/prepare','POST',form);assert.equal(response.status,200);
 assert.equal((await m.pub((await response.json()).batchId)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,0);
});

test('05B missing claim ledger on a prior 05A reservation fails closed, no implicit backfill',async t=>{
 const m=setup(t,true);
 const r=await prepareMemories(m,'old-05a',existingMemory);assert.equal(r.status,200);const b=await r.json();
 m.raw.exec(readFileSync(new URL('./hub-device-shared-media-draft.sql',import.meta.url),'utf8'));
 m.runtime.sharedMedia=true;
 assert.equal((await prepareMemories(m,'old-05a',existingMemory)).status,409);
 assert.equal((await m.pub(b.batchId)).status,409);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,0);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,0);
 assert.equal(m.files.size,1);
});

const newMemory=name=>({saveToMemories:true,albumName:name});
const newSetup=t=>setup(t,true,true,true);
const prepareNew=async(m,id,name,second=false)=>{
 const form=memoryForm(m,id,newMemory(name),['caption']);
 if(second)form.set('photos',new Blob([webp2],{type:'image/webp'}),'second.webp');
 const response=await m.req('/prepare','POST',form);assert.equal(response.status,200,await response.clone().text());return response.json();
};
test('05C new Album ON publishes one folder, one visible album and one shared photo with original account',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'new-1','New family album');
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_new_albums').get().n,0);assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
 m.state.selected='other-account';
 const response=await m.pub(b.batchId);assert.equal(response.status,201,await response.clone().text());const {postId}=await response.json();
 const n=m.raw.prepare('SELECT * FROM hub_device_new_albums').get(),a=m.raw.prepare('SELECT * FROM family_memory_albums WHERE id=?').get(n.album_id);
 assert.equal(n.state,'committed');assert.equal(a.name,'New family album');assert.equal(a.drive_account_id,'a');assert.equal(a.drive_folder_id,n.folder_id);assert.equal(a.created_by,'u');
 assert.equal(n.root_folder_id,'root');assert.equal(m.state.folderCreated,1);assert.equal(m.files.size,1);assert.deepEqual(m.state.selections,[['f',webp.length]]);
 assert.equal((await listSharedAlbumPhotos(m.db,owner,a.id)).photos[0].photoId,b.photos[0].photoId);
 assert.deepEqual(Buffer.from(await (await readSharedAlbumPhoto(m.db,owner,a.id,b.photos[0].photoId,m.adapter)).arrayBuffer()),webp);
 assert.equal((await m.req('/media?postId='+postId+'&photoId='+b.photos[0].photoId)).status,200);
 const retry=await m.pub(b.batchId);assert.equal(retry.status,200);assert.equal((await retry.json()).postId,postId);
 const prepRetry=await prepareNew(m,'new-1','New family album');assert.equal(prepRetry.batchId,b.batchId);assert.equal(prepRetry.reused,true);
 assert.equal(m.state.folderCreated,1);assert.equal(m.raw.prepare('SELECT count(*) n FROM event_outbox').get().n,1);
});
test('05C lost create response reconciles same durable ID on retry; no visible album until publication',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'lost','Lost album');m.state.loseFolder=true;
 assert.equal((await m.pub(b.batchId)).status,503);
 const original=m.raw.prepare('SELECT * FROM hub_device_new_albums').get();
 assert.equal(original.state,'allocated');assert.equal(m.state.folderCreated,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_posts').get().n,0);
 assert.equal((await m.pub(b.batchId)).status,201);
 const ready=m.raw.prepare('SELECT * FROM hub_device_new_albums').get();assert.equal(ready.album_id,original.album_id);assert.equal(ready.folder_id,original.folder_id);assert.equal(ready.state,'committed');
 assert.equal(m.state.folderGenerated,1);assert.equal(m.state.folderCreated,1);
});
test('05C Drive 409 readback reconciles exact id, never allocates replacement',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'conflict','Conflict album');m.state.conflictFolder=true;
 assert.equal((await m.pub(b.batchId)).status,201);assert.equal(m.state.folderGenerated,1);assert.equal(m.state.folderCreated,1);
});
test('05C outbox failure rolls back visible album, links, post and committed state; ready folder reused',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'rollback-new','Rollback album');
 m.raw.exec("CREATE TRIGGER fail_new_outbox BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'forced'); END");
 assert.equal((await m.pub(b.batchId)).status,503);
 const n=m.raw.prepare('SELECT * FROM hub_device_new_albums').get();assert.equal(n.state,'ready');
 for(const table of ['hub_device_album_refs','hub_device_posts','event_outbox'])assert.equal(m.raw.prepare('SELECT count(*) n FROM '+table).get().n,0);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
 assert.equal(m.state.folderCreated,1);
 m.raw.exec('DROP TRIGGER fail_new_outbox');
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.equal(m.raw.prepare('SELECT state FROM hub_device_new_albums').get().state,'committed');
 assert.equal(m.state.folderGenerated,1);assert.equal(m.state.folderCreated,1);assert.equal(m.files.size,1);
});
test('05C competing new album name and legacy insert are blocked while first reservation pending',async t=>{
 const m=newSetup(t),a=await prepareNew(m,'first-name','Same name'),b=await prepareNew(m,'second-name','Same name',true);
 m.state.loseFolder=true;assert.equal((await m.pub(a.batchId)).status,503);
 const folderCalls=m.state.folderCalls.length;
 assert.equal((await m.pub(b.batchId)).status,409);
 assert.equal(m.state.folderCalls.length,folderCalls);
 assert.throws(()=>m.raw.exec("INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,drive_account_id,deletion_state) VALUES('legacy-conflict','f','Same name','legacy-folder','a','active')"),/Album name is reserved/);
 assert.equal((await m.pub(a.batchId)).status,201);assert.equal((await m.pub(b.batchId)).status,409);
 assert.equal(m.raw.prepare("SELECT count(*) n FROM family_memory_albums WHERE family_id='f' AND name='Same name'").get().n,1);
 assert.equal(m.state.folderCreated,1);
});
test('05C corrupt folder metadata or missing ready folder fails closed without creating replacements',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'bad-folder','Bad folder');
 m.state.corruptFolder=true;assert.equal((await m.pub(b.batchId)).status,503);
 const n=m.raw.prepare('SELECT * FROM hub_device_new_albums').get();assert.equal(n.state,'allocated');
 m.state.corruptFolder=false;
 m.raw.exec("CREATE TRIGGER fail_ready_publish BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'forced'); END");
 assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.raw.prepare('SELECT state FROM hub_device_new_albums').get().state,'ready');
 m.state.albumFolders.delete(n.folder_id);m.raw.exec('DROP TRIGGER fail_ready_publish');
 assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.state.folderCreated,1);assert.equal(m.state.folderGenerated,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
});
test('05C recovery lock during generation blocks allocation; revocation after allocation prevents publication',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'locked','Locked album');
 m.state.afterFolderGenerate=()=>m.raw.exec("INSERT INTO family_recovery_jobs VALUES('job','f','g')");
 assert.equal((await m.pub(b.batchId)).status,409);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_new_albums').get().n,0);assert.equal(m.state.folderCreated,0);
 m.state.afterFolderGenerate=null;m.raw.exec('DELETE FROM family_recovery_jobs');
 m.state.afterFolderRead=()=>{m.state.canSave=false;};
 assert.equal((await m.pub(b.batchId)).status,403);
 assert.equal(m.raw.prepare('SELECT state FROM hub_device_new_albums').get().state,'allocated');
 assert.equal(m.raw.prepare('SELECT count(*) n FROM family_memory_albums').get().n,3);
 m.state.afterFolderRead=null;m.state.canSave=true;
 assert.equal((await m.pub(b.batchId)).status,201);assert.equal(m.state.folderCreated,1);
});
test('05C changed pinned connection and malformed generated IDs fail before folder creation',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'changed','Changed album');
 m.raw.exec("UPDATE family_drive_accounts SET root_folder_id='changed-root' WHERE id='a'");
 assert.equal((await m.pub(b.batchId)).status,503);assert.equal(m.state.folderGenerated,0);
 m.raw.exec("UPDATE family_drive_accounts SET root_folder_id='root' WHERE id='a'");
 m.state.invalidFolderIds=true;assert.equal((await m.pub(b.batchId)).status,503);
 assert.equal(m.state.folderCreated,0);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_new_albums').get().n,0);
});
test('05C committed historical name can be reused after album rename; original references and retry remain stable',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'rename-1','Reusable');
 assert.equal((await m.pub(b.batchId)).status,201);const n=m.raw.prepare('SELECT * FROM hub_device_new_albums').get();
 m.raw.prepare("UPDATE family_memory_albums SET name='Renamed' WHERE id=?").run(n.album_id);
 const second=await prepareNew(m,'rename-2','Reusable',true);
 assert.equal((await m.pub(second.batchId)).status,201);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_new_albums').get().n,2);
 assert.equal((await listSharedAlbumPhotos(m.db,owner,n.album_id)).photos[0].photoId,b.photos[0].photoId);
 assert.equal((await prepareNew(m,'rename-1','Reusable')).batchId,b.batchId);
});
test('05C draft prevents premature publication, mutation, deletion and new album spoofing',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'guard-new','Guard album');m.state.loseFolder=true;
 assert.equal((await m.pub(b.batchId)).status,503);
 const n=m.raw.prepare('SELECT * FROM hub_device_new_albums').get();
 assert.throws(()=>m.raw.exec("UPDATE hub_device_new_albums SET state='committed'"),/Invalid new album transition/);
 assert.throws(()=>m.raw.exec("UPDATE hub_device_new_albums SET folder_id='replacement'"),/Invalid new album transition/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_new_albums'),/lifecycle reconciliation/);
 assert.throws(()=>m.raw.prepare("INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,drive_account_id,deletion_state,created_by) VALUES(?,?,?,?,?,'active',?)").run(n.album_id,'f','Guard album',n.folder_id,'a','u'),/Album name is reserved/);
 assert.equal((await m.pub(b.batchId)).status,201);
 assert.equal(m.raw.prepare('SELECT state FROM hub_device_new_albums').get().state,'committed');
});

test('05C concurrent publish retries converge on one physical album, post and notification',async t=>{
 const m=newSetup(t),b=await prepareNew(m,'concurrent','Concurrent album');
 let tail=Promise.resolve();const oldBatch=m.db.batch;
 m.db.batch=stmts=>{const result=tail.then(()=>oldBatch(stmts));tail=result.catch(()=>{});return result;};
 let n=0,release;const gate=new Promise(r=>release=r);
 m.state.afterFolderGenerate=async()=>{if(++n===2)release();await gate;};
 const responses=await Promise.all([m.pub(b.batchId),m.pub(b.batchId)]);
 assert.ok(responses.some(r=>r.status===201));
 const retry=await m.pub(b.batchId);assert.equal(retry.status,200);
 assert.equal(m.state.folderCreated,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_new_albums').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_posts').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM event_outbox').get().n,1);
});
test('05C primary account provisioning uses null account and exact primary root without secondary substitution',async t=>{
 const m=newSetup(t),intent={mode:'new',album_id:null,album_name:'Primary album',album_folder_id:null,drive_account_id:null};
 const reservation=await reserveDevicePhotos(m.db,owner,{requestId:'primary-new',driveAccountId:null,photos:[photo()],memoryIntent:intent,sharedMedia:true},now);
 const b=reservation.batchId,p=reservation.photos[0];
 assert.equal(await allocate(m.db,reservation,p,'primary-file'),true);
 assert.equal(await verify(m.db,reservation,p,'primary-file'),true);
 m.raw.prepare('INSERT INTO hub_device_drive_targets VALUES(?,?,?,?,?)').run(b,'f',null,'primary-root','primary-living');
 assert.equal(await sealDeviceBatch(m.db,owner,b,now),true);
 let folder=null;
 const provision=createDeviceNewAlbumProvisioner({
  db:m.db,familyId:'f',canSave:async()=>true,checkWriteAllowed:async()=>true,
  resolveTarget:async(f,a)=>{assert.equal(f,'f');assert.equal(a,null);return {drive_account_id:null,root_folder_id:'primary-root',folder_id:'primary-living',token:'primary-token'};},
  request:async(f,path,options)=>{
   assert.equal(f,'f');assert.equal(options.headers.Authorization,'Bearer primary-token');
   if(path.includes('generateIds'))return Response.json({ids:['primary-album-folder']});
   if(options.method==='POST'){
    const meta=JSON.parse(options.body);assert.deepEqual(meta.parents,['primary-root']);assert.equal(meta.appProperties.driveAccountKey,'primary');
    folder={...meta,trashed:false};return Response.json({id:meta.id});
   }
   return folder?Response.json(folder):Response.json({}, {status:404});
  }
 });
 const ready=await provision(owner,{id:b,family_id:'f',user_id:'u',drive_account_id:null},intent);
 assert.equal(ready.state,'ready');assert.equal(ready.drive_account_id,null);assert.equal(ready.root_folder_id,'primary-root');
 assert.equal(ready.folder_id,'primary-album-folder');
});

const deletionSetup=t=>setup(t,true,true,true,true);
const delPost=(m,id,role='owner',site=origin)=>m.req('/remove-post?postId='+id,'DELETE',undefined,role,site);
const delAlbum=(m,id,role='owner')=>m.req('/remove-album?albumId='+id,'DELETE',undefined,role);
const delPhoto=(m,a,p,role='owner')=>m.req('/remove-album-photo?albumId='+a+'&photoId='+p,'DELETE',undefined,role);
const stateOf=(m,p)=>sharedMediaReferenceState(m.db,'f',p);
const publishedShared=async(m,key='delete-shared',role='owner')=>{
 const r=await prepareMemories(m,key,existingMemory,role);assert.equal(r.status,200,await r.clone().text());const b=await r.json();
 const res=await m.pub(b.batchId,'Shared','family',role);assert.equal(res.status,201,await res.clone().text());
 return {...b,postId:(await res.json()).postId,photoId:b.photos[0].photoId};
};
test('06A remove post only: album remains readable, social records removed, idempotent no physical delete',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 m.raw.prepare('INSERT INTO hub_post_comments VALUES(?,?,?)').run('comment','f',b.postId);
 m.raw.prepare('INSERT INTO hub_post_reactions VALUES(?,?,?)').run('f',b.postId,'u');
 m.raw.prepare('INSERT INTO notifications VALUES(?,?,?,?)').run('notification','f','family_post',b.postId);
 assert.deepEqual(await stateOf(m,b.photoId),{state:'retained',postReferences:1,albumReferences:1});
 const calls=m.calls.length;assert.equal((await delPost(m,b.postId)).status,200);
 assert.equal((await m.req('/media?postId='+b.postId+'&photoId='+b.photoId)).status,404);
 assert.equal(m.calls.length,calls);
 for(const table of ['hub_post_comments','hub_post_reactions','notifications'])assert.equal(m.raw.prepare('SELECT count(*) n FROM '+table).get().n,0);
 assert.deepEqual(await stateOf(m,b.photoId),{state:'retained',postReferences:0,albumReferences:1});
 assert.deepEqual(Buffer.from(await (await readSharedAlbumPhoto(m.db,owner,'existing',b.photoId,m.adapter)).arrayBuffer()),webp);
 assert.equal((await (await delPost(m,b.postId)).json()).reused,true);
 assert.equal(m.files.size,1);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_post_removals').get().n,1);
});
test('06A remove individual album photo only: unrelated ordered photo and both post photos remain',async t=>{
 const m=deletionSetup(t),r=await m.req('/prepare','POST',sharedForm(m,'two-remove'));
 assert.equal(r.status,200);const b=await r.json(),postId=(await (await m.pub(b.batchId)).json()).postId;
 const first=b.photos[0].photoId,second=b.photos[1].photoId;
 assert.equal((await delPhoto(m,'existing',first)).status,200);
 const list=(await listSharedAlbumPhotos(m.db,owner,'existing')).photos;
 assert.deepEqual(list.map(p=>[p.photoId,p.caption]),[[second,'second']]);
 await assert.rejects(readSharedAlbumPhoto(m.db,owner,'existing',first,m.adapter),e=>e.status===404);
 for(const p of [first,second])assert.equal((await m.req('/media?postId='+postId+'&photoId='+p)).status,200);
 assert.deepEqual(await stateOf(m,first),{state:'retained',postReferences:1,albumReferences:0});
 assert.deepEqual(await stateOf(m,second),{state:'retained',postReferences:1,albumReferences:1});
 assert.equal((await (await delPhoto(m,'existing',first)).json()).reused,true);assert.equal(m.files.size,2);
});
test('06A remove full device-only new album: post stays readable, no native delete jobs or physical file removal',async t=>{
 const m=deletionSetup(t),b=await prepareNew(m,'remove-new','Remove new album');
 const postId=(await (await m.pub(b.batchId)).json()).postId,a=m.raw.prepare('SELECT album_id FROM hub_device_new_albums').get().album_id,p=b.photos[0].photoId;
 const calls=m.calls.length,folderCalls=m.state.folderCalls.length;
 assert.equal((await delAlbum(m,a)).status,200);
 assert.equal(m.raw.prepare('SELECT deletion_state FROM family_memory_albums WHERE id=?').get(a).deletion_state,'deleting');
 assert.equal(m.raw.prepare('SELECT count(*) n FROM memory_delete_jobs').get().n,0);
 assert.equal(m.state.folderCalls.length,folderCalls);assert.equal(m.calls.length,calls);
 await assert.rejects(listSharedAlbumPhotos(m.db,owner,a),e=>e.status===404);
 assert.equal((await m.req('/media?postId='+postId+'&photoId='+p)).status,200);
 assert.deepEqual(await stateOf(m,p),{state:'retained',postReferences:1,albumReferences:0});
 assert.equal((await (await delAlbum(m,a)).json()).reused,true);
 assert.equal(m.files.size,1);assert.equal(m.state.albumFolders.size,1);
});
test('06A both reference removals in either order yield unreferenced metadata only, original claim and bytes retained',async t=>{
 for(const albumFirst of [true,false]){
  const m=deletionSetup(t),b=await publishedShared(m);
  if(albumFirst){assert.equal((await delAlbum(m,'existing')).status,200);assert.equal((await delPost(m,b.postId)).status,200);}
  else{assert.equal((await delPost(m,b.postId)).status,200);assert.equal((await delAlbum(m,'existing')).status,200);}
  assert.deepEqual(await stateOf(m,b.photoId),{state:'unreferenced',postReferences:0,albumReferences:0});
  assert.equal(m.files.size,1);assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_media_claims').get().n,1);
  assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_album_refs').get().n,1);
  assert.equal((await prepareMemories(m,'duplicate-after-removal',{saveToMemories:false})).status,409);
 }
});
test('06A guest, foreign family, other contributor, role revocation and cross-origin deletion rejected',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 for(const role of ['guest','other','foreign']){
  const expected=role==='foreign'?404:403;
  assert.equal((await delPost(m,b.postId,role)).status,expected);
  assert.equal((await delPhoto(m,'existing',b.photoId,role)).status,expected);
  assert.equal((await delAlbum(m,'existing',role)).status,expected);
 }
 assert.equal((await delPost(m,b.postId,'owner','https://wrong.test')).status,403);
 m.raw.exec("UPDATE family_members SET status='inactive' WHERE user_id='u'");
 assert.equal((await delPost(m,b.postId)).status,403);
 assert.equal((await delPhoto(m,'existing',b.photoId)).status,403);
 assert.equal((await delAlbum(m,'existing')).status,403);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_post_removals').get().n,0);
});
test('06A contributor can remove own post/photo but album creator cannot remove others’ active references',async t=>{
 const m=deletionSetup(t);
 m.raw.exec("UPDATE family_memory_albums SET created_by='v' WHERE id='existing'");
 const b=await publishedShared(m,'other-own','other');
 const form=memoryForm(m,'second-contributor',existingMemory,['owner']);
 form.set('photos',new Blob([webp2],{type:'image/webp'}),'owner.webp');
 const r=await m.req('/prepare','POST',form);assert.equal(r.status,200);const second=await r.json();
 assert.equal((await m.pub(second.batchId)).status,201);
 assert.equal((await delAlbum(m,'existing','other')).status,403);
 assert.equal((await delPost(m,b.postId,'other')).status,200);
 assert.equal((await delPhoto(m,'existing',b.photoId,'other')).status,200);
 assert.equal((await delPhoto(m,'existing',second.photos[0].photoId,'other')).status,403);
 assert.equal((await delAlbum(m,'existing','owner')).status,200);
 assert.equal(m.files.size,2);
});
test('06A mixed legacy media, references, pending upload or delete job blocks full album removal',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 for(const [insert,drop] of [
  ["INSERT INTO family_media VALUES('legacy','f','existing','old-file',NULL,NULL)","DELETE FROM family_media"],
  ["INSERT INTO family_media_references VALUES('legacy-ref','f','existing','old-file')","DELETE FROM family_media_references"],
  ["INSERT INTO memory_upload_sessions VALUES('pending','f','existing','pending')","DELETE FROM memory_upload_sessions"],
  ["INSERT INTO memory_delete_jobs VALUES('old-job','f','existing','old-file','media','pending')","DELETE FROM memory_delete_jobs"]
 ]){
  m.raw.exec(insert);assert.equal((await delAlbum(m,'existing')).status,409);m.raw.exec(drop);
 }
 assert.equal(m.raw.prepare("SELECT deletion_state FROM family_memory_albums WHERE id='existing'").get().deletion_state,'active');
 assert.equal((await delPhoto(m,'existing',b.photoId)).status,200);
 assert.equal((await delAlbum(m,'existing')).status,200);
});
test('06A recovery lock blocks all removal mutations before any tombstones',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 m.raw.exec("INSERT INTO family_recovery_jobs VALUES('job','g','f')");
 // Fixture runtime checkWriteAllowed is true, SQL guard still blocks recovery races.
 for(const res of [await delPost(m,b.postId),await delPhoto(m,'existing',b.photoId),await delAlbum(m,'existing')])assert.equal(res.status,503);
 for(const table of ['hub_device_post_removals','hub_device_album_ref_removals','hub_device_album_removals'])assert.equal(m.raw.prepare('SELECT count(*) n FROM '+table).get().n,0);
 assert.throws(()=>m.raw.prepare("UPDATE family_hub_posts SET deleted_at='2026-12-20' WHERE id=?").run(b.postId),/Family recovery lock/);
 m.driveState.allow=false;assert.equal((await delPost(m,b.postId)).status,409);
 assert.deepEqual(await stateOf(m,b.photoId),{state:'retained',postReferences:1,albumReferences:1});
});
test('06A post social cleanup failure rolls back tombstone and visible deletion atomically',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 m.raw.prepare('INSERT INTO hub_post_comments VALUES(?,?,?)').run('comment','f',b.postId);
 m.raw.exec("CREATE TRIGGER forced_social_failure BEFORE DELETE ON hub_post_comments BEGIN SELECT RAISE(ABORT,'forced'); END");
 assert.equal((await delPost(m,b.postId)).status,503);
 assert.equal(m.raw.prepare('SELECT count(*) n FROM hub_device_post_removals').get().n,0);
 assert.equal((await m.req('/media?postId='+b.postId+'&photoId='+b.photoId)).status,200);
 m.raw.exec('DROP TRIGGER forced_social_failure');assert.equal((await delPost(m,b.postId)).status,200);
});
test('06A in-flight album read is denied when photo reference is removed during Drive readback',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 const drive={readVerifiedPhoto:async(...args)=>{const bytes=await m.adapter.readVerifiedPhoto(...args);assert.equal((await delPhoto(m,'existing',b.photoId)).status,200);return bytes;}};
 await assert.rejects(readSharedAlbumPhoto(m.db,owner,'existing',b.photoId,drive),e=>e.status===404);
});
test('06A draft SQL guards prevent physical deletion, resurrection, legacy alias and tombstone bypass',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m),file=m.raw.prepare('SELECT drive_file_id FROM hub_device_photos').get().drive_file_id;
 assert.throws(()=>m.raw.prepare("INSERT INTO hub_device_album_ref_removals VALUES(?,?,?,?,?)").run('f','existing',b.photoId,'guest','2026-12-20'),/Invalid album photo removal/);
 assert.throws(()=>m.raw.prepare("INSERT INTO hub_device_album_removals VALUES(?,?,?,?)").run('f','existing','v','2026-12-20'),/Invalid device album removal/);
 assert.throws(()=>m.raw.prepare('DELETE FROM family_hub_posts WHERE id=?').run(b.postId),/lifecycle reconciliation/);
 assert.throws(()=>m.raw.prepare("INSERT INTO family_media VALUES('alias','f','existing',?,NULL,NULL)").run(file),/shared reference/);
 assert.throws(()=>m.raw.exec("INSERT INTO memory_delete_jobs VALUES('legacy-album-job','f','existing',NULL,'album','pending')"),/lifecycle reconciliation/);
 assert.equal((await delPost(m,b.postId)).status,200);assert.equal((await delAlbum(m,'existing')).status,200);
 assert.throws(()=>m.raw.prepare('UPDATE family_hub_posts SET deleted_at=NULL WHERE id=?').run(b.postId),/Immutable/);
 assert.throws(()=>m.raw.exec("UPDATE family_memory_albums SET deletion_state='active' WHERE id='existing'"),/shared media references/);
 assert.throws(()=>m.raw.exec("DELETE FROM family_memory_albums WHERE id='existing'"),/shared media references/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_photos'),/lifecycle reconciliation/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_media_claims'),/lifecycle reconciliation/);
 assert.throws(()=>m.raw.exec('DELETE FROM hub_device_album_removals'),/lifecycle reconciliation/);
 assert.throws(()=>m.raw.exec("INSERT INTO memory_upload_sessions VALUES('new-upload','f','existing','pending')"),/removed/);
 assert.equal(m.files.size,1);
});
test('06A unresolved unpublished photo never gets unreferenced status; legacy route stays disabled',async t=>{
 const m=deletionSetup(t),b=await (await prepareMemories(m,'no-publication',existingMemory)).json();
 assert.deepEqual(await stateOf(m,b.photos[0].photoId),{state:'unresolved'});
 const legacy=setup(t,true,true,true);
 assert.equal((await delPost(legacy,'unknown')).status,404);
 assert.equal((await delAlbum(legacy,'existing')).status,404);
});

test('06A OFF post removal yields unreferenced only after publication; family scopes never expose claims',async t=>{
 const m=deletionSetup(t),b=await (await prepareMemories(m,'off-deletion',{saveToMemories:false})).json(),p=b.photos[0].photoId;
 assert.deepEqual(await stateOf(m,p),{state:'unresolved'});
 const postId=(await (await m.pub(b.batchId)).json()).postId;
 assert.deepEqual(await stateOf(m,p),{state:'retained',postReferences:1,albumReferences:0});
 assert.deepEqual(await sharedMediaReferenceState(m.db,'g',p),{state:'unresolved'});
 assert.equal((await delPost(m,postId)).status,200);
 assert.deepEqual(await stateOf(m,p),{state:'unreferenced',postReferences:0,albumReferences:0});
 assert.equal(m.files.size,1);
});

const recoveryClock=()=>new Date(+now+60000);
const recoveryJob={id:'job',source_family_id:'f',target_family_id:'g',lease_token:'lease'};
function lockSharedRecovery(m){
 m.raw.exec(`ALTER TABLE family_recovery_jobs ADD COLUMN state TEXT;
 ALTER TABLE family_recovery_jobs ADD COLUMN lease_token TEXT;
 ALTER TABLE family_recovery_jobs ADD COLUMN lease_until TEXT;
 ALTER TABLE family_recovery_jobs ADD COLUMN switched_at TEXT;`);
 m.raw.prepare('INSERT INTO family_recovery_jobs VALUES(?,?,?,?,?,?,?)')
 .run(recoveryJob.id,'f','g','verified',recoveryJob.lease_token,late.toISOString(),null);
 return recoveryJob;
}
const recoveryPage=(m,job,opts={})=>deviceSharedRecoveryPage(m.db,job,{clock:recoveryClock,...opts});
const verifyShared=(m,job,page,opts={},adapter=m.adapter)=>verifyDeviceSharedRecoveryPage(m.db,job,page,adapter,{clock:recoveryClock,...opts});
test('06B leased manifest preserves physical identity, caption, album intent, publication, claim and visible references',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 const job=lockSharedRecovery(m);
 const page=await recoveryPage(m,job);
 assert.equal(page.kind,'hub-device-shared-media');assert.equal(page.sourceFamilyId,'f');assert.equal(page.nextCursor,null);
 assert.equal(page.items.length,1);
 const p=page.items[0];assert.equal(p.id,b.photoId);assert.equal(p.claim.photoId,p.id);assert.equal(p.claim.sha256,p.sha256);
 assert.equal(p.caption,'one');assert.equal(p.position,0);assert.equal(p.publication.post_id,b.postId);
 assert.equal(p.intent.mode,'existing');assert.equal(p.album.albumId,'existing');assert.equal(p.album.folderId,'album-folder');
 assert.equal(p.postRemoval,null);assert.equal(p.album.referenceRemoval,null);
 assert.deepEqual(p.references,{state:'retained',postReferences:1,albumReferences:1});
 const r=await verifyShared(m,job,page);assert.deepEqual(r.review,[{photoId:p.id,state:'retained',physicalCleanupAllowed:false}]);
 assert.equal(r.verified,true);assert.equal(r.physicalCleanupAllowed,false);assert.equal(m.files.size,1);
});
test('06B bounded keyset pages preserve order and contain each physical claim once',async t=>{
 const m=deletionSetup(t),r=await m.req('/prepare','POST',sharedForm(m,'page-two'));
 assert.equal(r.status,200);const b=await r.json();assert.equal((await m.pub(b.batchId)).status,201);
 const job=lockSharedRecovery(m),first=await recoveryPage(m,job,{limit:1});
 assert.equal(first.items.length,1);assert.equal(first.nextCursor,first.items[0].id);
 const second=await recoveryPage(m,job,{limit:1,cursor:first.nextCursor});
 assert.equal(second.items.length,1);assert.equal(second.nextCursor,null);
 assert.deepEqual([first.items[0].id,second.items[0].id],b.photos.map(p=>p.photoId).sort());
 assert.equal((await verifyShared(m,job,first)).nextCursor,first.nextCursor);
 assert.equal((await verifyShared(m,job,second)).itemCount,1);
 await assert.rejects(recoveryPage(m,job,{limit:11}),/Invalid recovery cursor/);
});
test('06B preserves independent tombstones and review never authorizes deletion',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 assert.equal((await delPost(m,b.postId)).status,200);assert.equal((await delPhoto(m,'existing',b.photoId)).status,200);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job);
 const p=page.items[0];
 assert.deepEqual(p.references,{state:'unreferenced',postReferences:0,albumReferences:0});
 assert.equal(p.postRemoval.removedBy,'u');assert.equal(p.album.referenceRemoval.removedBy,'u');
 assert.equal(p.album.albumRemoval,null);
 assert.equal((await verifyShared(m,job,page)).review[0].state,'retention_policy_required');
 const earlier=new Date(+now-1).toISOString();
 assert.equal((await verifyShared(m,job,page,{retentionCutoff:earlier})).review[0].state,'retention_hold');
 const review=await verifyShared(m,job,page,{retentionCutoff:now.toISOString()});
 assert.deepEqual(review.review,[{photoId:b.photoId,lastReferenceRemovedAt:now.toISOString(),state:'review_candidate',physicalCleanupAllowed:false}]);
 assert.equal(review.physicalCleanupAllowed,false);assert.equal(m.files.size,1);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM hub_device_media_claims').get().n,1);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM memory_delete_jobs').get().n,0);
});
test('06B full removed new album retains original mapping, both tombstones and physical bytes',async t=>{
 const m=deletionSetup(t),b=await prepareNew(m,'manifest-new','Manifest new album');
 const postId=(await (await m.pub(b.batchId)).json()).postId;
 const albumId=m.raw.prepare('SELECT album_id FROM hub_device_new_albums').get().album_id;
 assert.equal((await delAlbum(m,albumId)).status,200);assert.equal((await delPost(m,postId)).status,200);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job),p=page.items[0];
 assert.equal(p.intent.mode,'new');assert.equal(p.album.newAlbum.albumId,albumId);
 assert.equal(p.album.newAlbum.state,'committed');assert.equal(p.album.deletionState,'deleting');
 assert.equal(p.album.albumRemoval.removedBy,'u');assert.equal(p.references.state,'unreferenced');
 assert.equal((await verifyShared(m,job,page,{retentionCutoff:now.toISOString()})).review[0].state,'review_candidate');
 assert.equal(m.files.size,1);assert.equal(m.state.albumFolders.size,1);
});
test('06B OFF post tombstone is preserved; no album or premature cleanup',async t=>{
 const m=deletionSetup(t),r=await prepareMemories(m,'off-manifest',{saveToMemories:false});
 assert.equal(r.status,200);const b=await r.json(),postId=(await (await m.pub(b.batchId)).json()).postId;
 assert.equal((await delPost(m,postId)).status,200);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job);
 assert.equal(page.items[0].intent.mode,'off');assert.equal(page.items[0].album,null);
 assert.equal(page.items[0].references.state,'unreferenced');
 assert.equal((await verifyShared(m,job,page)).review[0].state,'retention_policy_required');
});
test('06B legacy soft deletion remains recoverable but missing actor tombstone blocks cleanup review',async t=>{
 const m=deletionSetup(t),r=await prepareMemories(m,'legacy-soft',{saveToMemories:false});
 assert.equal(r.status,200);const b=await r.json(),postId=(await (await m.pub(b.batchId)).json()).postId;
 m.raw.prepare('UPDATE family_hub_posts SET deleted_at=?,updated_at=? WHERE id=?').run(now.toISOString(),now.toISOString(),postId);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job);
 assert.equal(page.items[0].postRemoval,null);assert.equal(page.items[0].publication.deleted_at,now.toISOString());
 assert.equal((await verifyShared(m,job,page,{retentionCutoff:now.toISOString()})).review[0].state,'missing_post_tombstone');
});
test('06B wrong family, token, expired lease or switched job fail closed',async t=>{
 const m=deletionSetup(t);await publishedShared(m);
 const job=lockSharedRecovery(m);
 for(const invalid of [{...job,source_family_id:'g',target_family_id:'f'},{...job,lease_token:'wrong'},{...job,target_family_id:'f'}])
  await assert.rejects(recoveryPage(m,invalid),/Recovery lease unavailable|Invalid recovery job/);
 await assert.rejects(recoveryPage(m,job,{clock:()=>late}),/Recovery lease unavailable/);
 m.raw.prepare('UPDATE family_recovery_jobs SET switched_at=? WHERE id=?').run(now.toISOString(),job.id);
 await assert.rejects(recoveryPage(m,job),/Recovery lease unavailable/);
});
test('06B tampered manifest, cursor or future retention cutoff rejected before Drive I/O',async t=>{
 const m=deletionSetup(t);await publishedShared(m);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job);
 for(const tampered of [{...page,items:[{...page.items[0],caption:'edited'}]},{...page,nextCursor:'injected'},{...page,sourceFamilyId:'g'}]){
  const before=m.calls.length;
  await assert.rejects(verifyShared(m,job,tampered),/manifest changed|Invalid shared recovery page/);
  assert.equal(m.calls.length,before);
 }
 await assert.rejects(verifyShared(m,job,page,{retentionCutoff:late.toISOString()}),/Invalid cleanup review cutoff/);
});
test('06B expired/revoked lease mid-readback or metadata mutation prevents verified result',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job);
 const broken={verifyRecoveryPhoto:async(...args)=>{await m.adapter.verifyRecoveryPhoto(...args);m.raw.exec("UPDATE family_recovery_jobs SET lease_token='revoked'");return true;}};
 await assert.rejects(verifyShared(m,job,page,{},broken),/Recovery lease unavailable/);
 m.raw.exec("UPDATE family_recovery_jobs SET lease_token='lease'");
 const changed={verifyRecoveryPhoto:async(...args)=>{await m.adapter.verifyRecoveryPhoto(...args);m.raw.prepare("UPDATE family_hub_posts SET body='changed' WHERE id=?").run(b.postId);return true;}};
 await assert.rejects(verifyShared(m,job,page,{},changed),/manifest changed during verification/);
});
test('06B corrupt original or mismatched Drive folder cannot pass verification',async t=>{
 const m=deletionSetup(t);await publishedShared(m);
 const job=lockSharedRecovery(m),page=await recoveryPage(m,job);
 m.driveState.corrupt=true;await assert.rejects(verifyShared(m,job,page));
 m.driveState.corrupt=false;m.driveState.wrongFolder=true;await assert.rejects(verifyShared(m,job,page));
 assert.equal(m.files.size,1);
});
test('06B unpublished sealed batches and orphan/missing claims block snapshot',async t=>{
 const m=deletionSetup(t);
 const r=await prepareMemories(m,'unpublished-recovery',existingMemory);assert.equal(r.status,200);
 const job=lockSharedRecovery(m);
 await assert.rejects(recoveryPage(m,job),/Unpublished/);
 // Simulate damaged historical schema: read-only adapter must fail closed.
 m.raw.exec('DROP TRIGGER hub_device_media_claim_no_delete; DELETE FROM hub_device_media_claims;');
 await assert.rejects(recoveryPage(m,job),/Missing or mismatched physical claim/);
});
test('06B legacy alias, pending destructive job or mismatched reference blocks recovery manifest',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 const file=m.raw.prepare('SELECT drive_file_id FROM hub_device_photos WHERE id=?').get(b.photoId).drive_file_id;
 const job=lockSharedRecovery(m);
 // Existing historical alias may predate 06A trigger; inject only into fixture.
 m.raw.exec('DROP TRIGGER hub_device_shared_no_legacy_alias_insert');
 m.raw.prepare("INSERT INTO family_media VALUES('alias','g','foreign-album',?,NULL,NULL)").run(file);
 await assert.rejects(recoveryPage(m,job),/Legacy alias or delete job/);
 m.raw.exec("DELETE FROM family_media WHERE id='alias'; DROP TRIGGER hub_device_shared_album_no_legacy_job;");
 m.raw.exec("INSERT INTO memory_delete_jobs VALUES('job-alias','f','existing',NULL,'album','pending')");
 await assert.rejects(recoveryPage(m,job),/Legacy alias or delete job/);
});
test('06B damaged foreign-family album reference cannot be silently ignored or exposed',async t=>{
 const m=deletionSetup(t),b=await publishedShared(m);
 const job=lockSharedRecovery(m);
 // Deliberately simulate invalid historical rows only in in-memory SQLite.
 m.raw.exec('PRAGMA foreign_keys=OFF; DROP TRIGGER hub_device_album_ref_guard;');
 m.raw.prepare('INSERT INTO hub_device_album_refs VALUES(?,?,?,?)').run('g','foreign-album',b.photoId,b.batchId);
 await assert.rejects(recoveryPage(m,job),/Foreign shared reference requires reconciliation/);
 assert.equal(m.files.size,1);
});
