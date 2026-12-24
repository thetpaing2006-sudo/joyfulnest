import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {webcrypto} from 'node:crypto';
import {buildPhotoTransportV2} from '../assets/js/v8/photo-transport-v2.mjs';
import {cleanMetadataFreeDisplayJpeg} from '../assets/js/v8/photo-exif.mjs';
import {createPrivateJpegSupplement} from '../assets/js/v8/photo-original-supplement.mjs';
import {createLocalPhotoStorageExecutor} from '../worker/pilots/hub-device-photos/photo-storage-v2.mjs';
import {openLocalPhotoSessionJournal} from '../worker/pilots/hub-device-photos/photo-session-journal.local.mjs';
import {createLocalPhotoContextV2} from '../worker/pilots/hub-device-photos/photo-context-v2.local.mjs';
import {createLocalPhotoPublicationFixture} from '../worker/pilots/hub-device-photos/photo-publication-v2.local.mjs';
import {createPhotoV2ProviderSession,createPhotoV2DriveProvider,createPhotoV2R2Provider,createPhotoV2TargetResolver,createPhotoV2CapacityGuard,createPhotoV2CacheReader} from '../worker/pilots/hub-device-photos/photo-provider-v2.mjs';
import {photoKey,expireCache} from '../worker/src/photo-r2-pilot.js';
const prior=readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8');
const JPEG=Buffer.from(prior.match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const WEBP=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const actor={family_id:'family1',user_id:'user1',role:'parent',session_id:'s-parent'};
async function input({destination='memory',fallback=false,supplement=true,requestId='req1',audience}={}){
 const raw=supplement?await createPrivateJpegSupplement(Buffer.concat([JPEG,JPEG]),JPEG,{cryptoProvider:webcrypto}):null;
 const wp=Buffer.from(WEBP);wp.writeUInt16LE(32,26);wp.writeUInt16LE(24,28);
 const view=new Blob([fallback?cleanMetadataFreeDisplayJpeg(JPEG,{width:32,height:24}).bytes:wp],{type:fallback?'image/jpeg':'image/webp'});
 return buildPhotoTransportV2({destination,requestId,audience,albumId:destination==='memory'?'album1':null,items:[{result:{productionReady:false,status:'review',privateAssets:{archive:new Blob([JPEG],{type:'image/jpeg'}),supplement:raw?new Blob([raw],{type:'application/octet-stream'}):null,sourceHash:'private'},cacheCandidates:{viewer:view,thumbnail:view}},caption:'photo'}]});
}
function d1(db){
 return {prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...args).changes)}})};}};},batch:async stmts=>Promise.all(stmts.map(x=>x.run()))};
}
const folder=(id,parent,appProperties={})=>({id,parents:parent?[parent]:[],trashed:false,mimeType:'application/vnd.google-apps.folder',owners:[{permissionId:'owner1'}],shared:false,appProperties});
import {migratedFixture} from './photo-v2-0022-double.mjs';
import {createPhotoV2Gallery} from '../worker/src/photo-v2-gallery.mjs';
function harness(t,{secondary=false,galleryIntegration=false,edgeIntegration=false,renewIntegration=false,canonical=false,share=false}={}){
 let reader,renewer,retainedReader;
 const migrated=canonical?migratedFixture(t):null;
 const pub=canonical?{db:migrated.db, ...migrated.publication({authorizeGuestAudience:async()=>share}),close(){},gallery:createPhotoV2Gallery({enabled:true,db:migrated.wrap,familyId:'family1',readCache:proof=>reader(proof),readRetainedCache:renewIntegration?proof=>retainedReader(proof):null})}:createLocalPhotoPublicationFixture({enabled:true,providerReferences:true,galleryIntegration,readCache:proof=>reader(proof),renewCache:renewIntegration?(proof,guard)=>renewer(proof,guard):null}),db=pub.db;
 db.exec(`INSERT INTO families(id,name,created_at) VALUES('family1','Family','now'),('other','Other','now');
 INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('user1','fixture@example.test','Parent','fixture','fixture','now');
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('member1','family1','user1','parent','now');
 INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('s-parent','user1','family1','fixture','2099-01-01','now');
 INSERT INTO family_drive_connections(family_id,root_folder_id,refresh_token_encrypted,connected_at,updated_at) VALUES('family1','root1','fixture','now','now');
 INSERT INTO family_drive_accounts(id,family_id,root_folder_id,google_account_email,refresh_token_encrypted,connected_at,updated_at) VALUES('secondary','family1','root1','secondary@example.test','fixture','now','now');
 INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES('album1','family1','Album','album-folder','now','now',${secondary?"'secondary'":"NULL"});`);
 const dir=mkdtempSync(join(tmpdir(),'jn-v2-providers-')),path=join(dir,'journal.sqlite');
 let journal=openLocalPhotoSessionJournal({enabled:true,path,providerAllocations:true});
 t.after(()=>{journal.close();pub.close();rmSync(dir,{recursive:true,force:true});});
 const files=new Map(),objects=new Map(),driveCalls=[],r2Calls=[],creates=[],state={failDrive:false,failR2:false,denyCapacity:false,acl:[{id:'owner1',type:'user',role:'owner'}]};
 const folders=new Map([['root1',folder('root1')],['album-folder',folder('album-folder','root1')],['living-folder',folder('living-folder','root1',{joyfulnestPurpose:'hub-device-folder',familyId:'family1'})],['private-folder',folder('private-folder','root1',{joyfulnestPurpose:'photo-v2-private',familyId:'family1',driveAccountKey:secondary?'account:secondary':'primary'})]]);
 const fetcher=async(url,opts)=>{
  const u=new URL(url),method=opts.method??'GET',headers=new Headers(opts.headers);driveCalls.push({path:u.pathname,query:u.search,method});
  assert.equal(u.origin,'https://www.googleapis.com');assert.equal(headers.get('Authorization'),'Bearer fixture-token');assert.equal(opts.redirect,'error');
  if(u.pathname.endsWith('/about'))return Response.json({storageQuota:{limit:'10000000000',usage:'1000000000'}});
  if(u.pathname.endsWith('/generateIds'))return Response.json({ids:['file'+(driveCalls.filter(c=>c.path.endsWith('/generateIds')).length)]});
  if(u.pathname.endsWith('/permissions'))return Response.json({permissions:state.acl,...(state.nextPage?{nextPageToken:'more'}:{})});
  if(method==='POST'){
   assert.equal(u.pathname,'/upload/drive/v3/files');
   const raw=Buffer.from(await opts.body.arrayBuffer()),boundary=headers.get('Content-Type').split('boundary=')[1];
   const start=raw.indexOf('\r\n\r\n')+4,stop=raw.indexOf('\r\n--'+boundary,start),meta=JSON.parse(raw.subarray(start,stop));
   const payloadStart=raw.indexOf('\r\n\r\n',stop)+4,payloadEnd=raw.lastIndexOf('\r\n--'+boundary);
   if(files.has(meta.id))return new Response('',{status:409});
   const data=raw.subarray(payloadStart,payloadEnd);files.set(meta.id,{meta:{...meta,trashed:false,size:String(data.length),shared:false,owners:[{permissionId:'owner1'}]},data});creates.push(meta);
   if(state.failDrive){state.failDrive=false;throw Error('lost upload response');}
   if(state.conflictDrive){state.conflictDrive=false;return new Response('',{status:409});}
   return Response.json({id:meta.id});
  }
  const id=u.pathname.split('/').at(-1),file=files.get(id);
  if(u.searchParams.get('alt')==='media')return file?new Response(file.data,{headers:{'content-type':file.meta.mimeType,'content-length':String(file.data.length)}}):new Response('',{status:404});
  if(state.denyRead===id)return new Response('',{status:403});
  return folders.has(id)?Response.json(folders.get(id)):file?Response.json(file.meta):new Response('',{status:404});
 };
 const PHOTOS={async get(key){r2Calls.push(['get',key]);const o=objects.get(key);return o?{size:o.data.length,body:new Blob([o.data]).stream(),httpMetadata:o.options.httpMetadata,customMetadata:o.options.customMetadata}:null;},async put(key,bytes,options){r2Calls.push(['put',key]);assert.equal(options.onlyIf.get('If-None-Match'),'*');if(objects.has(key))return null;objects.set(key,{data:new Uint8Array(bytes),options});if(state.conflictR2){state.conflictR2=false;return null;}if(state.failR2){state.failR2=false;throw Error('lost R2 response');}return {key};}};
 const env={DB:migrated?.wrap??d1(db),PHOTOS};
 const cacheReader=createPhotoV2CacheReader({enabled:true,env,familyId:'family1'});
 const edgeEntries=new Map(),edgeCalls=[];
 const edge=edgeIntegration?createPhotoV2EdgeReader({enabled:true,origin:'https://photo-v2.fixture.test',readR2:cacheReader,cache:{
  async match(key){edgeCalls.push('match');return edgeEntries.get(key.url)?.clone();},
  async put(key,response){edgeCalls.push('put');edgeEntries.set(key.url,response.clone());},
  async delete(key){edgeCalls.push('delete');return edgeEntries.delete(key.url);}
 }}):null;
 if(renewIntegration)renewer=createPhotoV2CacheRenewal({enabled:true,env,familyId:'family1'});
 reader=async proof=>{const result=await (edge??cacheReader)(proof);if(state.afterRead)await state.afterRead();return result;};
 retainedReader=async proof=>{const result=await cacheReader(proof);if(state.afterRead)await state.afterRead();return result;};
 function executor({publish=true,approveArchive=async()=>true,realCapacity=false,realOAuth=false,body,share=false}={}){
  const selectFolders=async(s,q)=>({familyId:s.family_id,driveAccountId:secondary?'secondary':null,archiveFolderId:q.destination==='memory'?'album-folder':'living-folder',privateFolderId:'private-folder'});
  const realTarget=realOAuth?createPhotoV2TargetResolver({enabled:true,env,familyId:'family1',selectFolders,decrypt:async()=> 'fixture-refresh',oauthFetcher:async(url,opts)=>{assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(opts.body.get('refresh_token'),'fixture-refresh');return Response.json({access_token:'fixture-token',expires_in:3600});}}):null;
  const session=createPhotoV2ProviderSession({enabled:true,env,familyId:'family1',journal,driveRuntime:{fetcher},checkCapacity:realCapacity?undefined:async()=>!state.denyCapacity,resolveTarget:realTarget??(async(s,q)=>({...await selectFolders(s,q),rootFolderId:'root1',token:'fixture-token'}))});
  return createLocalPhotoStorageExecutor({enabled:true,resolveContext:createLocalPhotoContextV2({enabled:true,db:env.DB,resolveFolders:session.resolveFolders,requireSession:true,recoveryHistory:canonical,authorizeGuestAudience:async()=>share}),drive:session.drive,cache:session.cache,journal,approveArchive,allowJpegFallback:true,...(publish?{publishVerified:s=>pub.publishVerified(s,{body:body??(s.manifest.destination==='living'?'Moment':'')})}:{})});
 }
 const rows=()=>db.prepare('SELECT * FROM photo_r2_pilot_objects ORDER BY kind').all();
 return {db,pub,migrated,files,objects,folders,driveCalls,r2Calls,creates,state,rows,executor,env,fetcher,edgeEntries,edgeCalls,get journal(){return journal;},restart(){journal.close();journal=openLocalPhotoSessionJournal({enabled:true,path,providerAllocations:true});}};
}
test('providers default OFF, no automatic binding or network',()=>{assert.throws(()=>createPhotoV2DriveProvider(),/provider-disabled/);assert.throws(()=>createPhotoV2R2Provider(),/provider-disabled/);assert.throws(()=>createPhotoV2ProviderSession(),/provider-disabled/);});
test('actual API-shaped Drive/R2 adapters and source D1 ledger seal and publish actual provider refs locally',async t=>{
 const h=harness(t),req=await input(),r=await h.executor().execute(actor,req);
 assert.equal(r.state,'sealed');assert.equal(r.publication.published,true);assert.equal(r.productionReady,false);
 assert.equal(h.creates.length,2);assert.deepEqual(h.creates.map(m=>[m.mimeType,m.parents[0]]),[['image/jpeg','album-folder'],['application/octet-stream','private-folder']]);
 assert.deepEqual(h.files.get(h.creates[0].id).data,JPEG);
 const row=h.db.prepare('SELECT * FROM local_v2_photos').get();assert.equal(row.archive_ref,h.creates[0].id);assert.equal(row.private_ref,h.creates[1].id);assert.equal(row.id,r.publication.photoIds[0]);
 assert.equal(h.objects.size,2);assert.equal(h.rows().length,2);
 for(const x of h.rows()){assert.equal(x.state,'ready');assert.equal(x.object_key,photoKey('family1',row.id,x.kind,row.archive_ref));assert.equal(x.bytes,h.objects.get(x.object_key).data.length);}
 assert.equal(h.driveCalls.filter(x=>x.path.endsWith('/permissions')).length,2);
 assert.deepEqual(Object.keys(h.pub.listAlbum(actor,'album1')[0]),['photoId','position','caption']);
 h.restart();const retry=await h.executor().execute(actor,req);assert.equal(retry.publication.reused,true);assert.equal(h.creates.length,2);assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
});
test('Living Room secondary account pin and JPEG fallback preserve private separation',async t=>{
 const h=harness(t,{secondary:true});const r=await h.executor().execute(actor,await input({destination:'living',fallback:true,supplement:false}));
 assert.ok(r.publication.postId);assert.equal(h.creates.length,1);assert.equal(h.creates[0].parents[0],'living-folder');assert.ok([...h.objects.values()].every(x=>x.options.httpMetadata.contentType==='image/jpeg'));
 assert.equal(h.db.prepare('SELECT drive_account_id FROM local_v2_batches').get().drive_account_id,'secondary');
});
test('lost Drive create response, durable restart reuses generated file ID',async t=>{
 const h=harness(t),req=await input();h.state.failDrive=true;
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);assert.equal(h.creates.length,1);assert.equal(h.objects.size,0);
 h.restart();assert.equal((await h.executor().execute(actor,req)).state,'sealed');assert.equal(h.creates.length,2);assert.equal(h.driveCalls.filter(x=>x.path.endsWith('/generateIds')).length,2);
});
test('lost R2 conditional write response leaves reservation pending and readback recovers',async t=>{
 const h=harness(t),req=await input();h.state.failR2=true;
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.objects.size,1);assert.equal(h.rows()[0].state,'pending');assert.equal(h.creates.length,2);
 h.restart();assert.equal((await h.executor().execute(actor,req)).state,'sealed');assert.equal(h.creates.length,2);assert.equal(h.objects.size,2);assert.ok(h.rows().every(x=>x.state==='ready'));
});
test('private folder external sharing, pagination or mismatched parent fail before any writes',async t=>{
 const h=harness(t),req=await input();
 h.state.acl.push({id:'external',type:'anyone',role:'reader'});await assert.rejects(h.executor().execute(actor,req),/provider-private-acl-denied/);
 h.state.acl.pop();h.state.nextPage=true;await assert.rejects(h.executor().execute(actor,req),/provider-private-acl-denied/);
 h.state.nextPage=false;h.folders.get('private-folder').parents=['foreign'];await assert.rejects(h.executor().execute(actor,req),/provider-folder-mismatch/);
 assert.equal(h.creates.length,0);assert.equal(h.objects.size,0);
});
test('Drive capacity denies before file allocation and changes never trigger account fallback',async t=>{
 const h=harness(t);h.state.denyCapacity=true;
 await assert.rejects(h.executor().execute(actor,await input()),/storage-adapter-failed/);assert.equal(h.driveCalls.filter(x=>x.path.endsWith('/generateIds')).length,0);
 h.state.denyCapacity=false;h.db.exec("UPDATE family_memory_albums SET drive_account_id='secondary' WHERE id='album1'");
 await assert.rejects(h.executor().execute(actor,await input()),/provider-album-mismatch/);assert.equal(h.creates.length,0);
});
test('Drive wrong MIME, private file sharing and same-size corrupted data cannot be sealed/recreated',async t=>{
 const h=harness(t),req=await input();await h.executor().execute(actor,req);
 const archive=h.files.get(h.creates[0].id),priv=h.files.get(h.creates[1].id);
 archive.meta.mimeType='image/png';await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);archive.meta.mimeType='image/jpeg';
 priv.meta.shared=true;await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);priv.meta.shared=false;
 archive.data=Buffer.from(archive.data);archive.data[3]^=1;await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.creates.length,2);
});
test('R2 corruption and expired ready entry fail closed without overwrite',async t=>{
 const h=harness(t),req=await input();await h.executor().execute(actor,req);
 const v=h.rows().find(x=>x.kind==='viewer'),obj=h.objects.get(v.object_key);obj.data[0]^=1;
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);
 h.db.prepare('UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE object_key=?').run(v.object_key);
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
});
test('archived family cache denies new reservation, keeps verified Drive for retry',async t=>{
 const h=harness(t),req=await input();h.db.exec("INSERT INTO photo_r2_pilot_archives VALUES('family1','now')");
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);assert.equal(h.creates.length,2);assert.equal(h.objects.size,0);assert.equal(h.rows().length,0);assert.equal(h.db.prepare('SELECT count(*) n FROM local_v2_photos').get().n,0);
 h.db.exec("DELETE FROM photo_r2_pilot_archives WHERE family_id='family1'");assert.equal((await h.executor().execute(actor,req)).state,'sealed');assert.equal(h.creates.length,2);
});
test('session revocation during moderation prevents provider writes',async t=>{
 const h=harness(t),req=await input();await assert.rejects(h.executor({approveArchive:async()=>{h.db.exec("DELETE FROM sessions WHERE id='s-parent'");return true;}}).execute(actor,req),/verified-primary-write-required/);
 assert.equal(h.creates.length,0);assert.equal(h.objects.size,0);
});
test('provider journal stale claim cannot pin allocation; binding collision denied',t=>{
 const j=openLocalPhotoSessionJournal({enabled:true,path:':memory:',providerAllocations:true});t.after(()=>j.close());
 const a=j.claim(actor,'r',{manifestHash:'a'.repeat(64),routeHash:'b'.repeat(64),expected:3}),k='c'.repeat(64),b='d'.repeat(64);
 assert.equal(j.pinDriveAllocation(a,k,b,'file1'),'file1');assert.equal(j.pinDriveAllocation(a,k,b,'file2'),'file1');
 assert.throws(()=>j.findDriveAllocation(a,k,'e'.repeat(64)),/provider-allocation-changed/);j.release(a);
 const next=j.claim(actor,'r',{manifestHash:'a'.repeat(64),routeHash:'b'.repeat(64),expected:3});assert.throws(()=>j.pinDriveAllocation(a,k,b,'file3'),/session-lease-lost/);assert.equal(j.findDriveAllocation(next,k,b),'file1');
});

test('exact account OAuth resolver and actual Drive reserve guard use one capacity snapshot for both assets',async t=>{
 const h=harness(t,{secondary:true});
 const r=await h.executor({realCapacity:true,realOAuth:true}).execute(actor,await input());
 assert.equal(r.state,'sealed');assert.equal(h.driveCalls.filter(x=>x.path.endsWith('/about')).length,1);assert.equal(h.creates.length,2);
});
test('provider denies unconfirmed read (403), never interprets it as missing or reuploads',async t=>{
 const h=harness(t),req=await input();await h.executor().execute(actor,req);h.state.denyRead=h.creates[0].id;
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);assert.equal(h.creates.length,2);
});
test('sealed Drive asset missing does not recreate it or consult a replacement account',async t=>{
 const h=harness(t),req=await input();await h.executor().execute(actor,req);h.files.delete(h.creates[0].id);
 await assert.rejects(h.executor().execute(actor,req),/sealed-asset-missing/);assert.equal(h.creates.length,2);
});
test('cache budget denies writes without releasing the pending capacity reservation',async t=>{
 const h=harness(t),req=await input();
 const bucket=Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1);
 h.db.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES('r2:write',?,?,100000)").run(bucket,32*86400000);
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.creates.length,2);assert.equal(h.objects.size,0);assert.equal(h.rows()[0].state,'pending');
});

test('Drive 409 and R2 null conditional responses require independent successful readback',async t=>{
 const h=harness(t);h.state.conflictDrive=true;h.state.conflictR2=true;
 const result=await h.executor().execute(actor,await input());
 assert.equal(result.state,'sealed');assert.equal(h.creates.length,2);assert.equal(h.objects.size,2);assert.ok(h.rows().every(x=>x.state==='ready'));
});
test('Drive private ACL changes after initial proof prevent supplement create',async t=>{
 const h=harness(t),req=await input();
 const original=h.state.acl;
 // First permission proof is owner-only; simulate policy change as soon as
 // first archive is accepted, before supplement write recheck.
 Object.defineProperty(h.state,'acl',{get(){return h.creates.length?[...original,{id:'outside',type:'anyone',role:'reader'}]:original;}});
 await assert.rejects(h.executor().execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.creates.length,1);assert.equal(h.creates[0].mimeType,'image/jpeg');assert.equal(h.objects.size,0);
});

// 08C uses the same 08B API-shaped providers plus the opt-in local schema.
import worker from '../worker/src/index.js';
import {registerLocalPhotoV2Fixture,PHOTO_V2_FIXTURE_ORIGIN as origin,PHOTO_V2_FIXTURE_BASE as base} from '../worker/src/photo-v2-fixture-bridge.mjs';
import {encodePhotoPublicationWireV2,encodePhotoTransportWireV2} from '../assets/js/v8/photo-transport-wire-v2.mjs';
const guest={family_id:'family1',user_id:'guest1',role:'guest',session_id:'s-guest'},foreign={family_id:'other',user_id:'guest1',role:'owner',session_id:'s-other'};
function galleryHarness(t){
 const h=harness(t,{galleryIntegration:true});
 h.db.exec(`INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('guest1','guest@example.test','Guest','fixture','fixture','now');
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('guest-member','family1','guest1','guest','now'),('other-member','other','guest1','owner','now');
 INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('s-guest','guest1','family1','guest','2099-01-01','now'),('s-other','guest1','other','other','2099-01-01','now');
 INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES('second','family1','Second','second-folder','now','now','secondary'),('foreign','other','Foreign','foreign-folder','now','now',NULL),('album2','family1','Album 2','album2-folder','now','now',NULL);`);
 const g=h.pub.gallery;
 return {...h,g,async publish({audience='family',body='',fallback=false}={}){return (await h.executor({body,share:audience==='guests'}).execute(actor,await input({destination:'living',audience,fallback}))).publication;},count:table=>h.db.prepare('SELECT count(*) n FROM '+table).get().n};
}
test('08C blank photo-only post uses real empty body and guarded batch; ordinary blank text still rejected',async t=>{
 const h=galleryHarness(t),r=await h.publish();
 const post=h.db.prepare('SELECT * FROM family_hub_posts WHERE id=?').get(r.postId);
 assert.equal(post.body,'');assert.equal(post.photo_batch_id,r.batchId);
 assert.throws(()=>h.db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,created_at) VALUES('bad','family1','user1','','now')").run(),/constraint/i);
 assert.throws(()=>h.db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,created_at,photo_batch_id) VALUES('bad','family1','user1','','now','forged')").run(),/requires complete/);
 assert.throws(()=>h.db.prepare("UPDATE family_hub_posts SET photo_batch_id=NULL WHERE id=?").run(r.postId),/immutable/);
 assert.equal(h.count('family_hub_posts'),1);
});
test('08C photo-only retry and changed post body are atomic; legacy text unchanged',async t=>{
 const h=galleryHarness(t),r=await h.publish(),retry=await h.publish();
 assert.equal(retry.reused,true);assert.equal(retry.postId,r.postId);
 await assert.rejects(h.publish({body:'changed'}),/publication-payload-changed/);
 h.db.exec("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,created_at) VALUES('legacy','family1','user1','Legacy text','now')");
 assert.equal(h.db.prepare("SELECT body FROM family_hub_posts WHERE id='legacy'").get().body,'Legacy text');
 assert.equal(h.g.postPage(actor,'legacy'),null);assert.equal(h.count('event_outbox'),1);
});
test('08C primary-only default and guest share revocation apply to listing and each derivative',async t=>{
 const h=galleryHarness(t),r=await h.publish(),q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0],kind:'viewer'};
 assert.equal(h.g.postPage(actor,r.postId).photos.length,1);assert.equal(h.g.postPage(guest,r.postId),null);assert.equal(h.g.postPage(foreign,r.postId),null);
 assert.equal(await h.g.readMedia(guest,q),null);assert.equal(await h.g.readMedia(foreign,q),null);
 const b=await h.g.readMedia(actor,q);assert.equal(b.type,'image/webp');assert.ok(b.size>0);
});
test('08C guest explicit share allowed; revoked during R2 read discards bytes',async t=>{
 const h=galleryHarness(t),r=await h.publish({audience:'guests'}),q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0],kind:'thumbnail'};
 assert.equal(h.g.postPage(guest,r.postId).photos.length,1);assert.ok(await h.g.readMedia(guest,q));
 h.state.afterRead=()=>h.db.prepare('DELETE FROM app_settings WHERE key=?').run('hub.audience.'+r.postId);
 assert.equal(await h.g.readMedia(guest,q),null);assert.equal(h.g.postPage(guest,r.postId),null);
});
test('08C viewer and thumbnail individually verified; archive/supplement or wrong scope denied without reads',async t=>{
 const h=galleryHarness(t),r=await h.publish({fallback:true}),q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0]};
 for(const kind of ['viewer','thumbnail'])assert.equal((await h.g.readMedia(actor,{...q,kind})).type,'image/jpeg');
 const before=h.r2Calls.length;for(const kind of ['archive','privateSupplement','original'])assert.equal(await h.g.readMedia(actor,{...q,kind}),null);
 assert.equal(await h.g.readMedia(actor,{...q,kind:'viewer',scope:'album',scopeId:'album1'}),null);assert.equal(h.r2Calls.length,before);
 const viewer=h.rows().find(x=>x.kind==='viewer');h.objects.get(viewer.object_key).data[0]^=1;
 assert.equal(await h.g.readMedia(actor,{...q,kind:'viewer'}),null);
 assert.ok(await h.g.readMedia(actor,{...q,kind:'thumbnail'}));
});
test('08C expired or missing cache safely unavailable, never substitute thumbnail or Drive archive',async t=>{
 const h=galleryHarness(t),r=await h.publish(),q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0],kind:'viewer'},calls=h.driveCalls.length;
 const v=h.rows().find(x=>x.kind==='viewer');h.db.prepare('UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE object_key=?').run(v.object_key);
 assert.equal(await h.g.readMedia(actor,q),null);assert.equal(h.driveCalls.length,calls);
 h.db.prepare('UPDATE photo_r2_pilot_objects SET expires_at=? WHERE object_key=?').run(Date.now()+999999,v.object_key);h.objects.delete(v.object_key);
 assert.equal(await h.g.readMedia(actor,q),null);assert.equal(h.driveCalls.length,calls);
});
test('08C Save to Memories is same-account logical link; exact retry has zero new storage/events',async t=>{
 const h=galleryHarness(t),r=await h.publish(),q={postId:r.postId,albumId:'album1',photoIds:r.photoIds};
 const before=[h.driveCalls.length,h.r2Calls.length,h.count('local_v2_photos'),h.count('family_media')];
 assert.deepEqual(h.g.saveToMemories(actor,q),{saved:true,added:1,reused:0,photoIds:r.photoIds});
 assert.deepEqual(h.g.saveToMemories(actor,q),{saved:true,added:0,reused:1,photoIds:r.photoIds});
 assert.deepEqual([h.driveCalls.length,h.r2Calls.length,h.count('local_v2_photos'),h.count('family_media')],before);
 assert.equal(h.count('local_v2_album_refs'),1);assert.equal(h.count('event_outbox'),2);
 assert.deepEqual(h.g.albumPage(actor,'album1').photos.map(p=>p.photoId),r.photoIds);
 assert.equal(h.g.albumPage(guest,'album1'),null);assert.equal(h.g.albumPage(foreign,'album1'),null);
 assert.ok(await h.g.readMedia(actor,{scope:'album',scopeId:'album1',photoId:r.photoIds[0],kind:'viewer'}));
});
test('08C Save denies guest, foreign album, alternate account, unauthorized photo, and permission revocation atomically',async t=>{
 const h=galleryHarness(t),r=await h.publish({audience:'guests'}),q={postId:r.postId,albumId:'album1',photoIds:r.photoIds};
 assert.throws(()=>h.g.saveToMemories(guest,q),/save-not-authorized/);
 assert.throws(()=>h.g.saveToMemories(actor,{...q,albumId:'foreign'}),/save-album-unavailable/);
 assert.throws(()=>h.g.saveToMemories(actor,{...q,albumId:'second'}),/save-account-mismatch/);
 assert.throws(()=>h.g.saveToMemories(actor,{...q,photoIds:[...r.photoIds,'forged']}),/save-photo-not-authorized/);
 h.db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES(?,?,'platform','now')").run('auth.permissions.family1.user1',JSON.stringify({denied:['memoryUpload']}));
 assert.throws(()=>h.g.saveToMemories(actor,q),/save-not-authorized/);assert.equal(h.count('local_v2_album_refs'),0);assert.equal(h.count('event_outbox'),1);
});
test('08C saved Memory survives post soft deletion; canonical deletion and album remap blocked',async t=>{
 const h=galleryHarness(t),r=await h.publish();h.g.saveToMemories(actor,{postId:r.postId,albumId:'album1',photoIds:r.photoIds});
 h.db.prepare("UPDATE family_hub_posts SET deleted_at='now' WHERE id=?").run(r.postId);
 assert.equal(h.g.postPage(actor,r.postId),null);assert.deepEqual(h.g.albumPage(actor,'album1').photos.map(p=>p.photoId),r.photoIds);
 assert.throws(()=>h.db.exec("DELETE FROM local_v2_photos"),/lifecycle/);
 assert.throws(()=>h.db.exec("UPDATE family_memory_albums SET drive_folder_id='changed' WHERE id='album1'"),/lifecycle/);
 assert.throws(()=>h.g.saveToMemories(actor,{postId:r.postId,albumId:'album2',photoIds:r.photoIds}),/save-photo-not-authorized/);
});
test('08C outbox failure rolls back reference and allows safe retry',async t=>{
 const h=galleryHarness(t),r=await h.publish(),q={postId:r.postId,albumId:'album1',photoIds:r.photoIds};
 h.db.exec("CREATE TRIGGER abort_event BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'outbox failure'); END;");
 assert.throws(()=>h.g.saveToMemories(actor,q),/outbox failure/);assert.equal(h.count('local_v2_album_refs'),0);
 h.db.exec('DROP TRIGGER abort_event');assert.equal(h.g.saveToMemories(actor,q).added,1);
});
test('08C exact fixture Worker route publishes, reads with cookie, saves and denies cross-origin/production',async t=>{
 const h=galleryHarness(t),token='a'.repeat(64),gtoken='b'.repeat(64);
 h.db.exec("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES('feature:controlled_family_beta:family1','true','platform','2026-01-01');");
 for(const [id,raw] of [['s-parent',token],['s-guest',gtoken]]){
  const hashed=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))).toString('hex');
  h.db.prepare('UPDATE sessions SET token_hash=? WHERE id=?').run(hashed,id);
 }
 const fake={async read(){throw Error('stage not expected')},async putIfAbsent(){throw Error('stage not expected')}};
 const uninstall=registerLocalPhotoV2Fixture(h.env,{enabled:true,familyId:'family1',resolveFolders:async()=>null,approveArchive:async()=>false,drive:fake,cache:fake,journal:h.journal,publication:{...h.g,execute:(s,input,body)=>h.executor({body}).execute(s,input)}});
 t.after(uninstall);
 const send=(path,{method='GET',body,guest=false,host=origin,from=origin,json=false}={})=>worker.fetch(new Request(host+base+path,{method,headers:{Origin:from,cookie:'jn_session='+(guest?gtoken:token),...(json?{'Content-Type':'application/json'}:{})},...(body?{body}:{})}),h.env,{waitUntil(){throw Error('unexpected event dispatch');}});
 const req=await input({destination:'living'});
 const res=await send('publish',{method:'POST',body:encodePhotoPublicationWireV2(req,'')});assert.equal(res.status,200);const r=await res.json();assert.equal(r.published,true);assert.equal(r.productionReady,false);
 assert.equal((await send('post?postId='+r.postId,{guest:true})).status,404);
 const l=await send('post?postId='+r.postId);assert.equal(l.status,200);assert.equal((await l.json()).photos[0].photoId,r.photoIds[0]);
 const media=await send('media?scope=post&scopeId='+r.postId+'&photoId='+r.photoIds[0]+'&kind=viewer');assert.equal(media.status,200);assert.equal(media.headers.get('Cache-Control'),'private, no-store');
 const payload=JSON.stringify({postId:r.postId,albumId:'album1',photoIds:r.photoIds});
 assert.equal((await send('save',{method:'POST',body:payload,json:true,guest:true})).status,403);
 assert.equal((await send('save',{method:'POST',body:payload,json:true,from:'https://evil.test'})).status,403);
 assert.equal((await send('save',{method:'POST',body:payload,json:true})).status,200);
 assert.equal((await send('album?albumId=album1',{host:'https://joyfulnest.life'})).status,404);
 assert.equal((await send('album?albumId=album1&albumId=foreign')).status,400);
 const a=await send('album?albumId=album1');assert.equal(a.status,200);assert.equal((await a.json()).photos[0].photoId,r.photoIds[0]);
});
test('08C publication wire keeps old stage codec strict and validates body',async t=>{
 const req=await input({destination:'living'});assert.throws(()=>encodePhotoPublicationWireV2(req,'x'.repeat(5001)),/invalid-publication-body/);
 assert.throws(()=>encodePhotoPublicationWireV2({...req,destination:'memory',albumId:'album1'},'not allowed'),/invalid-publication-body/);
 assert.equal(encodePhotoTransportWireV2(req).has('postBody'),false);
});
test('08C directly uploaded Memory and approved legacy media coexist without legacy aliases; album media is primary-only',async t=>{
 const h=galleryHarness(t),r=(await h.executor().execute(actor,await input({destination:'memory'}))).publication;
 h.db.exec("INSERT INTO family_media(id,family_id,uploaded_by,drive_file_id,album_id,file_name,mime_type,media_type,moderation_status,created_at,updated_at) VALUES('legacy','family1','user1','legacy-drive','album1','legacy.jpg','image/jpeg','image','approved','now','now')");
 assert.equal(h.count('family_media'),1);assert.equal(h.count('local_v2_photos'),1);
 assert.deepEqual(h.g.albumPage(actor,'album1').photos.map(p=>p.photoId),r.photoIds);
 const q={scope:'album',scopeId:'album1',photoId:r.photoIds[0],kind:'viewer'};
 assert.ok(await h.g.readMedia(actor,q));assert.equal(await h.g.readMedia(guest,q),null);
 assert.equal(await h.g.readMedia(actor,{...q,photoId:'legacy'}),null);
 assert.equal(h.db.prepare("SELECT drive_file_id FROM family_media WHERE id='legacy'").get().drive_file_id,'legacy-drive');
});
test('08C read budget exhaustion and session revocation suppress image bytes, never upload',async t=>{
 const h=galleryHarness(t),r=await h.publish(),q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0],kind:'viewer'};
 const before=h.r2Calls.length,month=Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1);
 h.db.prepare("UPDATE drive_request_budget SET requests=100000000 WHERE scope='r2:read' AND bucket=?").run(month);
 assert.equal(await h.g.readMedia(actor,q),null);assert.equal(h.r2Calls.length,before);
 h.db.prepare("UPDATE drive_request_budget SET requests=0 WHERE scope='r2:read' AND bucket=?").run(month);
 h.state.afterRead=()=>h.db.exec("UPDATE sessions SET expires_at='2001-01-01' WHERE id='s-parent'");
 assert.equal(await h.g.readMedia(actor,q),null);
});
test('08C distinct album link saves same canonical photo to multiple albums without physical copies',async t=>{
 const h=galleryHarness(t),r=await h.publish();
 const writes=h.creates.length,cache=h.objects.size;
 for(const a of ['album1','album2'])assert.equal(h.g.saveToMemories(actor,{postId:r.postId,albumId:a,photoIds:r.photoIds}).added,1);
 assert.equal(h.count('local_v2_album_refs'),2);assert.equal(h.creates.length,writes);assert.equal(h.objects.size,cache);assert.equal(h.count('local_v2_photos'),1);
});
import {createLocalPhotoGalleryClient} from '../assets/js/v8/photo-gallery-v2-client.local.mjs';
test('08C browser transport client is default off, exact fixture-only, and ignores stale session results',async t=>{
 assert.throws(()=>createLocalPhotoGalleryClient(),/disabled/);
 assert.throws(()=>createLocalPhotoGalleryClient({enabled:true,origin:'https://joyfulnest.life',identity:()=> 'user'}),/disabled/);
 let who='user1/family1/parent',seen;
 const c=createLocalPhotoGalleryClient({enabled:true,origin,identity:()=>who,request:async(url,options)=>{
  seen={url,options};who='other';return Response.json({productionReady:false,photos:[],hasMore:false});
 }});
 await assert.rejects(c.listPost('p1'),/session-changed/);assert.equal(seen.options.cache,'no-store');assert.equal(seen.options.redirect,'error');
});
test('08C browser client rejects invalid media roles and bounded oversized image; viewer not thumbnail',async t=>{
 const requests=[];
 const c=createLocalPhotoGalleryClient({enabled:true,origin,identity:()=> 'user',request:async(url)=>{
  requests.push(url);return new Response(new Uint8Array(80001),{headers:{'Content-Type':'image/webp'}});
 }});
 await assert.rejects(c.media('album','a','p','archive'),/invalid-media/);assert.equal(requests.length,0);
 await assert.rejects(c.media('album','a','p','thumbnail'),/invalid-media/);
 const viewer=await c.media('album','a','p','viewer');assert.equal(viewer.size,80001);
 assert.ok(requests[0].endsWith('kind=thumbnail'));assert.ok(requests[1].endsWith('kind=viewer'));c.dispose();
 await assert.rejects(c.media('album','a','p','viewer'),/session-changed/);
});


import {fakeJournalNamespace} from './photo-v2-durable-double.mjs';
import {createScopedPhotoV2StorageRuntime} from '../worker/src/photo-v2-storage-runtime.mjs';
function registerDraftFolders(h,{secondary=false}={}){
 for(const file of ['hub-device-folder-registry-draft.sql','photo-v2-private-folder-draft.sql']){
  h.db.exec(readFileSync(new URL('../worker/pilots/hub-device-photos/'+file,import.meta.url),'utf8'));
 }
 const account=secondary?'secondary':null;
 for(const [table,folder] of [['hub_device_folders','living-folder'],['photo_v2_private_folders','private-folder']]){
  h.db.prepare('INSERT INTO '+table+" VALUES(?,?,?,?,'allocated')").run('family1',account,'root1',folder);
  h.db.prepare('UPDATE '+table+" SET state='ready' WHERE family_id=? AND drive_account_id IS ?").run('family1',account);
 }
 h.folders.get('living-folder').appProperties.driveAccountKey=secondary?'account:secondary':'primary';
}
function productionShapedRuntime(h,namespace,{body='',approveArchive=async()=>true,guest=false}={}){
 return createScopedPhotoV2StorageRuntime({enabled:true,env:h.env,familyId:'family1',journalNamespace:namespace,
  decrypt:async()=> 'fixture-refresh',oauthFetcher:async()=>Response.json({access_token:'fixture-token',expires_in:3600}),driveRuntime:{fetcher:h.fetcher},
  approveArchive,authorizeGuestAudience:async()=>guest,publishVerified:s=>h.pub.publishVerified(s,{body})});
}
test('08E real provider-shaped composition, durable journal and registry recover lost Drive response after active-account switch',async t=>{
 const h=harness(t,{galleryIntegration:true}),ns=fakeJournalNamespace();registerDraftFolders(h);
 const req=await input({destination:'living'});h.state.failDrive=true;
 await assert.rejects(productionShapedRuntime(h,ns).execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.creates.length,1);
 h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");
 ns.restart();const result=await productionShapedRuntime(h,ns).execute(actor,req);
 assert.ok(result.publication.postId);assert.equal(h.creates.length,2);assert.equal(h.objects.size,2);
 assert.equal(h.db.prepare('SELECT drive_account_id FROM local_v2_batches').get().drive_account_id,null);
 assert.equal(h.driveCalls.filter(x=>x.path.endsWith('/generateIds')).length,2);
 ns.restart();const retry=await productionShapedRuntime(h,ns).execute(actor,req);
 assert.equal(retry.publication.reused,true);assert.equal(h.creates.length,2);assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
 // A new request must not silently use the old account when the new active
 // route has not been provisioned; only the previous request is pinned.
 await assert.rejects(productionShapedRuntime(h,ns).execute(actor,await input({destination:'living',requestId:'new'})),/provider-private-registry-unavailable/);
 assert.equal(h.creates.length,2);
});
test('08E existing Memory album uses exact registered secondary account even when it is inactive',async t=>{
 const h=harness(t,{secondary:true,galleryIntegration:true}),ns=fakeJournalNamespace();registerDraftFolders(h,{secondary:true});
 const r=await productionShapedRuntime(h,ns).execute(actor,await input());
 assert.equal(r.publication.published,true);assert.equal(h.db.prepare('SELECT drive_account_id FROM local_v2_batches').get().drive_account_id,'secondary');
 assert.deepEqual(h.creates.map(x=>x.parents[0]),['album-folder','private-folder']);
});
test('08E registry root or account tag mismatch, guest and expired session fail before storage writes',async t=>{
 const h=harness(t,{galleryIntegration:true}),ns=fakeJournalNamespace();registerDraftFolders(h);
 const req=await input({destination:'living'});
 h.folders.get('living-folder').appProperties.driveAccountKey='account:other';
 await assert.rejects(productionShapedRuntime(h,ns).execute(actor,req),/provider-living-folder-mismatch/);
 h.folders.get('living-folder').appProperties.driveAccountKey='primary';
 await assert.rejects(productionShapedRuntime(h,ns).execute({...actor,role:'guest'},req),/provider-runtime-scope/);
 await assert.rejects(productionShapedRuntime(h,ns).execute({...actor,session_id:'expired'},req),/verified-primary-write-required/);
 h.db.exec("UPDATE family_drive_connections SET root_folder_id='new-root' WHERE family_id='family1'");
 await assert.rejects(productionShapedRuntime(h,ns).execute(actor,req),/provider-registry-root-mismatch/);
 assert.equal(h.creates.length,0);assert.equal(h.r2Calls.length,0);
});
test('08E private-folder draft rejects direct ready inserts, remapping and deletion',async t=>{
 const h=harness(t);registerDraftFolders(h);
 assert.throws(()=>h.db.exec("UPDATE photo_v2_private_folders SET folder_id='changed'"),/Invalid private folder transition/);
 assert.throws(()=>h.db.exec('DELETE FROM photo_v2_private_folders'),/reconciliation required/);
 assert.throws(()=>h.db.exec("INSERT INTO photo_v2_private_folders VALUES('family1','secondary','root1','new-private','ready')"),/Invalid private folder reservation/);
});


import {createPhotoV2EdgeReader} from '../worker/src/photo-v2-edge-cache.mjs';
import {createPhotoV2CacheRenewal} from '../worker/src/photo-v2-cache-lifecycle.mjs';
test('08F authorized V2 gallery edge hit reduces R2 reads; expiry, hidden post and revoked member cannot use old edge entry',async t=>{
 const h=harness(t,{galleryIntegration:true,edgeIntegration:true});
 const r=(await h.executor({body:''}).execute(actor,await input({destination:'living'}))).publication;
 const q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0],kind:'viewer'};
 const before=h.r2Calls.length;assert.ok(await h.pub.gallery.readMedia(actor,q));assert.ok(await h.pub.gallery.readMedia(actor,q));
 assert.equal(h.r2Calls.length,before+1);assert.equal(h.edgeEntries.size,1);
 h.state.afterRead=()=>h.db.exec("UPDATE family_members SET status='suspended' WHERE user_id='user1'");
 assert.equal(await h.pub.gallery.readMedia(actor,q),null);const edgeBefore=h.edgeCalls.length;assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.edgeCalls.length,edgeBefore);
 h.state.afterRead=null;h.db.exec("UPDATE family_members SET status='active' WHERE user_id='user1'");
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='viewer'");assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.edgeCalls.length,edgeBefore);
});
test('08F expired retained R2 object renews on authorized primary read with one verified read and no Write/Drive calls',async t=>{
 const h=harness(t,{galleryIntegration:true,renewIntegration:true});
 const r=(await h.executor().execute(actor,await input())).publication;
 const q={scope:'album',scopeId:'album1',photoId:r.photoIds[0],kind:'viewer'};
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='viewer'");
 const before=h.r2Calls.length,drive=h.driveCalls.length;
 const blob=await h.pub.gallery.readMedia(actor,q);assert.ok(blob);assert.equal(h.r2Calls.length,before+1);assert.equal(h.driveCalls.length,drive);
 assert.ok(h.rows().find(x=>x.kind==='viewer').expires_at>Date.now());
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='viewer'");
 const row=h.rows().find(x=>x.kind==='viewer');h.objects.delete(row.object_key);
 assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.rows().find(x=>x.kind==='viewer').expires_at,0);assert.equal(h.driveCalls.length,drive);
});
test('08F renewal never resurrects archived, deleted, corrupt or non-ready ledger object',async t=>{
 const h=harness(t,{galleryIntegration:true,renewIntegration:true});
 const r=(await h.executor().execute(actor,await input())).publication;
 const q={scope:'album',scopeId:'album1',photoId:r.photoIds[0],kind:'viewer'};
 const row=h.rows().find(x=>x.kind==='viewer');h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='viewer'");
 const stored=h.objects.get(row.object_key);stored.data[0]^=255;
 assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.rows().find(x=>x.kind==='viewer').expires_at,0);
 stored.data[0]^=255;h.db.exec("UPDATE photo_r2_pilot_objects SET state='deleting' WHERE kind='viewer'");
 const before=h.r2Calls.length;assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.r2Calls.length,before);
 h.db.exec("UPDATE photo_r2_pilot_objects SET state='ready' WHERE kind='viewer'; INSERT INTO photo_r2_pilot_archives(family_id,created_at) VALUES('family1','now')");
 assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.r2Calls.length,before);
});
test('08F guest may read a shared ready post but cannot renew family expired cache',async t=>{
 const h=harness(t,{galleryIntegration:true,renewIntegration:true});
 h.db.exec(`INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('guest08f','guest08f@example.test','Guest','fixture','fixture','now');
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('guest08f-member','family1','guest08f','guest','now');
 INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('guest08f-session','guest08f','family1','fixture-guest08f','2099-01-01','now');`);
 const guest={family_id:'family1',user_id:'guest08f',role:'guest',session_id:'guest08f-session'};
 const r=(await h.executor({share:true}).execute(actor,await input({destination:'living',audience:'guests'}))).publication;
 const q={scope:'post',scopeId:r.postId,photoId:r.photoIds[0],kind:'viewer'};
 assert.ok(await h.pub.gallery.readMedia(guest,q));
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='viewer'");
 const before=h.r2Calls.length;assert.equal(await h.pub.gallery.readMedia(guest,q),null);assert.equal(h.r2Calls.length,before);
});

import {registerLocalPhotoV2ProviderFixture} from '../worker/src/photo-v2-fixture-bridge.mjs';
async function providerBridge08H2(t,{share=false,renewIntegration=false,geoFetcher=null,geoOptIn=false}={}){
 const h=harness(t,{canonical:true,share,renewIntegration}),ns=fakeJournalNamespace();
 await h.migrated.verify();
 for(const [table,folder] of [['hub_device_folders','living-folder'],['photo_v2_private_folders','private-folder']]){
  h.db.prepare('INSERT INTO '+table+" VALUES(?,NULL,?,?,'allocated')").run('family1','root1',folder);
  h.db.prepare('UPDATE '+table+" SET state='ready' WHERE family_id=? AND drive_account_id IS NULL").run('family1');
 }
 h.folders.get('living-folder').appProperties.driveAccountKey='primary';
 const token='c'.repeat(64);
 const hashed=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
 h.db.prepare("UPDATE sessions SET token_hash=? WHERE id='s-parent'").run(hashed);
 if(geoFetcher!==null){
  h.env.JN_GEO_SERVICE_URL='https://geo.fixture.test/resolve';h.env.JN_GEO_SERVICE_TOKEN='synthetic-geo-token-'+ 'x'.repeat(32);
  if(geoOptIn)for(const key of ['feature:memory_intelligence:family1','feature:memory_place_lookup:family1'])h.db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,'true','family','family1','now')").run(key);
 }
 const uninstall=registerLocalPhotoV2ProviderFixture(h.env,{enabled:true,familyId:'family1',journalNamespace:ns,geoFetcher,
  decrypt:async()=> 'fixture-refresh',oauthFetcher:async()=>Response.json({access_token:'fixture-token',expires_in:3600}),
  driveFetcher:h.fetcher,approveArchive:async()=>true,authorizeGuestAudience:async()=>share,publishVerified:(proof,opts)=>h.pub.publishVerified(proof,opts),gallery:h.pub.gallery});
 t.after(uninstall);
 const send=(req,body='Moment')=>worker.fetch(new Request(origin+base+'publish',{method:'POST',headers:{Origin:origin,cookie:'jn_session='+token},
  body:encodePhotoPublicationWireV2(req,body)}),h.env,{waitUntil(){throw Error('unexpected event dispatch');}});
 const read=(action,params)=>worker.fetch(new Request(origin+base+action+'?'+new URLSearchParams(params),{headers:{cookie:'jn_session='+token}}),h.env,{waitUntil(){throw Error('unexpected event dispatch');}});
 const save=payload=>worker.fetch(new Request(origin+base+'save',{method:'POST',headers:{Origin:origin,cookie:'jn_session='+token,'content-type':'application/json'},body:JSON.stringify(payload)}),h.env,{waitUntil(){throw Error('unexpected event dispatch');}});
 return {...h,ns,send,read,save};
}
test('08H.2 Worker publish route uses scoped providers, durable restart, exact pin and unchanged body',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'});
 h.state.failDrive=true;
 assert.equal((await h.send(req)).status,503);assert.equal(h.creates.length,1);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,0);
 h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");h.ns.restart();
 const res=await h.send(req);assert.equal(res.status,200);
 const receipt=await res.json();assert.equal(receipt.productionReady,false);assert.equal(receipt.published,true);
 assert.equal(h.db.prepare('SELECT body FROM family_hub_posts WHERE id=?').get(receipt.postId).body,'Moment');
 assert.equal(h.db.prepare('SELECT drive_account_id FROM photo_v2_batches').get().drive_account_id,null);
 h.ns.restart();const retry=await h.send(req);assert.equal(retry.status,200);
 assert.equal((await retry.json()).postId,receipt.postId);
 assert.equal(h.creates.length,2);assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
 assert.equal((await h.send(req,'Changed')).status,409);
 assert.equal(h.db.prepare('SELECT count(*) n FROM family_hub_posts').get().n,1);
});
test('08H.2 Worker Memory publication route respects exact album pin; lost R2 response recovers only once',async t=>{
 const h=await providerBridge08H2(t),req=await input();
 h.state.failR2=true;
 assert.equal((await h.send(req,'')).status,503);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,0);
 h.ns.restart();const r=await h.send(req,'');assert.equal(r.status,200);
 const receipt=await r.json();assert.equal(receipt.productionReady,false);assert.equal(receipt.postId,null);
 assert.equal(h.creates.length,2);assert.equal(h.objects.size,2);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
});

test('08H.3 canonical schema drift denies publish before provider or batch',async t=>{
 const h=await providerBridge08H2(t);
 h.db.exec('DROP INDEX photo_v2_album');
 const r=await h.send(await input(),'');
 assert.equal(r.status,503);
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
 assert.equal(h.migrated.calls.batch,0);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,0);
});

test('08H.3 canonical atomic publication aborts on session revocation immediately before batch',async t=>{
 const h=await providerBridge08H2(t);
 h.migrated.setBeforeBatch(()=>h.db.exec("DELETE FROM sessions WHERE id='s-parent'"));
 const r=await h.send(await input({destination:'living'}));
 assert.equal(r.status,503);
 for(const table of ['photo_v2_batches','photo_v2_photos','family_hub_posts','event_outbox'])
  assert.equal(h.db.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
 assert.equal(h.creates.length,2);assert.equal(h.objects.size,2);assert.equal(h.migrated.calls.publicationBatch,1);
});

test('08H.3 canonical atomic publication aborts if ready R2 ledger changes immediately before batch',async t=>{
 const h=await providerBridge08H2(t),req=await input();
 h.migrated.setBeforeBatch(()=>h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='thumbnail'"));
 assert.equal((await h.send(req,'')).status,503);
 for(const table of ['photo_v2_batches','photo_v2_photos','event_outbox'])
  assert.equal(h.db.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
});

test('08H.3 canonical outbox failure rolls back batch, photo and post; exact retry succeeds',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'});
 // Fault injected inside disposable SQLite at transaction boundary.
 h.migrated.setBeforeBatch(()=>h.db.exec("CREATE TRIGGER IF NOT EXISTS test_outbox_failure BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'synthetic outbox failure'); END"));
 assert.equal((await h.send(req)).status,503);
 for(const table of ['photo_v2_batches','photo_v2_photos','family_hub_posts','event_outbox'])
  assert.equal(h.db.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
 h.db.exec('DROP TRIGGER test_outbox_failure');h.migrated.setBeforeBatch(null);h.ns.restart();
 assert.equal((await h.send(req)).status,200);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
 assert.equal(h.db.prepare('SELECT count(*) n FROM family_hub_posts').get().n,1);
 assert.equal(h.db.prepare('SELECT count(*) n FROM event_outbox').get().n,1);
 assert.equal(h.creates.length,2);assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
});

test('08H.3 canonical permission revocation at publication boundary aborts all writes',async t=>{
 const h=await providerBridge08H2(t);
 h.migrated.setBeforeBatch(()=>h.db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES(?,?,'platform','now')").run('auth.permissions.family1.user1',JSON.stringify({denied:['hubPost']})));
 assert.equal((await h.send(await input({destination:'living'}))).status,503);
 assert.equal(h.migrated.calls.publicationBatch,1);
 for(const table of ['photo_v2_batches','photo_v2_photos','family_hub_posts','event_outbox'])
  assert.equal(h.db.prepare('SELECT count(*) n FROM '+table).get().n,0,table);
});
test('08H.3 canonical default audience denies explicit guest share without approval',async t=>{
 const h=await providerBridge08H2(t);
 assert.equal((await h.send(await input({destination:'living',audience:'guests'}))).status,403);
 assert.equal(h.creates.length,0);assert.equal(h.r2Calls.length,0);assert.equal(h.migrated.calls.publicationBatch,0);
});
test('08H.3 canonical duplicate archive under different request cannot publish a second batch',async t=>{
 const h=await providerBridge08H2(t);
 assert.equal((await h.send(await input(),'')).status,200);
 assert.equal((await h.send(await input({requestId:'distinct'}),'')).status,409);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_photos').get().n,1);
 assert.equal(h.db.prepare('SELECT count(*) n FROM event_outbox').get().n,1);
 // Already staged assets from separate request are not automatically deleted.
});

test('08H.4 canonical gallery routes read publication and save one reference without provider writes',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input({destination:'living'}));assert.equal(r.status,200);
 const p=await r.json(),q={scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'};
 const page=await h.read('post',{postId:p.postId});assert.equal(page.status,200);
 assert.deepEqual((await page.json()).photos,[{photoId:p.photoIds[0],position:0,caption:'photo',version:2}]);
 assert.equal((await h.read('media',q)).status,200);
 const writes=h.r2Calls.filter(x=>x[0]==='put').length,drive=h.driveCalls.length;
 const payload={postId:p.postId,albumId:'album1',photoIds:p.photoIds};
 const saved=await h.save(payload);assert.equal(saved.status,200);assert.equal((await saved.json()).added,1);
 const retry=await h.save(payload);assert.equal(retry.status,200);assert.equal((await retry.json()).added,0);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,writes);assert.equal(h.driveCalls.length,drive);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_album_refs').get().n,1);
 assert.equal(h.db.prepare("SELECT count(*) n FROM event_outbox WHERE event_type='memory_upload'").get().n,1);
 const album=await h.read('album',{albumId:'album1'});assert.equal(album.status,200);assert.equal((await album.json()).photos[0].photoId,p.photoIds[0]);
 assert.equal((await h.read('media',{...q,scope:'album',scopeId:'album1'})).status,200);
 h.db.exec("UPDATE family_hub_posts SET deleted_at='now'");assert.equal((await h.read('post',{postId:p.postId})).status,404);
 assert.equal((await h.read('media',q)).status,404);assert.equal((await h.read('media',{...q,scope:'album',scopeId:'album1'})).status,200);
});
test('08H.4 canonical gallery guest cannot read primary-only post or album; revocation during media read denies response',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input({destination:'living'}));assert.equal(r.status,200);
 const p=await r.json(),g=h.pub.gallery,q={scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'};
 h.db.exec("INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('guest1','guest@example.test','Guest','fixture','fixture','now'); INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('guest-member','family1','guest1','guest','now'); INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('s-guest','guest1','family1','guest','2099-01-01','now')");
 assert.equal(await g.postPage(guest,p.postId),null);assert.equal(await g.albumPage(guest,'album1'),null);
 const before=h.r2Calls.length;assert.equal(await g.readMedia(guest,q),null);assert.equal(h.r2Calls.length,before);
 h.state.afterRead=()=>h.db.exec("DELETE FROM sessions WHERE id='s-parent'");assert.equal(await g.readMedia(actor,q),null);
});
test('08H.4 canonical gallery rejects mixed unauthorized selection atomically and schema drift before cache',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input({destination:'living'}));assert.equal(r.status,200);
 const p=await r.json(),q={scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'};
 assert.equal((await h.save({postId:p.postId,albumId:'album1',photoIds:[...p.photoIds,'foreign-photo']})).status,403);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_album_refs').get().n,0);
 const before=h.r2Calls.length;h.db.exec('DROP INDEX photo_v2_album');assert.equal(await h.pub.gallery.readMedia(actor,q),null);assert.equal(h.r2Calls.length,before);
});
test('08H.4 canonical direct Memory album lists and serves its own photo; wrong scope and expired ledger denied',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input(),'');assert.equal(r.status,200);
 const p=await r.json(),q={scope:'album',scopeId:'album1',photoId:p.photoIds[0],kind:'thumbnail'};
 const a=await h.read('album',{albumId:'album1'});assert.equal(a.status,200);assert.equal((await a.json()).photos[0].photoId,p.photoIds[0]);
 assert.equal((await h.read('media',q)).status,200);assert.equal((await h.read('media',{...q,scopeId:'wrong'})).status,404);
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='thumbnail'");const before=h.r2Calls.length;
 assert.equal((await h.read('media',q)).status,404);assert.equal(h.r2Calls.length,before);
});

test('08H.4 canonical Save transaction rolls back outbox and refs on session revocation at the write boundary',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input({destination:'living'}));assert.equal(r.status,200);const p=await r.json();
 const batch=h.migrated.wrap.batch;h.migrated.wrap.batch=async stmts=>{h.db.exec("DELETE FROM sessions WHERE id='s-parent'");return batch(stmts);};
 const res=await h.save({postId:p.postId,albumId:'album1',photoIds:p.photoIds});assert.equal(res.status,503);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_album_refs').get().n,0);
 assert.equal(h.db.prepare("SELECT count(*) n FROM event_outbox WHERE event_type='memory_upload'").get().n,0);
});
test('08H.4 canonical Save transaction refuses changed album folder and rolls back outbox',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input({destination:'living'}));assert.equal(r.status,200);const p=await r.json();
 const batch=h.migrated.wrap.batch;h.migrated.wrap.batch=async stmts=>{h.db.exec("UPDATE family_memory_albums SET drive_folder_id='changed-folder' WHERE id='album1'");return batch(stmts);};
 const res=await h.save({postId:p.postId,albumId:'album1',photoIds:p.photoIds});assert.equal(res.status,503);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_album_refs').get().n,0);
 assert.equal(h.db.prepare("SELECT count(*) n FROM event_outbox WHERE event_type='memory_upload'").get().n,0);
});

test('08H.4 canonical explicitly shared post allows guest viewer only; revoking audience during read denies bytes',async t=>{
 const h=await providerBridge08H2(t,{share:true}),r=await h.send(await input({destination:'living',audience:'guests'}));assert.equal(r.status,200);const p=await r.json(),g=h.pub.gallery;
 h.db.exec("INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('guest1','guest@example.test','Guest','fixture','fixture','now'); INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('guest-member','family1','guest1','guest','now'); INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('s-guest','guest1','family1','guest','2099-01-01','now')");
 const q={scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'};
 assert.ok(await g.postPage(guest,p.postId));assert.ok(await g.readMedia(guest,q));assert.equal(await g.albumPage(guest,'album1'),null);
 await assert.rejects(g.saveToMemories(guest,{postId:p.postId,albumId:'album1',photoIds:p.photoIds}),/save-not-authorized/);
 h.state.afterRead=()=>h.db.prepare('DELETE FROM app_settings WHERE key=?').run('hub.audience.'+p.postId);
 assert.equal(await g.readMedia(guest,q),null);assert.equal(await g.postPage(guest,p.postId),null);
});
test('08H.4 canonical Save refuses secondary account album and invalid provider bytes',async t=>{
 const h=await providerBridge08H2(t),r=await h.send(await input({destination:'living'}));assert.equal(r.status,200);const p=await r.json();
 h.db.exec("INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES('second','family1','Second','second-folder','now','now','secondary')");
 assert.equal((await h.save({postId:p.postId,albumId:'second',photoIds:p.photoIds})).status,403);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_album_refs').get().n,0);
 const obj=h.objects.get(h.rows().find(x=>x.kind==='viewer').object_key);obj.data[0]^=1;
 assert.equal((await h.read('media',{scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'})).status,404);
});

async function canonicalRenewalHarness(t,options={}){
 const h=await providerBridge08H2(t,{renewIntegration:true,...options}),r=await h.send(await input({destination:'living',audience:options.share?'guests':'family'}));assert.equal(r.status,200);
 const p=await r.json(),q={scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'};
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='viewer'");
 return {...h,p,q,expiry:()=>h.rows().find(x=>x.kind==='viewer').expires_at};
}
function beforeRenewUpdate(h,fn){
 const prepare=h.migrated.wrap.prepare;
 h.migrated.wrap.prepare=sql=>{
  const p=prepare(sql);if(!sql.startsWith('UPDATE photo_r2_pilot_objects SET expires_at='))return p;
  return {bind(...args){const s=p.bind(...args);return {...s,async run(){fn();return s.run();}};}};
 };
}
test('08H.5 canonical retained renewal verifies bytes, extends exact ledger once and does not touch Drive or write R2',async t=>{
 const h=await canonicalRenewalHarness(t),before=h.r2Calls.length,drive=h.driveCalls.length,now=Date.now();
 const r=await h.read('media',h.q);assert.equal(r.status,200);
 const expiry=h.expiry();assert.ok(expiry>=now+168*3600000&&expiry<=Date.now()+168*3600000);
 assert.equal(h.r2Calls.length,before+1);assert.equal(h.driveCalls.length,drive);
 assert.equal((await h.read('media',h.q)).status,200);assert.equal(h.expiry(),expiry);
 assert.equal(h.r2Calls.length,before+2);assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
});
test('08H.5 canonical guest with allowed post cannot renew expired viewer',async t=>{
 const h=await canonicalRenewalHarness(t,{share:true});
 h.db.exec("INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('guest1','guest@example.test','Guest','fixture','fixture','now'); INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('guest-member','family1','guest1','guest','now'); INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('s-guest','guest1','family1','guest','2099-01-01','now')");
 assert.ok(await h.pub.gallery.postPage(guest,h.p.postId));const before=h.r2Calls.length;
 assert.equal(await h.pub.gallery.readMedia(guest,h.q),null);assert.equal(h.r2Calls.length,before);assert.equal(h.expiry(),0);
});
const disableCache=h=>h.db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES('platform.storage.policy.v1',?,'platform','now')").run(JSON.stringify({cacheWrites:0}));
test('08H.5 canonical cache writes disabled skips retained provider read',async t=>{
 const h=await canonicalRenewalHarness(t);disableCache(h);const before=h.r2Calls.length;
 assert.equal((await h.read('media',h.q)).status,404);assert.equal(h.r2Calls.length,before);assert.equal(h.expiry(),0);
});
test('08H.5 canonical retained corruption or missing R2 object does not renew',async t=>{
 const h=await canonicalRenewalHarness(t),row=h.rows().find(x=>x.kind==='viewer'),obj=h.objects.get(row.object_key);
 obj.data[0]^=1;assert.equal((await h.read('media',h.q)).status,404);assert.equal(h.expiry(),0);
 h.objects.delete(row.object_key);assert.equal((await h.read('media',h.q)).status,404);assert.equal(h.expiry(),0);
});
test('08H.5 canonical retained renewal denies archived and non-ready cache without provider reads',async t=>{
 const h=await canonicalRenewalHarness(t),before=h.r2Calls.length;
 h.db.exec("INSERT INTO photo_r2_pilot_archives VALUES('family1','now')");assert.equal((await h.read('media',h.q)).status,404);
 h.db.exec("DELETE FROM photo_r2_pilot_archives; UPDATE photo_r2_pilot_objects SET state='pending' WHERE kind='viewer'");
 assert.equal((await h.read('media',h.q)).status,404);assert.equal(h.r2Calls.length,before);assert.equal(h.expiry(),0);
});
test('08H.5 canonical retained renewal denies if membership session revoked during provider read',async t=>{
 const h=await canonicalRenewalHarness(t);h.state.afterRead=()=>h.db.exec("DELETE FROM sessions WHERE id='s-parent'");
 assert.equal(await h.pub.gallery.readMedia(actor,h.q),null);assert.equal(h.expiry(),0);
});
test('08H.5 canonical TTL write predicate denies session revocation at final SQL boundary',async t=>{
 const h=await canonicalRenewalHarness(t);beforeRenewUpdate(h,()=>h.db.exec("DELETE FROM sessions WHERE id='s-parent'"));
 assert.equal(await h.pub.gallery.readMedia(actor,h.q),null);assert.equal(h.expiry(),0);
});
test('08H.5 canonical TTL write predicate denies policy change at final SQL boundary',async t=>{
 const h=await canonicalRenewalHarness(t);beforeRenewUpdate(h,()=>disableCache(h));
 assert.equal(await h.pub.gallery.readMedia(actor,h.q),null);assert.equal(h.expiry(),0);
});
test('08H.5 canonical TTL CAS never overwrites a concurrent expiry change',async t=>{
 const h=await canonicalRenewalHarness(t);beforeRenewUpdate(h,()=>h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=1 WHERE kind='viewer'"));
 assert.equal(await h.pub.gallery.readMedia(actor,h.q),null);assert.equal(h.expiry(),1);
});
test('08H.5 canonical retained renewal honors configured thumbnail TTL and keeps viewer expiry untouched',async t=>{
 const h=await canonicalRenewalHarness(t);
 h.db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES('platform.storage.policy.v1',?,'platform','now')").run(JSON.stringify({thumbnailHours:12,viewerHours:24}));
 h.db.exec("UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE kind='thumbnail'");
 const now=Date.now(),r=await h.read('media',{...h.q,kind:'thumbnail'});assert.equal(r.status,200);
 const expiry=h.rows().find(x=>x.kind==='thumbnail').expires_at;assert.ok(expiry>=now+12*3600000&&expiry<=Date.now()+12*3600000);assert.equal(h.expiry(),0);
});
test('08H.5 canonical retained renewal observes R2 monthly read budget before provider access',async t=>{
 const h=await canonicalRenewalHarness(t),before=h.r2Calls.length;
 h.db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES('platform.storage.policy.v1',?,'platform','now')").run(JSON.stringify({r2ReadMonth:1}));
 const bucket=Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),1);
 h.db.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES('r2:read',?,?,1) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=1").run(bucket,32*86400000);
 assert.equal((await h.read('media',h.q)).status,404);assert.equal(h.r2Calls.length,before);assert.equal(h.expiry(),0);
});

test('08H.6 actual canonical renewal wins against stale shared-cache expiry sweep',async t=>{
 const h=await canonicalRenewalHarness(t),prepare=h.migrated.wrap.prepare;let renewal=0;
 const deleted=[],env={...h.env,PHOTO_R2_PILOT:'true',PHOTOS:{...h.env.PHOTOS,async delete(key){deleted.push(key);h.objects.delete(key);}}};
 h.migrated.wrap.prepare=sql=>{
  const p=prepare(sql);if(!sql.includes('ORDER BY expires_at LIMIT 100'))return p;
  return {bind(...args){const s=p.bind(...args);return {...s,async all(){
   const result=await s.all();if(result.results.length){assert.ok(await h.pub.gallery.readMedia(actor,h.q));renewal++;}return result;
  }};}};
 };
 await expireCache(env,false);
 assert.equal(renewal,1);assert.deepEqual(deleted,[]);assert.ok(h.expiry()>Date.now());assert.equal(h.rows().find(row=>row.kind==='viewer').state,'ready');
});
test('08H.6 actual shared cleanup claim wins against in-flight canonical renewal',async t=>{
 const h=await canonicalRenewalHarness(t),deleted=[],env={...h.env,PHOTO_R2_PILOT:'true',PHOTOS:{...h.env.PHOTOS,async delete(key){deleted.push(key);h.objects.delete(key);}}};
 h.state.afterRead=()=>expireCache(env,false);
 const viewer=h.rows().find(x=>x.kind==='viewer');
 assert.equal(await h.pub.gallery.readMedia(actor,h.q),null);
 assert.deepEqual(deleted,[viewer.object_key]);assert.equal(h.rows().find(x=>x.kind==='viewer'),undefined);
 assert.ok(h.rows().find(x=>x.kind==='thumbnail'));assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_photos').get().n,1);
});

const journalRow=h=>[...h.ns.stores.values()].flatMap(e=>[...e.data.values()])[0];
const publicationCount=h=>Object.fromEntries(['photo_v2_batches','photo_v2_photos','family_hub_posts','event_outbox'].map(n=>[n,h.db.prepare('SELECT count(*) n FROM '+n).get().n]));
const noPublication={photo_v2_batches:0,photo_v2_photos:0,family_hub_posts:0,event_outbox:0};
const onePublication={photo_v2_batches:1,photo_v2_photos:1,family_hub_posts:1,event_outbox:1};
test('08H.6.2 interrupted first publication cannot change post body before D1 exists',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'}),body='original synthetic moment';
 h.state.failDrive=true;assert.equal((await h.send(req,body)).status,503);assert.deepEqual(publicationCount(h),noPublication);
 assert.equal(h.creates.length,1);assert.ok(journalRow(h).publicationIntentHash);assert.ok(!JSON.stringify(journalRow(h)).includes(body));h.ns.restart();
 assert.equal((await h.send(req,'changed body')).status,409);assert.deepEqual(publicationCount(h),noPublication);
 assert.equal(h.creates.length,1);assert.equal(h.objects.size,0);
 const r=await h.send(req,body);assert.equal(r.status,200);const receipt=await r.json();
 assert.equal(h.db.prepare('SELECT body FROM family_hub_posts').get().body,body);assert.deepEqual(publicationCount(h),onePublication);
 assert.deepEqual(journalRow(h).publicationReceipt,{batchId:receipt.batchId,postId:receipt.postId,photoIds:receipt.photoIds});
});
test('08H.6.2 D1 commit response lost recovers one matching publication and outbox, no duplicate physical writes',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'}),batch=h.migrated.wrap.batch;let lose=true;
 h.migrated.wrap.batch=async stmts=>{const before=h.migrated.calls.publicationBatch,result=await batch(stmts);if(lose&&h.migrated.calls.publicationBatch>before){lose=false;throw Error('synthetic lost D1 commit response');}return result;};
 assert.equal((await h.send(req)).status,503);assert.deepEqual(publicationCount(h),onePublication);assert.equal(journalRow(h).publicationReceipt,undefined);
 h.ns.restart();assert.equal((await h.send(req,'changed')).status,409);
 const r=await h.send(req);assert.equal(r.status,200);const receipt=await r.json();assert.equal(receipt.reused,true);
 assert.deepEqual(publicationCount(h),onePublication);assert.equal(h.migrated.calls.publicationBatch,1);assert.equal(h.creates.length,2);assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,2);
 assert.equal(journalRow(h).publicationReceipt.batchId,receipt.batchId);
});
test('08H.6.2 lost DO receipt-confirm response retains committed checkpoint and exact retry',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'}),get=h.ns.get;let lose=true;
 h.ns.get=name=>{const stub=get(name);return {async fetch(url,opts){
  const response=await stub.fetch(url,opts);
  if(JSON.parse(opts.body).operation==='publication-confirm'&&lose){lose=false;assert.equal(response.status,200);throw Error('synthetic lost DO confirmation');}
  return response;
 }};};
 assert.equal((await h.send(req)).status,503);assert.deepEqual(publicationCount(h),onePublication);
 const previous=journalRow(h).publicationReceipt;assert.ok(previous);h.ns.restart();
 const r=await h.send(req);assert.equal(r.status,200);const receipt=await r.json();assert.equal(receipt.reused,true);
 assert.equal(receipt.batchId,previous.batchId);assert.deepEqual(journalRow(h).publicationReceipt,previous);assert.equal(h.migrated.calls.publicationBatch,1);
});
test('08H.6.2 lease expiry after commit prevents success acknowledgement until a fresh exact retry',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'}),batch=h.migrated.wrap.batch;let expire=true;
 h.migrated.wrap.batch=async stmts=>{const before=h.migrated.calls.publicationBatch,result=await batch(stmts);if(expire&&h.migrated.calls.publicationBatch>before){expire=false;h.ns.expire();}return result;};
 assert.equal((await h.send(req)).status,409);assert.deepEqual(publicationCount(h),onePublication);assert.equal(journalRow(h).publicationReceipt,undefined);
 h.ns.restart();const r=await h.send(req);assert.equal(r.status,200);assert.equal((await r.json()).reused,true);
 assert.equal(h.migrated.calls.publicationBatch,1);assert.ok(journalRow(h).publicationReceipt);
});
test('08H.6.2 D1 SQL deadline rejects batch when database clock passes lease deadline before first write',async t=>{
 const h=await providerBridge08H2(t),req=await input({destination:'living'});
 // Local-only SQLite clock fault at the exact transaction boundary.
 h.migrated.setBeforeBatch(()=>h.db.function('julianday',_=>2440587.5+(Date.now()+180000)/86400000));
 assert.equal((await h.send(req)).status,503);assert.deepEqual(publicationCount(h),noPublication);
 assert.equal(h.migrated.calls.publicationBatch,1);assert.equal(journalRow(h).publicationReceipt,undefined);
});
test('08H.6.2 deadline passing after post insert aborts atomic outbox/publication transaction',async t=>{
 const h=await providerBridge08H2(t);let inserted=false;
 h.migrated.setBeforeBatch(()=>{
  h.db.function('test_post_inserted',()=>{inserted=true;return 0;});
  h.db.function('julianday',_=>2440587.5+(Date.now()+(inserted?180000:0))/86400000);
  h.db.exec('CREATE TRIGGER test_lease_end AFTER INSERT ON family_hub_posts BEGIN SELECT test_post_inserted(); END');
 });
 assert.equal((await h.send(await input({destination:'living'}))).status,503);assert.equal(inserted,true);
 assert.deepEqual(publicationCount(h),noPublication);assert.equal(journalRow(h).publicationReceipt,undefined);
});
test('08H.6.2 invalid intent proof from internal journal is rejected before canonical D1 writes',async t=>{
 const h=await providerBridge08H2(t),get=h.ns.get;
 h.ns.get=name=>{const stub=get(name);return {async fetch(url,opts){
  const response=await stub.fetch(url,opts);
  if(JSON.parse(opts.body).operation==='publication-fence'&&response.ok){const r=await response.json();r.value.publicationIntentHash='0'.repeat(64);return Response.json(r);}
  return response;
 }};};
 const r=await h.send(await input({destination:'living'}));assert.equal(r.status,400);
 assert.deepEqual(publicationCount(h),noPublication);assert.equal(h.migrated.calls.publicationBatch,0);
});
test('08H.6.2 approved migration recovery guards still block a job involving either canonical family side',async t=>{
 const h=await providerBridge08H2(t);assert.equal((await h.send(await input({destination:'living'}))).status,200);
 const insert=h.db.prepare("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES(?,?,?,?,?,0,'now','now','now')");
 assert.throws(()=>insert.run('r1','i1','user1','family1','other'),/reconciliation required/);
 assert.throws(()=>insert.run('r2','i2','user1','other','family1'),/reconciliation required/);
 assert.equal(h.db.prepare('SELECT count(*) n FROM family_recovery_jobs').get().n,0);
 assert.deepEqual(publicationCount(h),onePublication);
});

// 08H.7.3 synthetic GPS archive: encode a minimal TIFF, then reuse the already
// approved EXIF restoration path for canonical archive metadata.
import {restorePhotoExif} from '../assets/js/v8/photo-exif.mjs';
import {createPhotoV2GeoReceipt,photoV2ArchiveGeoPoint} from '../worker/src/photo-v2-geo-receipt.mjs';
function geoArchive({le=true,latRef='N',lonRef='E',lat=[[16,1],[48,1],[123,100]],lon=[[96,1],[9,1],[432,100]],status='A',datum='WGS-84'}={}){
 const fields=[[1,2,Buffer.from(latRef+'\0')],[2,5,lat],[3,2,Buffer.from(lonRef+'\0')],[4,5,lon],[9,2,Buffer.from(status+'\0')],[18,2,Buffer.from(datum+'\0')]];
 const b=Buffer.alloc(8+18+6+12*fields.length+48+datum.length+1);
 const u16=(n,p)=>le?b.writeUInt16LE(n,p):b.writeUInt16BE(n,p),u32=(n,p)=>le?b.writeUInt32LE(n,p):b.writeUInt32BE(n,p);
 b.write(le?'II':'MM');u16(42,2);u32(8,4);u16(1,8);u16(0x8825,10);u16(4,12);u32(1,14);u32(26,18);
 u16(fields.length,26);
 let tail=26+6+12*fields.length;
 fields.forEach(([tag,type,value],i)=>{
  const p=28+i*12;u16(tag,p);u16(type,p+2);u32(type===5?value.length:value.length,p+4);
  if(type===5){u32(tail,p+8);for(const [n,d] of value){u32(n,tail);u32(d,tail+4);tail+=8;}}
  else if(value.length<=4)value.copy(b,p+8);
  else{u32(tail,p+8);value.copy(b,tail);tail+=value.length;}
 });
 const size=Buffer.alloc(2);size.writeUInt16BE(b.length+8);
 const src=Buffer.concat([JPEG.subarray(0,2),Buffer.from([255,225]),size,Buffer.from('Exif\0\0'),b,JPEG.subarray(2)]);
 return restorePhotoExif(src,JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true}).bytes;
}
async function geoInput(options={},archives=[geoArchive()]){
 const req=await input({...options,supplement:false});
 req.photos=archives.map((archive,i)=>({...req.photos[0],caption:'private '+i,archive:new Blob([archive],{type:'image/jpeg'})}));
 return req;
}
function geoReply(url,opts){
 assert.equal(url,'https://geo.fixture.test/resolve');
 assert.equal(opts.method,'POST');assert.equal(opts.redirect,'manual');
 const p=JSON.parse(opts.body);
 assert.deepEqual(Object.keys(p).sort(),['latitude','longitude']);
 const coordKey=p.latitude.toFixed(3)+','+p.longitude.toFixed(3);
 return Response.json({status:'resolved',location:{coordKey,displayName:'Yangon, Myanmar',datasetVersion:'1.0.0',source:'joyfulnest_geo'}});
}
test('08H.7.3 EXIF GPS uses both TIFF byte orders and hemispheres, rounds and rejects invalid status/ref/ranges/datum',()=>{
 assert.deepEqual(photoV2ArchiveGeoPoint(geoArchive()),{latitude:16.8,longitude:96.151,coordKey:'16.800,96.151'});
 assert.deepEqual(photoV2ArchiveGeoPoint(geoArchive({le:false,latRef:'S',lonRef:'W'})),{latitude:-16.8,longitude:-96.151,coordKey:'-16.800,-96.151'});
 for(const opts of [{latRef:'X'},{status:'V'},{datum:'OTHER'},{lat:[[90,1],[1,1],[0,1]]},{lon:[[96,1],[60,1],[0,1]]}]){
  assert.equal(photoV2ArchiveGeoPoint(geoArchive(opts)),null);
 }
 assert.equal(photoV2ArchiveGeoPoint(JPEG),null);assert.equal(photoV2ArchiveGeoPoint(new Uint8Array(4)),null);
});
test('08H.7.3 real Worker fixture receipt calls only Joyfulnest Geo after durable commit, dedupes rounded points and keeps GPS private',async t=>{
 let h,calls=0;
 h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:async(url,opts)=>{
  calls++;
  assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
  assert.ok([...h.ns.stores.values()].every(e=>e.data.get('reservation-v1').publicationReceipt&&e.data.get('reservation-v1').token===null));
  assert.deepEqual(JSON.parse(opts.body),{latitude:16.8,longitude:96.151});
  assert.equal(new Headers(opts.headers).get('Authorization'),'Bearer '+h.env.JN_GEO_SERVICE_TOKEN);
  return geoReply(url,opts);
 }});
 const req=await geoInput({destination:'living'},[geoArchive(),geoArchive({le:false})]);
 const res=await h.send(req),receipt=await res.json();assert.equal(res.status,200);assert.equal(calls,1);
 assert.deepEqual(receipt.geoPlaces,receipt.photoIds.map(photoId=>({photoId,placeName:'Yangon, Myanmar',source:'joyfulnest_geo'})));
 assert.equal(receipt.productionReady,false);assert.equal(receipt.published,true);
 assert.ok(!JSON.stringify(receipt).includes('latitude'));assert.ok(!JSON.stringify(receipt).includes('96.151'));
 assert.equal(h.db.prepare('SELECT body FROM family_hub_posts WHERE id=?').get(receipt.postId).body,'Moment');
 assert.equal(h.db.prepare("SELECT count(*) n FROM app_settings WHERE key LIKE 'memory_metadata:%'").get().n,0);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_photos').get().n,2);
 const page=await (await h.read('post',{postId:receipt.postId})).json();assert.ok(!JSON.stringify(page).includes('Yangon'));
 h.ns.restart();const retry=await (await h.send(req)).json();assert.equal(retry.reused,true);assert.equal(retry.geoPlaces,undefined);assert.equal(calls,1);
});
test('08H.7.3 direct Memory album local receipt uses Geo; original archive hash stays exact',async t=>{
 const h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:geoReply});
 const req=await geoInput(),res=await h.send(req,''),receipt=await res.json();assert.equal(res.status,200);assert.equal(receipt.geoPlaces.length,1);assert.equal(receipt.postId,null);
 const row=h.db.prepare('SELECT archive_sha256 FROM photo_v2_photos').get();
 assert.equal(row.archive_sha256,Buffer.from(await webcrypto.subtle.digest('SHA-256',await req.photos[0].archive.arrayBuffer())).toString('hex'));
});
test('08H.7.3 no GPS, disabled family opt-in or explicitly shared guest audience never sends a Geo request',async t=>{
 let calls=0;const fetcher=async(...args)=>{calls++;return geoReply(...args);};
 const off=await providerBridge08H2(t,{geoFetcher:fetcher});
 assert.equal((await off.send(await geoInput(), '')).status,200);
 const h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:fetcher,share:true});
 assert.equal((await h.send(await input({requestId:'nogps'}),'')).status,200);
 const shared=await h.send(await geoInput({destination:'living',audience:'guests',requestId:'shared'}));
 assert.equal(shared.status,200);assert.equal((await shared.json()).geoPlaces,undefined);assert.equal(calls,0);
});
test('08H.7.3 global Geo policy disabled or provider error preserves successful publication',async t=>{
 let calls=0;const h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:async()=>{calls++;return new Response('',{status:503});}});
 h.db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES('platform.storage.policy.v1','{\"geoEnabled\":0}','platform',NULL,'now') ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json").run();
 let res=await h.send(await geoInput(), '');assert.equal(res.status,200);assert.equal((await res.json()).geoPlaces,undefined);assert.equal(calls,0);
 h.db.prepare("UPDATE app_settings SET value_json='{\"geoEnabled\":1}' WHERE key='platform.storage.policy.v1'").run();
 res=await h.send(await geoInput({requestId:'geo2'},[geoArchive({le:false})]),'');
 assert.equal(res.status,200);assert.equal((await res.json()).geoPlaces,undefined);assert.equal(calls,1);
});
test('08H.7.3 lost Drive response or invalid publication never invokes Geo; exact retry after commit works',async t=>{
 let calls=0;const h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:async(...args)=>{calls++;return geoReply(...args);}});
 const req=await geoInput();h.state.failDrive=true;
 assert.equal((await h.send(req,'')).status,503);assert.equal(calls,0);assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,0);
 h.ns.restart();const r=await h.send(req,'');assert.equal(r.status,200);assert.equal((await r.json()).geoPlaces.length,1);assert.equal(calls,1);
});
test('08H.7.3 session revoked or family opt-in withdrawn during lookup suppresses location, not successful receipt',async t=>{
 let h;h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:async(url,opts)=>{
  h.db.exec("DELETE FROM sessions WHERE id='s-parent'");return geoReply(url,opts);
 }});
 const res=await h.send(await geoInput(),'');assert.equal(res.status,200);assert.equal((await res.json()).geoPlaces,undefined);assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
 let h2;h2=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:async(url,opts)=>{
  h2.db.exec("UPDATE app_settings SET value_json='false' WHERE key='feature:memory_place_lookup:family1'");return geoReply(url,opts);
 }});
 const r=await h2.send(await geoInput(),'');assert.equal(r.status,200);assert.equal((await r.json()).geoPlaces,undefined);
});
test('08H.7.3 optional enrichment default off; explicit deadline abort does not undo publication',async t=>{
 assert.throws(()=>createPhotoV2GeoReceipt(),/disabled/);
 const h=await providerBridge08H2(t),req=await geoInput(),res=await h.send(req,'');
 assert.equal(res.status,200);const p=await res.json();assert.equal(p.geoPlaces,undefined);
 h.env.JN_GEO_SERVICE_URL='https://geo.fixture.test/resolve';h.env.JN_GEO_SERVICE_TOKEN='x'.repeat(48);
 for(const key of ['feature:memory_intelligence:family1','feature:memory_place_lookup:family1'])h.db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,'true','family','family1','now')").run(key);
 let aborted=false,calls=0;
 const geo=createPhotoV2GeoReceipt({enabled:true,env:h.env,familyId:'family1',budgetMs:150,geoFetcher:async(url,{signal})=>{calls++;return new Promise((resolve,reject)=>signal.addEventListener('abort',()=>{aborted=true;reject(Error('timeout'));},{once:true}));}});
 const result=await geo.enrich(actor,req,{state:'sealed',publication:p});assert.deepEqual(result,[]);assert.equal(calls,1);assert.equal(aborted,true);
 assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
});
test('08H.7.3 browser accepts only scoped optional coarse labels and drops malformed enrichment without failing receipt',async()=>{
 const req=await geoInput(),receipt={published:true,productionReady:false,batchId:'batch1',postId:null,photoIds:['p1'],geoPlaces:[{photoId:'p1',placeName:'Yangon, Myanmar',source:'joyfulnest_geo',latitude:16.8}]};
 const client=createLocalPhotoGalleryClient({enabled:true,origin,identity:()=> 'user',request:async()=>Response.json(receipt)});
 assert.deepEqual((await client.publish(req)).geoPlaces,[{photoId:'p1',placeName:'Yangon, Myanmar',source:'joyfulnest_geo'}]);
 receipt.geoPlaces[0].photoId='other';assert.equal((await client.publish(req)).geoPlaces,undefined);
 receipt.geoPlaces[0].photoId='p1';receipt.geoPlaces[0].source='geoapify';assert.equal((await client.publish(req)).geoPlaces,undefined);
});
test('08H.7.3 committed receipt rejects changed archive bytes, foreign identity and fabricated photo ID before outbound lookup',async t=>{
 const h=await providerBridge08H2(t),req=await geoInput(),p=await (await h.send(req,'')).json();
 h.env.JN_GEO_SERVICE_URL='https://geo.fixture.test/resolve';h.env.JN_GEO_SERVICE_TOKEN='x'.repeat(48);
 for(const key of ['feature:memory_intelligence:family1','feature:memory_place_lookup:family1'])h.db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,'true','family','family1','now')").run(key);
 let calls=0;const geo=createPhotoV2GeoReceipt({enabled:true,env:h.env,familyId:'family1',geoFetcher:async(...args)=>{calls++;return geoReply(...args);}});
 const proof={state:'sealed',publication:p};
 assert.deepEqual(await geo.enrich({...actor,family_id:'other'},req,proof),[]);
 assert.deepEqual(await geo.enrich({...actor,session_id:'foreign'},req,proof),[]);
 assert.deepEqual(await geo.enrich(actor,req,{...proof,publication:{...p,photoIds:['fabricated']}}),[]);
 const changed=await geoInput({},[geoArchive({le:false})]);
 assert.deepEqual(await geo.enrich(actor,changed,proof),[]);assert.equal(calls,0);
});
test('08H.7.3 wrong Geo source, dataset or coordinate response cannot supply a place label',async t=>{
 let calls=0;
 const h=await providerBridge08H2(t,{geoOptIn:true,geoFetcher:async(url,opts)=>{
  const payload=await geoReply(url,opts).json();calls++;
  if(calls===1)payload.location.source='geoapify';
  if(calls===2)payload.location.datasetVersion='0.9.0';
  if(calls===3)payload.location.coordKey='foreign';
  return Response.json(payload);
 }});
 for(const [i,archive] of [geoArchive(),geoArchive({le:false}),geoArchive({latRef:'S'})].entries()){
  const res=await h.send(await geoInput({requestId:'wronggeo'+i},[archive]),'');assert.equal(res.status,200);assert.equal((await res.json()).geoPlaces,undefined);
 }
 assert.equal(calls,3);assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,3);
});

// 08H.8.8.3B: production-shaped bridge, all services remain synthetic.
import {handleProductionPhotoV2,photoV2ModerationJpeg,PHOTO_V2_PRODUCTION_ORIGIN as productionOrigin} from '../worker/src/photo-v2-production-bridge.mjs';
function productionRequest(action,{body,origin=productionOrigin,params,host=productionOrigin,token}={}){
 return new Request(host+base+action+(params?'?'+new URLSearchParams(params):''),{
  method:body?'POST':'GET',headers:{...(origin===null?{}:{Origin:origin}),...(token?{cookie:'jn_session='+token}:{})},...(body?{body}:{})
 });
}
async function productionHarness(t,opts={}){
 const h=await providerBridge08H2(t,opts);
 Object.assign(h.env,{APP_ORIGIN:productionOrigin,PHOTO_V2_EARLY_ACCESS:'true',PHOTO_V2_FAMILY_ID:'family1',
  PHOTO_V2_WRITES_ENABLED:'true',PHOTO_V2_UI_ENABLED:'true',PHOTO_V2_JOURNAL:h.ns,TOKEN_ENCRYPTION_KEY:'synthetic',GOOGLE_CLIENT_ID:'synthetic',GOOGLE_CLIENT_SECRET:'synthetic',
  OPENAI_API_KEY:'synthetic-openai-key'});
 const moderation=[];
 const deps={getSession:async()=>actor,decrypt:async()=> 'fixture-refresh',
  oauthFetcher:async()=>Response.json({access_token:'fixture-token',expires_in:3600}),
  driveRuntime:{fetcher:h.fetcher},approveArchive:async(bytes,mime)=>{moderation.push({bytes,mime});return true;}};
 const invoke=(request,overrides={})=>handleProductionPhotoV2(request,h.env,{...deps,...overrides});
 const send=async(req,body='Moment',overrides={})=>invoke(productionRequest('publish',{body:encodePhotoPublicationWireV2(req,body)}),overrides);
 const read=(action,params,overrides={})=>invoke(productionRequest(action,{params}),overrides);
 return {...h,invoke,send,read,moderation,deps};
}
test('08H883B actual Worker default off and malformed family fail before D1; health unchanged',async()=>{
 const db={prepare(){throw Error('must not touch D1');}};
 const env={APP_ORIGIN:productionOrigin,DB:db};
 for(const cfg of [{},{PHOTO_V2_EARLY_ACCESS:true,PHOTO_V2_FAMILY_ID:'family1'},{PHOTO_V2_EARLY_ACCESS:'true',PHOTO_V2_FAMILY_ID:'bad family'}]){
  const r=await worker.fetch(productionRequest('capability'),{...env,...cfg},{});
  assert.equal(r.status,404);
 }
 assert.equal((await worker.fetch(new Request(productionOrigin+'/api/health'),env,{})).status,200);
});
test('08H883B wrong host, wrong origin, anonymous, other family and guests cannot reach providers',async t=>{
 const h=await productionHarness(t);
 assert.equal((await h.invoke(productionRequest('capability',{host:'https://other.example'}))).status,404);
 assert.equal((await h.invoke(productionRequest('capability',{origin:'https://other.example'}))).status,403);
 assert.equal((await h.read('capability',null,{getSession:async()=>null})).status,401);
 for(const s of [{...actor,family_id:'other'},{...actor,role:'guest'}]){
  assert.equal((await h.read('capability',null,{getSession:async()=>s})).status,403);
  assert.equal((await h.send(await input({destination:'living'}),'Moment',{getSession:async()=>s})).status,403);
 }
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);assert.equal(h.moderation.length,0);
});
test('08H883B actual Worker authenticated capability; no journal, moderation, Drive or R2 operations',async t=>{
 const h=await productionHarness(t);
 const r=await worker.fetch(productionRequest('capability',{token:'c'.repeat(64)}),h.env,{});
 assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{earlyAccess:true,reads:true,writesConfigured:true,productionReady:false});
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H883B missing binding blocks publication; capability is not a release approval',async t=>{
 const h=await productionHarness(t);delete h.env.PHOTO_V2_JOURNAL;
 const r=await h.read('capability');assert.equal(r.status,200);assert.equal((await r.json()).writesConfigured,false);
 assert.equal((await h.send(await input({destination:'living'}))).status,503);
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H883B current session revocation stops before provider operations',async t=>{
 const h=await productionHarness(t);
 h.db.exec("DELETE FROM sessions WHERE id='s-parent'");
 assert.equal((await h.send(await input({destination:'living'}))).status,403);
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H883B guest audience refused before Drive, journal and AI',async t=>{
 const h=await productionHarness(t,{share:true});
 assert.equal((await h.send(await input({destination:'living',audience:'guests'}))).status,403);
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);assert.equal(h.moderation.length,0);
});
test('08H883B private moderation copy excludes EXIF and opaque trailing data, preserves source',()=>{
 const raw=Buffer.concat([JPEG,JPEG]),saved=Buffer.from(raw);
 const cleaned=photoV2ModerationJpeg(raw,'image/jpeg');
 assert.deepEqual(raw,saved);
 assert.deepEqual(cleaned,cleanMetadataFreeDisplayJpeg(JPEG,{width:32,height:24}).bytes);
 assert.throws(()=>photoV2ModerationJpeg(raw,'image/webp'));
});
test('08H883B real canonical publication, exact retry, cache read, writes-off keeps existing reads',async t=>{
 const h=await productionHarness(t),req=await input({destination:'living'});
 const r=await h.send(req);assert.equal(r.status,200);const p=await r.json();
 assert.equal(p.earlyAccess,true);assert.equal(p.productionReady,false);assert.equal(p.published,true);
 assert.equal(h.moderation.length,1);assert.equal(h.moderation[0].mime,'image/jpeg');
 assert.deepEqual(h.moderation[0].bytes,cleanMetadataFreeDisplayJpeg(JPEG,{width:32,height:24}).bytes);
 const counts=[h.creates.length,h.r2Calls.filter(x=>x[0]==='put').length];
 const retry=await h.send(req);assert.equal(retry.status,200);assert.equal((await retry.json()).batchId,p.batchId);
 assert.deepEqual([h.creates.length,h.r2Calls.filter(x=>x[0]==='put').length],counts);
 h.env.PHOTO_V2_WRITES_ENABLED='false';
 assert.equal((await h.send(req)).status,404);
 const post=await h.read('post',{postId:p.postId});assert.equal(post.status,200);
 assert.equal((await post.json()).photos[0].photoId,p.photoIds[0]);
 const media=await h.read('media',{scope:'post',scopeId:p.postId,photoId:p.photoIds[0],kind:'viewer'});
 assert.equal(media.status,200);assert.equal(media.headers.get('cache-control'),'private, no-store');
 assert.match(media.headers.get('content-type'),/^image\//);
});
test('08H883B moderation denial never publishes or creates provider assets',async t=>{
 const h=await productionHarness(t);
 const r=await h.send(await input({destination:'living'}),'Moment',{approveArchive:async()=>false});
 assert.equal(r.status,503);assert.equal(h.creates.length,0);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,0);
 assert.equal(h.db.prepare('SELECT count(*) AS n FROM photo_v2_batches').get().n,0);
});
test('08H883B real recovery job on either family side denies before registry or provider operations',async t=>{
 const h=harness(t,{canonical:true});await h.migrated.verify();
 Object.assign(h.env,{APP_ORIGIN:productionOrigin,PHOTO_V2_EARLY_ACCESS:'true',PHOTO_V2_FAMILY_ID:'family1',PHOTO_V2_WRITES_ENABLED:'true'});
 const insert=h.db.prepare("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES(?,?,?,?,?,0,'now','now','now')");
 for(const [from,to] of [['family1','other'],['other','family1']]){
  insert.run('r','i','user1',from,to);
  const r=await handleProductionPhotoV2(productionRequest('capability'),h.env,{getSession:async()=>actor});
  assert.equal(r.status,403);
  h.db.exec("DELETE FROM family_recovery_jobs WHERE id='r'");
 }
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H883B schema drift and member permission restriction fail closed',async t=>{
 const h=await productionHarness(t);
 h.db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(? ,? ,'platform',NULL,'now')").run('auth.permissions.family1.user1','{"denied":["hubPost"]}');
 assert.equal((await h.send(await input({destination:'living'}))).status,403);
 assert.equal(h.driveCalls.length,0);assert.equal(h.moderation.length,0);
 h.db.exec("DROP TRIGGER photo_v2_private_ready");
 assert.equal((await h.read('capability')).status,503);
 assert.equal((await h.send(await input({destination:'living'}))).status,503);
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H883B direct Memory publication preserves exact album pin, no feed post',async t=>{
 const h=await productionHarness(t);
 const r=await h.send(await input(),'');assert.equal(r.status,200);const p=await r.json();assert.equal(p.postId,null);
 const page=await h.read('album',{albumId:'album1'});assert.equal(page.status,200);
 assert.equal((await page.json()).photos[0].photoId,p.photoIds[0]);
 const b=h.db.prepare('SELECT drive_account_id,archive_folder_id,private_folder_id FROM photo_v2_batches').get();
 assert.equal(b.drive_account_id,null);assert.equal(b.archive_folder_id,'album-folder');assert.equal(b.private_folder_id,'private-folder');
});
test('08H883B save from Living Room uses canonical album reference, no provider copy, disabled writes deny save',async t=>{
 const h=await productionHarness(t),p=await (await h.send(await input({destination:'living'}))).json();
 const payload={postId:p.postId,albumId:'album1',photoIds:p.photoIds};
 const save=()=>h.invoke(new Request(productionOrigin+base+'save',{method:'POST',headers:{Origin:productionOrigin,'content-type':'application/json'},body:JSON.stringify(payload)}));
 const before=[h.driveCalls.length,h.r2Calls.length];
 const r=await save();assert.equal(r.status,200);assert.equal((await r.json()).added,1);
 assert.deepEqual([h.driveCalls.length,h.r2Calls.length],before);
 h.env.PHOTO_V2_WRITES_ENABLED='false';assert.equal((await save()).status,404);
 const page=await h.read('album',{albumId:'album1'});assert.equal(page.status,200);
 assert.equal((await page.json()).photos[0].photoId,p.photoIds[0]);
});
test('08H883B opted-in Geo receipt uses only configured service after canonical commit; moderation copy has no GPS',async t=>{
 let geoCalls=0;
 const h=await productionHarness(t,{geoOptIn:true,geoFetcher:geoReply});
 const r=await h.send(await geoInput({destination:'living'}),'Moment',{geoFetcher:async(url,opts)=>{
  geoCalls++;assert.equal(h.db.prepare('SELECT count(*) n FROM photo_v2_batches').get().n,1);
  return geoReply(url,opts);
 }});
 assert.equal(r.status,200);const p=await r.json();assert.equal(geoCalls,1);
 assert.deepEqual(p.geoPlaces,[{photoId:p.photoIds[0],placeName:'Yangon, Myanmar',source:'joyfulnest_geo'}]);
 assert.equal(photoV2ArchiveGeoPoint(h.moderation[0].bytes),null);
 assert.ok(!JSON.stringify(p).includes('latitude'));
});

// 08H885 native production UI capability and feed DTO. Synthetic only.
import {attachPhotoV2Feed} from '../worker/src/photo-v2-gallery.mjs';
test('08H885 UI capability default off before provider and separately gated from backend readiness',async t=>{
 const h=await productionHarness(t);h.env.PHOTO_V2_UI_ENABLED='false';
 const r=await h.read('ui-capability');assert.equal(r.status,404);
 assert.equal((await h.send(await input({destination:'living'}))).status,404);
 h.env.PHOTO_V2_UI_ENABLED='true';
 const enabled=await h.read('ui-capability',{albumId:'album1'});assert.equal(enabled.status,200);
 assert.deepEqual(await enabled.json(),{earlyAccess:true,reads:true,livingUpload:true,memoryUpload:true,save:true,productionReady:false});
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H885 UI capability reads remain available while provisioning/writes disabled; invalid album or guest denied',async t=>{
 const h=await productionHarness(t);h.env.PHOTO_V2_UI_ENABLED='true';h.env.PHOTO_V2_WRITES_ENABLED='false';h.env.PHOTO_V2_PROVISIONING_ENABLED='true';
 const r=await h.read('ui-capability',{albumId:'album1'});assert.equal(r.status,200);
 assert.deepEqual(await r.json(),{earlyAccess:true,reads:true,livingUpload:false,memoryUpload:false,save:false,productionReady:false});
 assert.equal((await h.read('ui-capability',{albumId:'bad album'})).status,404);
 assert.equal((await h.read('ui-capability',null,{getSession:async()=>({...actor,role:'guest'})})).status,403);
 assert.equal(h.driveCalls.length,0);
});
test('08H885 readiness respects exact active account and album pin and parent restrictions',async t=>{
 const h=await productionHarness(t);h.env.PHOTO_V2_UI_ENABLED='true';
 h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");
 let r=await (await h.read('ui-capability',{albumId:'album1'})).json();
 assert.equal(r.livingUpload,false);assert.equal(r.memoryUpload,true);
 h.db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,?,'platform',NULL,'now')").run('auth.permissions.family1.user1','{"denied":["memoryUpload"]}');
 r=await (await h.read('ui-capability',{albumId:'album1'})).json();
 assert.equal(r.livingUpload,false);assert.equal(r.memoryUpload,false);assert.equal(r.save,false);
 assert.equal(h.driveCalls.length,0);assert.equal(h.r2Calls.length,0);
});
test('08H885 actual native Worker feed returns canonical photo DTO alongside unchanged legacy post',async t=>{
 const h=await productionHarness(t),r=await h.send(await input({destination:'living'})),p=await r.json();
 assert.equal(r.status,200);
 h.db.exec("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,updated_at) VALUES('legacy-post','family1','user1','Legacy','family','2020','2020')");
 const req=()=>new Request(productionOrigin+'/api/family/hub/posts',{headers:{cookie:'jn_session='+'c'.repeat(64)}});
 h.env.PHOTO_V2_UI_ENABLED='false';const off=await (await worker.fetch(req(),h.env,{})).json();assert.ok(!off.posts.find(x=>x.id===p.postId).photos);
 h.env.PHOTO_V2_UI_ENABLED='true';
 const live=await worker.fetch(req(),h.env,{});assert.equal(live.status,200);const feed=await live.json(),post=feed.posts.find(x=>x.id===p.postId);
 assert.equal(post.photoVersion,2);assert.equal(post.audience,'family');assert.deepEqual(post.photos,[{photoId:p.photoIds[0],position:0,caption:'photo',version:2}]);
 assert.deepEqual(feed.posts.find(x=>x.id==='legacy-post'),off.posts.find(x=>x.id==='legacy-post'));
 assert.ok(!JSON.stringify(post).includes('private-folder'));assert.ok(!JSON.stringify(post).includes('sha256'));
});
test('08H885 feed projection hides V2 from guest and invalidated session, never strips legacy DTO',async t=>{
 const h=await productionHarness(t),p=await (await h.send(await input({destination:'living'}))).json();
 const legacy={id:'legacy',photos:[{photoId:'legacy-photo',caption:'old'}]},posts=[{id:p.postId,photos:[{photoId:'bogus'}]},legacy];
 const projected=await attachPhotoV2Feed(h.env.DB,actor,posts);assert.equal(projected[0].photos[0].photoId,p.photoIds[0]);assert.deepEqual(projected[1],legacy);
 assert.deepEqual(await attachPhotoV2Feed(h.env.DB,{...actor,role:'guest'},posts),[legacy]);
 h.db.exec("DELETE FROM sessions WHERE id='s-parent'");
 assert.deepEqual(await attachPhotoV2Feed(h.env.DB,actor,posts),[legacy]);
});
import {photoV2AlbumCounts} from '../worker/src/photo-v2-gallery.mjs';
test('08H885 native album counts include direct Memory plus saved Living reference, without legacy media aliases',async t=>{
 const h=await productionHarness(t),first=await h.send(await input(),'');assert.equal(first.status,200);
 const living=await h.send(await geoInput({destination:'living',requestId:'other-request'}));assert.equal(living.status,200);const p=await living.json();
 let c=await photoV2AlbumCounts(h.env.DB,actor,['album1']);assert.equal(c.get('album1'),1);
 const save=await h.invoke(new Request(productionOrigin+base+'save',{method:'POST',headers:{Origin:productionOrigin,'content-type':'application/json'},body:JSON.stringify({postId:p.postId,albumId:'album1',photoIds:p.photoIds})}));assert.equal(save.status,200);
 c=await photoV2AlbumCounts(h.env.DB,actor,['album1']);assert.equal(c.get('album1'),2);
 assert.equal(await photoV2AlbumCounts(h.env.DB,{...actor,role:'guest'},['album1']),null);
 h.env.PHOTO_V2_UI_ENABLED='true';
 const r=await worker.fetch(new Request(productionOrigin+'/api/memory-albums',{headers:{cookie:'jn_session='+'c'.repeat(64)}}),h.env,{});
 assert.equal(r.status,200);assert.equal((await r.json()).albums.find(a=>a.id==='album1').photoV2Count,2);
});


// 7M.66B.5 structured moderation rejection
for(const [label,provider,reason] of [
 ['sexual content',async()=>({
  approved:false,status:'blocked',reason:'sexual-content'
 }),'sexual-content'],

 ['graphic violence',async()=>({
  approved:false,status:'blocked',reason:'graphic-violence'
 }),'graphic-violence'],

 ['child protection',async()=>({
  approved:false,status:'blocked',reason:'child-protection'
 }),'child-protection'],

 ['uncertain content',async()=>({
  approved:false,status:'review',reason:'uncertain-content'
 }),'uncertain-content'],

 ['unknown provider reason',async()=>({
  approved:false,status:'hold',reason:'private-provider-detail'
 }),'moderation-unavailable'],

 ['provider exception',async()=>{
  throw Error('private-provider-error');
 },'moderation-unavailable'],

 ['legacy Boolean denial',async()=>false,'uncertain-content']
]){
 test('7M.66B.5 '+label,async t=>{
  const h=await productionHarness(t);

  const response=await h.send(
   await input({destination:'living'}),
   'Moment',
   {approveArchive:provider}
  );

  const outcome=reason==='moderation-unavailable'?'unavailable':['uncertain-content','child-protection-review'].includes(reason)?'review':'blocked';
  assert.equal(response.status,outcome==='blocked'?422:503);

  const body=await response.json();

  assert.equal(body.code,outcome==='blocked'?'photo-moderation-rejected':outcome==='review'?'photo-owner-review-unavailable':'photo-moderation-unavailable');
  assert.equal(body.moderationStatus,outcome);
  assert.equal(body.photoIndex,0);
  assert.equal(body.reason,reason);

  assert.equal(
   JSON.stringify(body).includes('private-provider'),
   false
  );

  assert.equal(h.creates.length,0);
  assert.equal(
   h.r2Calls.filter(x=>x[0]==='put').length,0
  );

  assert.equal(
   h.db.prepare(
    'SELECT count(*) AS n FROM photo_v2_batches'
   ).get().n,0
  );
 });
}


// 7M.66F.5 multi-photo moderation rejection
for(const rejectIndex of [1,2]){
 test('7M.66F.5 rejection index '+rejectIndex,async t=>{
  const h=await productionHarness(t);

  const req=await input({
   destination:'living',
   supplement:false
  });

  assert.equal(JPEG[0],0xff);
  assert.equal(JPEG[1],0xd8);

  const original=req.photos[0];

  req.photos=Array.from({length:3},(_,i)=>{
   // Valid JPEG comment segment; synthetic fixture only.
   const comment=Buffer.from([
    0xff,0xfe,0x00,0x03,0x41+i
   ]);

   const archive=Buffer.concat([
    JPEG.subarray(0,2),
    comment,
    JPEG.subarray(2)
   ]);

   return {
    ...original,
    archive:new Blob([archive],{type:'image/jpeg'}),
    supplement:null,
    caption:'Photo '+(i+1)
   };
  });

  let calls=0;

  const response=await h.send(
   req,
   'Multi-photo moderation fixture',
   {
    approveArchive:async()=>{
     const index=calls++;
     return index===rejectIndex?
      {
       approved:false,
       status:'blocked',
       reason:'graphic-violence'
      }:
      {
       approved:true,
       status:'approved'
      };
    }
   }
  );

  const body=await response.json();

  assert.equal(response.status,422,JSON.stringify(body));
  assert.equal(body.code,'photo-moderation-rejected');
  assert.equal(body.photoIndex,rejectIndex);
  assert.equal(body.reason,'graphic-violence');

  assert.equal(calls,rejectIndex+1);
  assert.equal(h.creates.length,0);
  assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,0);

  assert.equal(
   h.db.prepare(
    'SELECT count(*) AS n FROM photo_v2_batches'
   ).get().n,
   0
  );
 });
}

// 7M.67C.6 backend safe unlock

test('7M.67C.6 confirmed retirement permits draft unlock',async t=>{
 const h=await productionHarness(t);
 const req=await input({destination:'living'});

 const response=await h.send(req,'Moment',{
  approveArchive:async()=>({
   approved:false,
   status:'blocked',
   reason:'graphic-violence'
  })
 });

 assert.equal(response.status,422);
 const body=await response.json();

 assert.equal(body.code,'photo-moderation-rejected');
 assert.equal(body.photoIndex,0);
 assert.equal(body.draftUnlockAllowed,true);
 assert.equal(h.creates.length,0);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,0);

 const rows=[...h.ns.stores.values()]
  .flatMap(e=>[...e.data.values()]);

 assert.equal(rows.filter(r=>r.rejected===true).length,1);

 assert.equal(
  h.db.prepare('SELECT count(*) AS n FROM photo_v2_batches').get().n,
  0
 );
});

test('7M.67C.6 retired request cannot publish even after moderation passes',async t=>{
 const h=await productionHarness(t);
 const req=await input({destination:'living'});

 const rejected=await h.send(req,'Moment',{
  approveArchive:async()=>false
 });

 assert.equal(rejected.status,503);
 const rejection=await rejected.json();assert.equal(rejection.draftUnlockAllowed,true);assert.equal(rejection.moderationStatus,'review');

 const retry=await h.send(req,'Moment',{
  approveArchive:async()=>true
 });

 assert.ok(retry.status>=400);
 assert.equal(h.creates.length,0);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,0);

 assert.equal(
  h.db.prepare('SELECT count(*) AS n FROM photo_v2_batches').get().n,
  0
 );
});

for(const mode of ['false','invalid','unavailable']){
 test('7M.67C.6 retirement '+mode+' keeps draft locked',async t=>{
  const h=await productionHarness(t);
  const ns=h.ns;

  h.env.PHOTO_V2_JOURNAL={
   idFromName:name=>ns.idFromName(name),
   get(name){
    const stub=ns.get(name);

    return {
     async fetch(url,options){
      const data=JSON.parse(options.body);

      if(data.operation==='reject-unstarted'){
       if(mode==='unavailable'){
        throw Error('fixture-journal-unavailable');
       }

       return Response.json({
        ok:true,
        value:mode==='false'?false:'true'
       });
      }

      return stub.fetch(url,options);
     }
    };
   }
  };

  const response=await h.send(
   await input({destination:'living'}),
   'Moment',
   {approveArchive:async()=>false}
  );

  assert.equal(response.status,503);
  const body=await response.json();

  assert.equal(body.code,'photo-owner-review-unavailable');
  assert.equal(body.moderationStatus,'review');
  assert.equal(body.draftUnlockAllowed,false);
  assert.equal(h.creates.length,0);
  assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,0);

  assert.equal(
   h.db.prepare('SELECT count(*) AS n FROM photo_v2_batches').get().n,
   0
  );
 });
}

// 7M.67C.7 existing transaction protection

test('7M.67C.7 published request cannot grant draft unlock',async t=>{
 const h=await productionHarness(t);
 const req=await input({destination:'living'});

 const first=await h.send(req,'Moment',{
  approveArchive:async()=>true
 });

 assert.ok(first.ok,'Initial publication must succeed');

 const creates=h.creates.length;
 const puts=h.r2Calls.filter(x=>x[0]==='put').length;
 const batches=h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n;

 assert.equal(batches,1);

 const retry=await h.send(req,'Moment',{
  approveArchive:async()=>false
 });

 const body=await retry.json();

 assert.notEqual(body.draftUnlockAllowed,true);

 assert.equal(h.creates.length,creates);
 assert.equal(
  h.r2Calls.filter(x=>x[0]==='put').length,
  puts
 );
 assert.equal(
  h.db.prepare('SELECT count(*) AS n FROM photo_v2_batches').get().n,
  batches
 );
});


test('7M.67F.16 lost rejection response recovers exact request',async t=>{
 const h=await productionHarness(t);
 const req=await input({
  destination:'living',
  audience:'family',
  supplement:false
 });

 let calls=0;

 const overrides={
  approveArchive:async()=>{
   calls++;
   return {
    approved:false,
    status:'blocked',
    reason:'graphic-violence'
   };
  }
 };

 const first=await h.send(req,'Recovery fixture',overrides);
 assert.equal(first.status,422);

 // Simulate response loss: do not consume the first body.
 const retry=await h.send(req,'Recovery fixture',overrides);
 assert.equal(retry.status,422);

 const recovered=await retry.json();

 assert.equal(recovered.code,'photo-moderation-rejected');
 assert.equal(recovered.photoIndex,0);
 assert.equal(recovered.reason,'graphic-violence');
 assert.equal(recovered.draftUnlockAllowed,true);
 assert.equal(calls,1,'Retry must not repeat moderation');

 const changed=await h.send(req,'Changed body',overrides);
 assert.notEqual(changed.status,200);
 const denied=await changed.json();
 assert.notEqual(denied.draftUnlockAllowed,true);
 assert.equal(calls,1);

 const changedCaption={
  ...req,
  photos:req.photos.map(p=>({...p,caption:'Changed caption'}))
 };

 const altered=await h.send(
  changedCaption,'Recovery fixture',overrides
 );
 assert.notEqual(altered.status,200);
 assert.notEqual((await altered.json()).draftUnlockAllowed,true);
 assert.equal(calls,1);
});

test('7M.67F.17 review and unavailable rejections retire the exact request without unsafe relabeling',async t=>{
 for(const [status,reason,httpStatus,code] of [
  ['review','child-protection-review',503,'photo-owner-review-unavailable'],
  ['unavailable','moderation-unavailable',503,'photo-moderation-unavailable']
 ]){
  const h=await productionHarness(t);
  const req=await input({destination:'living',audience:'family',supplement:false});
  let calls=0;
  const overrides={approveArchive:async()=>{calls++;return {approved:false,status,reason};}};
  const first=await h.send(req,'Recovery fixture',overrides);
  assert.equal(first.status,httpStatus);
  const retry=await h.send(req,'Recovery fixture',overrides);
  assert.equal(retry.status,httpStatus);
  const body=await retry.json();
  assert.equal(body.code,code);assert.equal(body.reason,reason);
  assert.equal(body.moderationStatus,status);assert.equal(body.draftUnlockAllowed,true);
  assert.equal(calls,1,'durable rejection retry must not repeat moderation');
 }
});

test('MOD-003D enabled review storage failure prevents publication',async t=>{
 const h=await productionHarness(t);
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 let reviewReads=0;

 const original=h.env.PHOTOS;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(String(key).startsWith('private-owner-review/')){
    reviewReads++;
    throw Error('synthetic review storage failure');
   }
   return original.get(key,...args);
  }
 };

 const req=await input({destination:'living'});
 const response=await h.send(req,'Review storage failure',{
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 });

 assert.equal(response.status,503);

 const body=await response.json();

 assert.equal(body.code,'photo-owner-review-unavailable');
 assert.notEqual(body.ownerReviewPending,true);
 assert.equal(reviewReads,1);
 assert.equal(h.creates.length,0);
 assert.equal(h.r2Calls.filter(x=>x[0]==='put').length,0);
 assert.equal(
  h.db.prepare('SELECT count(*) AS n FROM photo_v2_batches').get().n,
  0
 );

 {
  const intents=h.db.prepare(
   'SELECT * FROM owner_review_staging_intents'
  ).all();

  assert.equal(intents.length,1);

  const intent=intents[0];

  assert.equal(intent.state,'writing');
  assert.equal(intent.writer_token,null);
  assert.equal(intent.writer_started_at,null);
  assert.equal(intent.family_id,'family1');
  assert.equal(intent.requester_user_id,'user1');
  assert.match(intent.identity_hash,/^[a-f0-9]{64}$/);

  const reviews=h.db.prepare(
   'SELECT * FROM owner_review_requests'
  ).all();

  assert.equal(reviews.length,0);

  if(reviews.length===1){
   assert.equal(intent.request_id,reviews[0].request_id);
   assert.equal(intent.archive_sha256,reviews[0].archive_sha256);
   assert.equal(intent.archive_bytes,reviews[0].archive_bytes);
  }
 }

});

test('MOD-003D verified staging creates durable pending review',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 // MOD-005D: pending review survives safe verdict and disabled feature.
 const safe={approveArchive:async()=>({approved:true,status:'approved'})};
 const safeRetry=await h.send(req,'Private review',safe);
 assert.equal(safeRetry.status,202);
 const safeBody=await safeRetry.json();
 assert.equal(safeBody.ownerReviewRequestId,body.ownerReviewRequestId);
 assert.equal(safeBody.draftUnlockAllowed,false);
 h.env.OWNER_REVIEW_ENABLED='false';
 const disabled=await h.send(req,'Private review',safe);
 assert.equal(disabled.status,503);
 assert.equal((await disabled.json()).draftUnlockAllowed,false);
 h.env.OWNER_REVIEW_ENABLED='true';
 for(const verdict of [{approved:false,status:'blocked',reason:'sexual-content'},{approved:false,status:'unavailable',reason:'moderation-unavailable'}]){
  const denied=await h.send(req,'Private review',{approveArchive:async()=>verdict});
  assert.equal(denied.status,verdict.status==='blocked'?422:503);
  assert.equal((await denied.json()).draftUnlockAllowed,false);
 }
 const again=await h.send(req,'Private review',safe);
 assert.equal(again.status,202);
 assert.equal((await again.json()).ownerReviewRequestId,body.ownerReviewRequestId);
 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 {
  const intents=h.db.prepare(
   'SELECT * FROM owner_review_staging_intents'
  ).all();

  assert.equal(intents.length,1);

  const intent=intents[0];

  assert.equal(intent.state,'attached');
  assert.equal(intent.writer_token,null);
  assert.equal(intent.writer_started_at,null);
  assert.equal(intent.family_id,'family1');
  assert.equal(intent.requester_user_id,'user1');
  assert.match(intent.identity_hash,/^[a-f0-9]{64}$/);

  const reviews=h.db.prepare(
   'SELECT * FROM owner_review_requests'
  ).all();

  assert.equal(reviews.length,1);

  if(reviews.length===1){
   assert.equal(intent.request_id,reviews[0].request_id);
   assert.equal(intent.archive_sha256,reviews[0].archive_sha256);
   assert.equal(intent.archive_bytes,reviews[0].archive_bytes);
  }
 }

});

for(const verdict of [
 {approved:false,status:'blocked',reason:'sexual-content'},
 {approved:false,status:'unavailable',reason:'moderation-unavailable'}
]){
 test('MOD-003D blocked and unavailable never enter review storage: '+verdict.status,async t=>{
  const h=await productionHarness(t);
  h.env.OWNER_REVIEW_ENABLED='true';

  h.db.exec(readFileSync(new URL(
   '../worker/migrations/0025_secure_owner_review.sql',
   import.meta.url
  ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

  const original=h.env.PHOTOS;
  let reviewAccess=0;

  h.env.PHOTOS={
   ...original,
   async get(key,...args){
    if(String(key).startsWith('private-owner-review/')){
     reviewAccess++;
     throw Error('unexpected review read');
    }
    return original.get(key,...args);
   },
   async put(key,...args){
    if(String(key).startsWith('private-owner-review/')){
     reviewAccess++;
     throw Error('unexpected review write');
    }
    return original.put(key,...args);
   }
  };

  const response=await h.send(
   await input({destination:'living'}),
   'Safety verification',
   {approveArchive:async()=>verdict}
  );

  assert.equal(response.status,
   verdict.status==='blocked'?422:503);

  const body=await response.json();

  assert.notEqual(body.ownerReviewPending,true);
  assert.equal(reviewAccess,0);
  assert.equal(h.creates.length,0);

  assert.equal(h.db.prepare(
   'SELECT count(*) AS n FROM owner_review_requests'
  ).get().n,0);

  assert.equal(h.db.prepare(
   'SELECT count(*) AS n FROM photo_v2_batches'
  ).get().n,0);
 });
}

test('MOD-003D existing approval cannot override blocked verdict',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 h.db.prepare(`
  UPDATE owner_review_requests
  SET status='approved',
      decision_id='decision-1',
      decision_hash='fixture-decision',
      decided_by='user1',
      decided_at=?
  WHERE request_id=?
 `).run(new Date().toISOString(),body.ownerReviewRequestId);

 const approved=h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(approved.status,'approved');

 const ownerSession={...actor,role:'owner'};

 const verdict={approved:false,status:'blocked',reason:'sexual-content'};
  const denied=await h.send(req,'Private review',{
   getSession:async()=>ownerSession,
   approveArchive:async()=>verdict
  });

  assert.equal(denied.status,
   verdict.status==='blocked'?422:503);

  assert.equal(h.creates.length,0);
  assert.equal(h.db.prepare(
   'SELECT count(*) AS n FROM photo_v2_batches'
  ).get().n,0);
});

test('MOD-003D existing approval cannot override unavailable verdict',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 h.db.prepare(`
  UPDATE owner_review_requests
  SET status='approved',
      decision_id='decision-1',
      decision_hash='fixture-decision',
      decided_by='user1',
      decided_at=?
  WHERE request_id=?
 `).run(new Date().toISOString(),body.ownerReviewRequestId);

 const approved=h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(approved.status,'approved');

 const ownerSession={...actor,role:'owner'};

 const verdict={approved:false,status:'unavailable',reason:'moderation-unavailable'};
  const denied=await h.send(req,'Private review',{
   getSession:async()=>ownerSession,
   approveArchive:async()=>verdict
  });

  assert.equal(denied.status,
   verdict.status==='blocked'?422:503);

  assert.equal(h.creates.length,0);
  assert.equal(h.db.prepare(
   'SELECT count(*) AS n FROM photo_v2_batches'
  ).get().n,0);
});

test('MOD-003D valid verified approval permits eligible review publication',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 h.db.prepare(`
  UPDATE owner_review_requests
  SET status='approved',
      decision_id='decision-1',
      decision_hash='fixture-decision',
      decided_by='user1',
      decided_at=?
  WHERE request_id=?
 `).run(new Date().toISOString(),body.ownerReviewRequestId);

 const approved=h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(approved.status,'approved');

 const ownerSession={...actor,role:'owner'};


 const published=await h.send(req,'Private review',{
  getSession:async()=>ownerSession,
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 });

 const result=await published.json();

 assert.equal(published.status,200,JSON.stringify(result));
 assert.equal(result.published,true);
 assert.equal(h.creates.length,2);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,1);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM family_hub_posts'
 ).get().n,1);
});



test('MOD-003D approved review denies missing staging',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 h.db.prepare(`
  UPDATE owner_review_requests
  SET status='approved',
      decision_id='decision-1',
      decision_hash='fixture-decision',
      decided_by='user1',
      decided_at=?
  WHERE request_id=?
 `).run(new Date().toISOString(),body.ownerReviewRequestId);

 const approved=h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(approved.status,'approved');

 const ownerSession={...actor,role:'owner'};



 const key=[...staged.keys()][0];
 assert.ok(key);

 staged.delete(key);

 // Prevent automatic restaging during this test.
 const put=h.env.PHOTOS.put;
 h.env.PHOTOS.put=async(k,...args)=>{
  if(String(k).startsWith('private-owner-review/'))
   throw Error('staging unavailable');
  return put(k,...args);
 };

 const denied=await h.send(req,'Private review',{
  getSession:async()=>ownerSession,
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 });

 const result=await denied.json();

 assert.equal(denied.status,503,JSON.stringify(result));
 assert.notEqual(result.published,true);
 assert.equal(h.creates.length,0);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM family_hub_posts'
 ).get().n,0);
});


test('MOD-003D approved review denies corrupted staging',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 h.db.prepare(`
  UPDATE owner_review_requests
  SET status='approved',
      decision_id='decision-1',
      decision_hash='fixture-decision',
      decided_by='user1',
      decided_at=?
  WHERE request_id=?
 `).run(new Date().toISOString(),body.ownerReviewRequestId);

 const approved=h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(approved.status,'approved');

 const ownerSession={...actor,role:'owner'};



 const key=[...staged.keys()][0];
 assert.ok(key);

 const corrupted=staged.get(key).slice();
 corrupted[0]^=255;
 staged.set(key,corrupted);

 const denied=await h.send(req,'Private review',{
  getSession:async()=>ownerSession,
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 });

 const result=await denied.json();

 assert.equal(denied.status,503,JSON.stringify(result));
 assert.notEqual(result.published,true);
 assert.equal(h.creates.length,0);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM family_hub_posts'
 ).get().n,0);
});

test('MOD-003E preview requires active owner and verified media',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 // Support D1 statements without explicit bind parameters.
 const prepare=h.env.DB.prepare.bind(h.env.DB);

 h.env.DB.prepare=(sql)=>{
  const statement=prepare(sql);
  if(typeof statement.first==='function')return statement;

  return {
   ...statement,
   bind:(...args)=>statement.bind(...args),
   first:(...args)=>statement.bind().first(...args)
  };
 };

 const path='/api/family/owner-review/'+
  body.ownerReviewRequestId+'/preview';

 const preview=async(auth=true,suffix='')=>worker.fetch(
  new Request(productionOrigin+path+suffix,{
   headers:auth?{
    cookie:'jn_session='+'c'.repeat(64)
   }:{}
  }),h.env,{}
 );

 assert.equal((await preview(false)).status,401);

 // Parent cannot view the private image.
 assert.equal((await preview()).status,403);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const allowed=await preview();

 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('Content-Type'),'image/jpeg');
 assert.match(allowed.headers.get('Cache-Control'),/no-store/);
 assert.equal(allowed.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(allowed.headers.get('Cross-Origin-Resource-Policy'),
  'same-origin');

 const previewBytes=new Uint8Array(await allowed.arrayBuffer());
 const archiveBytes=[...staged.values()][0];

 // Verify exact sanitized output for this fixture.
 assert.equal(archiveBytes.length,874);
 assert.equal(previewBytes.length,816);

 // APP13 Photoshop metadata is removed; image bytes remain intact.
 assert.equal(archiveBytes[20],255);
 assert.equal(archiveBytes[21],237);

 const expectedPreview=new Uint8Array(816);
 expectedPreview.set(archiveBytes.subarray(0,20),0);
 expectedPreview.set(archiveBytes.subarray(78),20);

 assert.deepEqual(previewBytes,expectedPreview);

 assert.equal(
  Buffer.from(previewBytes).includes(Buffer.from('Photoshop 3.0')),
  false
 );

 assert.deepEqual([...previewBytes.subarray(0,2)],[255,216]);
 assert.deepEqual([...previewBytes.subarray(-2)],[255,217]);

 // Original private archive must retain its registered SHA-256.
 const archiveHash=Buffer.from(
  await crypto.subtle.digest('SHA-256',archiveBytes)
 ).toString('hex');

 const registered=h.db.prepare(
  'SELECT archive_sha256 FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(archiveHash,registered.archive_sha256);

 assert.equal((await preview(true,'/invalid')).status,404);

 h.env.OWNER_REVIEW_ENABLED='false';
 assert.equal((await preview()).status,503);
 h.env.OWNER_REVIEW_ENABLED='true';

 h.db.prepare(
  "UPDATE sessions SET expires_at='2001-01-01' WHERE id='s-parent'"
 ).run();

 assert.ok([401,403].includes((await preview()).status));

 assert.equal(h.creates.length,0);

});

test('MOD-003E preview denies missing corrupted and expired media',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 // Support D1 statements without explicit bind parameters.
 const prepare=h.env.DB.prepare.bind(h.env.DB);

 h.env.DB.prepare=(sql)=>{
  const statement=prepare(sql);
  if(typeof statement.first==='function')return statement;

  return {
   ...statement,
   bind:(...args)=>statement.bind(...args),
   first:(...args)=>statement.bind().first(...args)
  };
 };

 const path='/api/family/owner-review/'+
  body.ownerReviewRequestId+'/preview';

 const preview=async(auth=true,suffix='')=>worker.fetch(
  new Request(productionOrigin+path+suffix,{
   headers:auth?{
    cookie:'jn_session='+'c'.repeat(64)
   }:{}
  }),h.env,{}
 );

 assert.equal((await preview(false)).status,401);

 // Parent cannot view the private image.
 assert.equal((await preview()).status,403);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const allowed=await preview();

 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('Content-Type'),'image/jpeg');
 assert.match(allowed.headers.get('Cache-Control'),/no-store/);
 assert.equal(allowed.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(allowed.headers.get('Cross-Origin-Resource-Policy'),
  'same-origin');

 const previewBytes=new Uint8Array(await allowed.arrayBuffer());
 const archiveBytes=[...staged.values()][0];

 // Verify exact sanitized output for this fixture.
 assert.equal(archiveBytes.length,874);
 assert.equal(previewBytes.length,816);

 // APP13 Photoshop metadata is removed; image bytes remain intact.
 assert.equal(archiveBytes[20],255);
 assert.equal(archiveBytes[21],237);

 const expectedPreview=new Uint8Array(816);
 expectedPreview.set(archiveBytes.subarray(0,20),0);
 expectedPreview.set(archiveBytes.subarray(78),20);

 assert.deepEqual(previewBytes,expectedPreview);

 assert.equal(
  Buffer.from(previewBytes).includes(Buffer.from('Photoshop 3.0')),
  false
 );

 assert.deepEqual([...previewBytes.subarray(0,2)],[255,216]);
 assert.deepEqual([...previewBytes.subarray(-2)],[255,217]);

 // Original private archive must retain its registered SHA-256.
 const archiveHash=Buffer.from(
  await crypto.subtle.digest('SHA-256',archiveBytes)
 ).toString('hex');

 const registered=h.db.prepare(
  'SELECT archive_sha256 FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(archiveHash,registered.archive_sha256);

 assert.equal((await preview(true,'/invalid')).status,404);


 const key=[...staged.keys()][0];
 const originalBytes=staged.get(key).slice();

 // Missing media.
 staged.delete(key);
 assert.equal((await preview()).status,503);

 // Corrupted media.
 const corrupted=originalBytes.slice();
 corrupted[0]^=255;
 staged.set(key,corrupted);
 assert.equal((await preview()).status,503);

 // Restored exact media.
 staged.set(key,originalBytes);
 assert.equal((await preview()).status,200);

 // Expired review.
 h.db.prepare(
  "UPDATE owner_review_requests SET expires_at=? WHERE request_id=?"
 ).run('2001-01-01T00:00:00.000Z',body.ownerReviewRequestId);

 assert.equal((await preview()).status,409);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);
});

test('MOD-003E preview denies non-owner roles and revoked owner access',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 // Support D1 statements without explicit bind parameters.
 const prepare=h.env.DB.prepare.bind(h.env.DB);

 h.env.DB.prepare=(sql)=>{
  const statement=prepare(sql);
  if(typeof statement.first==='function')return statement;

  return {
   ...statement,
   bind:(...args)=>statement.bind(...args),
   first:(...args)=>statement.bind().first(...args)
  };
 };

 const path='/api/family/owner-review/'+
  body.ownerReviewRequestId+'/preview';

 const preview=async(auth=true,suffix='')=>worker.fetch(
  new Request(productionOrigin+path+suffix,{
   headers:auth?{
    cookie:'jn_session='+'c'.repeat(64)
   }:{}
  }),h.env,{}
 );

 assert.equal((await preview(false)).status,401);

 // Parent cannot view the private image.
 assert.equal((await preview()).status,403);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const allowed=await preview();

 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('Content-Type'),'image/jpeg');
 assert.match(allowed.headers.get('Cache-Control'),/no-store/);
 assert.equal(allowed.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(allowed.headers.get('Cross-Origin-Resource-Policy'),
  'same-origin');

 const previewBytes=new Uint8Array(await allowed.arrayBuffer());
 const archiveBytes=[...staged.values()][0];

 // Verify exact sanitized output for this fixture.
 assert.equal(archiveBytes.length,874);
 assert.equal(previewBytes.length,816);

 // APP13 Photoshop metadata is removed; image bytes remain intact.
 assert.equal(archiveBytes[20],255);
 assert.equal(archiveBytes[21],237);

 const expectedPreview=new Uint8Array(816);
 expectedPreview.set(archiveBytes.subarray(0,20),0);
 expectedPreview.set(archiveBytes.subarray(78),20);

 assert.deepEqual(previewBytes,expectedPreview);

 assert.equal(
  Buffer.from(previewBytes).includes(Buffer.from('Photoshop 3.0')),
  false
 );

 assert.deepEqual([...previewBytes.subarray(0,2)],[255,216]);
 assert.deepEqual([...previewBytes.subarray(-2)],[255,217]);

 // Original private archive must retain its registered SHA-256.
 const archiveHash=Buffer.from(
  await crypto.subtle.digest('SHA-256',archiveBytes)
 ).toString('hex');

 const registered=h.db.prepare(
  'SELECT archive_sha256 FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(archiveHash,registered.archive_sha256);

 assert.equal((await preview(true,'/invalid')).status,404);


 for(const role of ['parent','child','guest','family_admin']){
  h.db.prepare(
   "UPDATE family_members SET role=? WHERE user_id='user1'"
  ).run(role);

  const denied=await preview();

  assert.equal(denied.status,403,
   'Preview must deny role: '+role);

  assert.notEqual(
   denied.headers.get('Content-Type'),'image/jpeg'
  );
 }

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 assert.equal((await preview()).status,200);

 h.db.prepare(
  "DELETE FROM family_members WHERE user_id='user1'"
 ).run();

 const revoked=await preview();
 assert.ok([401,403].includes(revoked.status));

 assert.equal(h.creates.length,0);
});

test('MOD-003E preview denies another family owner',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 // Support D1 statements without explicit bind parameters.
 const prepare=h.env.DB.prepare.bind(h.env.DB);

 h.env.DB.prepare=(sql)=>{
  const statement=prepare(sql);
  if(typeof statement.first==='function')return statement;

  return {
   ...statement,
   bind:(...args)=>statement.bind(...args),
   first:(...args)=>statement.bind().first(...args)
  };
 };

 const path='/api/family/owner-review/'+
  body.ownerReviewRequestId+'/preview';

 const preview=async(auth=true,suffix='')=>worker.fetch(
  new Request(productionOrigin+path+suffix,{
   headers:auth?{
    cookie:'jn_session='+'c'.repeat(64)
   }:{}
  }),h.env,{}
 );

 assert.equal((await preview(false)).status,401);

 // Parent cannot view the private image.
 assert.equal((await preview()).status,403);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const allowed=await preview();

 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('Content-Type'),'image/jpeg');
 assert.match(allowed.headers.get('Cache-Control'),/no-store/);
 assert.equal(allowed.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(allowed.headers.get('Cross-Origin-Resource-Policy'),
  'same-origin');

 const previewBytes=new Uint8Array(await allowed.arrayBuffer());
 const archiveBytes=[...staged.values()][0];

 // Verify exact sanitized output for this fixture.
 assert.equal(archiveBytes.length,874);
 assert.equal(previewBytes.length,816);

 // APP13 Photoshop metadata is removed; image bytes remain intact.
 assert.equal(archiveBytes[20],255);
 assert.equal(archiveBytes[21],237);

 const expectedPreview=new Uint8Array(816);
 expectedPreview.set(archiveBytes.subarray(0,20),0);
 expectedPreview.set(archiveBytes.subarray(78),20);

 assert.deepEqual(previewBytes,expectedPreview);

 assert.equal(
  Buffer.from(previewBytes).includes(Buffer.from('Photoshop 3.0')),
  false
 );

 assert.deepEqual([...previewBytes.subarray(0,2)],[255,216]);
 assert.deepEqual([...previewBytes.subarray(-2)],[255,217]);

 // Original private archive must retain its registered SHA-256.
 const archiveHash=Buffer.from(
  await crypto.subtle.digest('SHA-256',archiveBytes)
 ).toString('hex');

 const registered=h.db.prepare(
  'SELECT archive_sha256 FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(archiveHash,registered.archive_sha256);

 assert.equal((await preview(true,'/invalid')).status,404);


 // Move the authenticated owner to the existing other family.
 h.db.prepare(
  "UPDATE family_members SET family_id='other' WHERE user_id='user1'"
 ).run();

 h.db.prepare(
  "UPDATE sessions SET family_id='other' WHERE id='s-parent'"
 ).run();

 const foreign=await preview();

 assert.equal(foreign.status,404);
 assert.notEqual(foreign.headers.get('Content-Type'),'image/jpeg');

 // Restore original family and verify access again.
 h.db.prepare(
  "UPDATE family_members SET family_id='family1' WHERE user_id='user1'"
 ).run();

 h.db.prepare(
  "UPDATE sessions SET family_id='family1' WHERE id='s-parent'"
 ).run();

 assert.equal((await preview()).status,200);
 assert.equal(h.creates.length,0);
});

test('MOD-003F approval requires verified private media',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 // Support D1 statements without explicit bind parameters.
 const prepare=h.env.DB.prepare.bind(h.env.DB);

 h.env.DB.prepare=(sql)=>{
  const statement=prepare(sql);
  if(typeof statement.first==='function')return statement;

  return {
   ...statement,
   bind:(...args)=>statement.bind(...args),
   first:(...args)=>statement.bind().first(...args)
  };
 };

 const path='/api/family/owner-review/'+
  body.ownerReviewRequestId+'/preview';

 const preview=async(auth=true,suffix='')=>worker.fetch(
  new Request(productionOrigin+path+suffix,{
   headers:auth?{
    cookie:'jn_session='+'c'.repeat(64)
   }:{}
  }),h.env,{}
 );

 assert.equal((await preview(false)).status,401);

 // Parent cannot view the private image.
 assert.equal((await preview()).status,403);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const allowed=await preview();

 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('Content-Type'),'image/jpeg');
 assert.match(allowed.headers.get('Cache-Control'),/no-store/);
 assert.equal(allowed.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(allowed.headers.get('Cross-Origin-Resource-Policy'),
  'same-origin');

 const previewBytes=new Uint8Array(await allowed.arrayBuffer());
 const archiveBytes=[...staged.values()][0];

 // Verify exact sanitized output for this fixture.
 assert.equal(archiveBytes.length,874);
 assert.equal(previewBytes.length,816);

 // APP13 Photoshop metadata is removed; image bytes remain intact.
 assert.equal(archiveBytes[20],255);
 assert.equal(archiveBytes[21],237);

 const expectedPreview=new Uint8Array(816);
 expectedPreview.set(archiveBytes.subarray(0,20),0);
 expectedPreview.set(archiveBytes.subarray(78),20);

 assert.deepEqual(previewBytes,expectedPreview);

 assert.equal(
  Buffer.from(previewBytes).includes(Buffer.from('Photoshop 3.0')),
  false
 );

 assert.deepEqual([...previewBytes.subarray(0,2)],[255,216]);
 assert.deepEqual([...previewBytes.subarray(-2)],[255,217]);

 // Original private archive must retain its registered SHA-256.
 const archiveHash=Buffer.from(
  await crypto.subtle.digest('SHA-256',archiveBytes)
 ).toString('hex');

 const registered=h.db.prepare(
  'SELECT archive_sha256 FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(archiveHash,registered.archive_sha256);

 assert.equal((await preview(true,'/invalid')).status,404);


 const decisionPath=path.replace(/\/preview$/,'');

 const approve=()=>worker.fetch(
  new Request(productionOrigin+decisionPath,{
   method:'PATCH',
   headers:{
    Origin:productionOrigin,
    cookie:'jn_session='+'c'.repeat(64),
    'Content-Type':'application/json'
   },
   body:JSON.stringify({
    decision:'approved',
    decisionId:'decision-integrity-1',
    decisionHash:'a'.repeat(64)
   })
  }),h.env,{}
 );

 const reviewStatus=()=>h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId).status;

 const key=[...staged.keys()][0];
 const originalReviewBytes=staged.get(key).slice();

 // Missing private media cannot be approved.
 staged.delete(key);
 assert.equal((await approve()).status,503);
 assert.equal(reviewStatus(),'pending');

 // Corrupted private media cannot be approved.
 const corrupted=originalReviewBytes.slice();
 corrupted[0]^=255;
 staged.set(key,corrupted);

 assert.equal((await approve()).status,503);
 assert.equal(reviewStatus(),'pending');

 // Restore verified media and approve.
 staged.set(key,originalReviewBytes);

 const approved=await approve();
 assert.equal(approved.status,200,await approved.text());
 assert.equal(reviewStatus(),'approved');

 // Approval alone must not publish.
 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM family_hub_posts'
 ).get().n,0);
});

test('MOD-003F approval denies non-owner roles and safely replays',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 // Support D1 statements without explicit bind parameters.
 const prepare=h.env.DB.prepare.bind(h.env.DB);

 h.env.DB.prepare=(sql)=>{
  const statement=prepare(sql);
  if(typeof statement.first==='function')return statement;

  return {
   ...statement,
   bind:(...args)=>statement.bind(...args),
   first:(...args)=>statement.bind().first(...args)
  };
 };

 const path='/api/family/owner-review/'+
  body.ownerReviewRequestId+'/preview';

 const preview=async(auth=true,suffix='')=>worker.fetch(
  new Request(productionOrigin+path+suffix,{
   headers:auth?{
    cookie:'jn_session='+'c'.repeat(64)
   }:{}
  }),h.env,{}
 );

 assert.equal((await preview(false)).status,401);

 // Parent cannot view the private image.
 assert.equal((await preview()).status,403);

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const allowed=await preview();

 assert.equal(allowed.status,200);
 assert.equal(allowed.headers.get('Content-Type'),'image/jpeg');
 assert.match(allowed.headers.get('Cache-Control'),/no-store/);
 assert.equal(allowed.headers.get('X-Content-Type-Options'),'nosniff');
 assert.equal(allowed.headers.get('Cross-Origin-Resource-Policy'),
  'same-origin');

 const previewBytes=new Uint8Array(await allowed.arrayBuffer());
 const archiveBytes=[...staged.values()][0];

 // Verify exact sanitized output for this fixture.
 assert.equal(archiveBytes.length,874);
 assert.equal(previewBytes.length,816);

 // APP13 Photoshop metadata is removed; image bytes remain intact.
 assert.equal(archiveBytes[20],255);
 assert.equal(archiveBytes[21],237);

 const expectedPreview=new Uint8Array(816);
 expectedPreview.set(archiveBytes.subarray(0,20),0);
 expectedPreview.set(archiveBytes.subarray(78),20);

 assert.deepEqual(previewBytes,expectedPreview);

 assert.equal(
  Buffer.from(previewBytes).includes(Buffer.from('Photoshop 3.0')),
  false
 );

 assert.deepEqual([...previewBytes.subarray(0,2)],[255,216]);
 assert.deepEqual([...previewBytes.subarray(-2)],[255,217]);

 // Original private archive must retain its registered SHA-256.
 const archiveHash=Buffer.from(
  await crypto.subtle.digest('SHA-256',archiveBytes)
 ).toString('hex');

 const registered=h.db.prepare(
  'SELECT archive_sha256 FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.equal(archiveHash,registered.archive_sha256);

 assert.equal((await preview(true,'/invalid')).status,404);


 const decisionPath=path.replace(/\/preview$/,'');

 const approve=()=>worker.fetch(
  new Request(productionOrigin+decisionPath,{
   method:'PATCH',
   headers:{
    Origin:productionOrigin,
    cookie:'jn_session='+'c'.repeat(64),
    'Content-Type':'application/json'
   },
   body:JSON.stringify({
    decision:'approved',
    decisionId:'decision-integrity-1',
    decisionHash:'a'.repeat(64)
   })
  }),h.env,{}
 );

 const reviewStatus=()=>h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId).status;


 for(const role of ['parent','child','guest','family_admin']){
  h.db.prepare(
   "UPDATE family_members SET role=? WHERE user_id='user1'"
  ).run(role);

  const denied=await approve();
  assert.equal(denied.status,403,'Denied role: '+role);
  assert.equal(reviewStatus(),'pending');
 }

 h.db.prepare(
  "UPDATE family_members SET role='owner' WHERE user_id='user1'"
 ).run();

 const approvalFirstResponse=await approve();
 assert.equal(approvalFirstResponse.status,200,await approvalFirstResponse.text());
 assert.equal(reviewStatus(),'approved');

 const decisionRow=()=>h.db.prepare(
  'SELECT decision_id,decision_hash,decided_at,decided_by FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 const beforeReplay=decisionRow();

 // Client-supplied hash must never become the stored decision hash.
 assert.match(beforeReplay.decision_hash,/^[a-f0-9]{64}$/);
 assert.notEqual(beforeReplay.decision_hash,'a'.repeat(64));

 {
  const reviewIdentity=h.db.prepare(
   'SELECT * FROM owner_review_requests WHERE request_id=?'
  ).get(body.ownerReviewRequestId);

  const expectedDecisionPayload=JSON.stringify([
   'owner-review-decision-v1',
   reviewIdentity.family_id,
   reviewIdentity.request_id,
   reviewIdentity.archive_sha256,
   reviewIdentity.archive_bytes,
   reviewIdentity.policy_version,
   'user1',
   'approved',
   'decision-integrity-1'
  ]);

  const expectedDecisionHash=Buffer.from(
   await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(expectedDecisionPayload)
   )
  ).toString('hex');

  assert.equal(beforeReplay.decision_hash,expectedDecisionHash);
 }

 const approvalReplayResponse=await approve();
 assert.equal(approvalReplayResponse.status,200,await approvalReplayResponse.text());

 assert.deepEqual(decisionRow(),beforeReplay);
 assert.equal(reviewStatus(),'approved');

 assert.equal(h.creates.length,0);

 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);
});

test('MOD-003G publication retry denies restaging rejected',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 {
  const terminalReviewId=h.db.prepare(
   'SELECT request_id FROM owner_review_requests LIMIT 1'
  ).get().request_id;

  const terminalStatus='rejected';

  if(terminalStatus==='rejected'){
   h.db.prepare(
    `UPDATE owner_review_requests
     SET status='rejected',
         decided_by='user1',
         decided_at='2026-12-24T00:00:00.000Z',
         decision_id='terminal-test-decision',
         decision_hash=?
     WHERE request_id=?`
   ).run('a'.repeat(64),terminalReviewId);
  }else{
   h.db.prepare(
    `UPDATE owner_review_requests
     SET status='expired'
     WHERE request_id=?`
   ).run(terminalReviewId);

   if(terminalStatus==='cleaned'){
    h.db.prepare(
     `UPDATE owner_review_requests
      SET status='cleaned',
          cleaned_at='2026-12-24T00:00:00.000Z',
          cleanup_receipt_hash=?
      WHERE request_id=?`
    ).run('b'.repeat(64),terminalReviewId);
   }
  }

  staged.clear();

  const writesBeforeRetry=writes;

  const terminalRetry=await h.send(req,'Private review',{
   approveArchive:async()=>({
    approved:false,
    status:'review',
    reason:'uncertain-content'
   })
  });

  assert.equal(terminalRetry.status,503);

// MOD-005C safe verdict cannot bypass terminal review.
{
 const safeRetry=await h.send(req,'Private review',{
  approveArchive:async()=>({
   approved:true,
   status:'approved'
  })
 });

 assert.ok(
  safeRetry.status>=400,
  'Terminal review must deny a fresh safe verdict'
 );

 const safeBody=await safeRetry.json();

 assert.notEqual(safeBody.published,true);
 assert.equal(writes,writesBeforeRetry);
 assert.equal(staged.size,0);
 assert.equal(h.creates.length,0);

 assert.equal(h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(terminalReviewId).status,terminalStatus);

 console.log(
  'PASS: Fresh safe verdict cannot bypass '+terminalStatus
 );
}



  const terminalBody=await terminalRetry.json();

  assert.equal(
   terminalBody.code,
   'photo-owner-review-unavailable'
  );

  assert.notEqual(terminalBody.ownerReviewPending,true);
  assert.equal(writes,writesBeforeRetry);
  assert.equal(staged.size,0);
  assert.equal(h.creates.length,0);

  assert.equal(h.db.prepare(
   'SELECT status FROM owner_review_requests WHERE request_id=?'
  ).get(terminalReviewId).status,terminalStatus);
 }

});

test('MOD-003G publication retry denies restaging expired',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 {
  const terminalReviewId=h.db.prepare(
   'SELECT request_id FROM owner_review_requests LIMIT 1'
  ).get().request_id;

  const terminalStatus='expired';

  if(terminalStatus==='rejected'){
   h.db.prepare(
    `UPDATE owner_review_requests
     SET status='rejected',
         decided_by='user1',
         decided_at='2026-12-24T00:00:00.000Z',
         decision_id='terminal-test-decision',
         decision_hash=?
     WHERE request_id=?`
   ).run('a'.repeat(64),terminalReviewId);
  }else{
   h.db.prepare(
    `UPDATE owner_review_requests
     SET status='expired'
     WHERE request_id=?`
   ).run(terminalReviewId);

   if(terminalStatus==='cleaned'){
    h.db.prepare(
     `UPDATE owner_review_requests
      SET status='cleaned',
          cleaned_at='2026-12-24T00:00:00.000Z',
          cleanup_receipt_hash=?
      WHERE request_id=?`
    ).run('b'.repeat(64),terminalReviewId);
   }
  }

  staged.clear();

  const writesBeforeRetry=writes;

  const terminalRetry=await h.send(req,'Private review',{
   approveArchive:async()=>({
    approved:false,
    status:'review',
    reason:'uncertain-content'
   })
  });

  assert.equal(terminalRetry.status,503);

// MOD-005C safe verdict cannot bypass terminal review.
{
 const safeRetry=await h.send(req,'Private review',{
  approveArchive:async()=>({
   approved:true,
   status:'approved'
  })
 });

 assert.ok(
  safeRetry.status>=400,
  'Terminal review must deny a fresh safe verdict'
 );

 const safeBody=await safeRetry.json();

 assert.notEqual(safeBody.published,true);
 assert.equal(writes,writesBeforeRetry);
 assert.equal(staged.size,0);
 assert.equal(h.creates.length,0);

 assert.equal(h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(terminalReviewId).status,terminalStatus);

 console.log(
  'PASS: Fresh safe verdict cannot bypass '+terminalStatus
 );
}



  const terminalBody=await terminalRetry.json();

  assert.equal(
   terminalBody.code,
   'photo-owner-review-unavailable'
  );

  assert.notEqual(terminalBody.ownerReviewPending,true);
  assert.equal(writes,writesBeforeRetry);
  assert.equal(staged.size,0);
  assert.equal(h.creates.length,0);

  assert.equal(h.db.prepare(
   'SELECT status FROM owner_review_requests WHERE request_id=?'
  ).get(terminalReviewId).status,terminalStatus);
 }

});

test('MOD-003G publication retry denies restaging cleaned',async t=>{
 const h=await productionHarness(t);

 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0025_secure_owner_review.sql',
  import.meta.url
 ),'utf8'));
 h.db.exec(readFileSync(new URL(
  '../worker/migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 h.env.OWNER_REVIEW_ENABLED='true';

 const original=h.env.PHOTOS;
 const staged=new Map();
 let writes=0;

 h.env.PHOTOS={
  ...original,
  async get(key,...args){
   if(!String(key).startsWith('private-owner-review/'))
    return original.get(key,...args);
   const bytes=staged.get(key);
   return bytes?{
    size:bytes.length,
    arrayBuffer:async()=>bytes.slice().buffer
   }:null;
  },
  async put(key,bytes,options){
   if(!String(key).startsWith('private-owner-review/'))
    return original.put(key,bytes,options);

   assert.equal(options.onlyIf.etagDoesNotMatch,'*');
   if(staged.has(key))return null;
   staged.set(key,new Uint8Array(bytes));
   writes++;
   return {};
  }
 };

 const req=await input({destination:'living'});
 const overrides={
  approveArchive:async()=>({
   approved:false,
   status:'review',
   reason:'uncertain-content'
  })
 };

 const first=await h.send(req,'Private review',overrides);
 const body=await first.json();

 assert.equal(first.status,202,JSON.stringify(body));
 assert.equal(body.code,'photo-owner-review-pending');
 assert.equal(body.ownerReviewPending,true);
 assert.ok(body.ownerReviewRequestId);
 assert.equal(body.draftUnlockAllowed,false);

 const row=h.db.prepare(
  'SELECT * FROM owner_review_requests WHERE request_id=?'
 ).get(body.ownerReviewRequestId);

 assert.ok(row);
 assert.equal(row.family_id,'family1');
 assert.equal(row.requester_user_id,'user1');
 assert.equal(row.status,'pending');

 assert.equal(staged.size,1);
 assert.equal(writes,1);

 const retry=await h.send(req,'Private review',overrides);
 assert.equal(retry.status,202);
 assert.equal((await retry.json()).ownerReviewRequestId,
  body.ownerReviewRequestId);

 assert.equal(writes,1);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM owner_review_requests'
 ).get().n,1);

 assert.equal(h.creates.length,0);
 assert.equal(h.db.prepare(
  'SELECT count(*) AS n FROM photo_v2_batches'
 ).get().n,0);

 {
  const terminalReviewId=h.db.prepare(
   'SELECT request_id FROM owner_review_requests LIMIT 1'
  ).get().request_id;

  const terminalStatus='cleaned';

  if(terminalStatus==='rejected'){
   h.db.prepare(
    `UPDATE owner_review_requests
     SET status='rejected',
         decided_by='user1',
         decided_at='2026-12-24T00:00:00.000Z',
         decision_id='terminal-test-decision',
         decision_hash=?
     WHERE request_id=?`
   ).run('a'.repeat(64),terminalReviewId);
  }else{
   h.db.prepare(
    `UPDATE owner_review_requests
     SET status='expired'
     WHERE request_id=?`
   ).run(terminalReviewId);

   if(terminalStatus==='cleaned'){
    h.db.prepare(
     `UPDATE owner_review_requests
      SET status='cleaned',
          cleaned_at='2026-12-24T00:00:00.000Z',
          cleanup_receipt_hash=?
      WHERE request_id=?`
    ).run('b'.repeat(64),terminalReviewId);
   }
  }

  staged.clear();

  const writesBeforeRetry=writes;

  const terminalRetry=await h.send(req,'Private review',{
   approveArchive:async()=>({
    approved:false,
    status:'review',
    reason:'uncertain-content'
   })
  });

  assert.equal(terminalRetry.status,503);

// MOD-005C safe verdict cannot bypass terminal review.
{
 const safeRetry=await h.send(req,'Private review',{
  approveArchive:async()=>({
   approved:true,
   status:'approved'
  })
 });

 assert.ok(
  safeRetry.status>=400,
  'Terminal review must deny a fresh safe verdict'
 );

 const safeBody=await safeRetry.json();

 assert.notEqual(safeBody.published,true);
 assert.equal(writes,writesBeforeRetry);
 assert.equal(staged.size,0);
 assert.equal(h.creates.length,0);

 assert.equal(h.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).get(terminalReviewId).status,terminalStatus);

 console.log(
  'PASS: Fresh safe verdict cannot bypass '+terminalStatus
 );
}



  const terminalBody=await terminalRetry.json();

  assert.equal(
   terminalBody.code,
   'photo-owner-review-unavailable'
  );

  assert.notEqual(terminalBody.ownerReviewPending,true);
  assert.equal(writes,writesBeforeRetry);
  assert.equal(staged.size,0);
  assert.equal(h.creates.length,0);

  assert.equal(h.db.prepare(
   'SELECT status FROM owner_review_requests WHERE request_id=?'
  ).get(terminalReviewId).status,terminalStatus);
 }

});
