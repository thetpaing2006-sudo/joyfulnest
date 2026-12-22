import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {buildPhotoTransportV2} from '../assets/js/v8/photo-transport-v2.mjs';
import {planPhotoTransportV2,publicPhotoPlanSummary,createLocalPhotoReservationLedger} from '../worker/pilots/hub-device-photos/photo-transport-v2.mjs';
import {cleanMetadataFreeDisplayJpeg} from '../assets/js/v8/photo-exif.mjs';
import {createPrivateJpegSupplement} from '../assets/js/v8/photo-original-supplement.mjs';
const prior=readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8');
const JPEG=Buffer.from(prior.match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const WEBP=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const actor={family_id:'family1',user_id:'user1',role:'parent'};
const auth=async(s,{albumId})=>({active:true,familyId:s.family_id,primaryFamilyId:s.family_id,userId:s.user_id,role:s.role,canWrite:true,writeUnlocked:true,albumId,albumFamilyId:s.family_id,canShareWithGuests:true});
const opts={enabled:true,resolveContext:auth,cryptoProvider:webcrypto,allowJpegFallback:true};
async function candidate({fallback=false,supplement=true}={}){
 const archive=new Blob([JPEG],{type:'image/jpeg'});
 const suffix=Buffer.concat([JPEG,JPEG]);
 const raw=supplement?await createPrivateJpegSupplement(suffix,JPEG,{cryptoProvider:webcrypto}):null;
 const wp=Buffer.from(WEBP);wp.writeUInt16LE(32,26);wp.writeUInt16LE(24,28);
 const clean=cleanMetadataFreeDisplayJpeg(JPEG,{width:32,height:24}).bytes;
 const display=fallback?new Blob([clean],{type:'image/jpeg'}):new Blob([wp],{type:'image/webp'});
 return {productionReady:false,status:'review',privateAssets:{archive,supplement:raw?new Blob([raw],{type:'application/octet-stream'}):null,sourceHash:'private'},cacheCandidates:{viewer:display,thumbnail:display}};
}
async function request({destination='memory',audience,requestId='r1',fallback=false}={}){
 return buildPhotoTransportV2({destination,requestId,albumId:destination==='memory'?'album1':null,audience,items:[{result:await candidate({fallback}),caption:'photo'}]});
}
import {createLocalPhotoStorageExecutor} from '../worker/pilots/hub-device-photos/photo-storage-v2.mjs';
const routing=async(s,q)=>({...await auth(s,q),driveAccountId:'drive1',archiveFolderId:'album-folder',privateFolderId:'private-folder',driveFamilyId:s.family_id,privateFolderRestricted:true});
function store(){
 const items=new Map(),writes=[];
 return {items,writes,async read(loc){return items.get(JSON.stringify(loc))??null;},
  async putIfAbsent(loc,bytes,mime){const k=JSON.stringify(loc);if(!items.has(k)){items.set(k,new Uint8Array(bytes));writes.push({loc,mime});}}};
}
function harness(extra={}){
 const drive=store(),cache=store();
 const executor=createLocalPhotoStorageExecutor({enabled:true,resolveContext:routing,drive,cache,cryptoProvider:webcrypto,allowJpegFallback:true,...extra});
 return {executor,drive,cache};
}
import {reconstructPhotoSourceSchema,inspectPhotoSourceSchema} from '../worker/pilots/hub-device-photos/photo-schema-audit.local.mjs';
import {createLocalPhotoContextV2} from '../worker/pilots/hub-device-photos/photo-context-v2.local.mjs';
import {verifySharedSchema} from '../worker/src/hub-device-schema-readiness.mjs';
const adapter=db=>({prepare(sql){return {bind:(...args)=>({first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)})})};}});
const memory={destination:'memory',albumId:'album1'},living={destination:'living',albumId:null};
const primaryProof={familyId:'family1',driveAccountId:null,rootFolderId:'root1',archiveFolderId:'album-folder',privateFolderId:'private-folder',privateFolderRestricted:true};
function seed(t,pub){
 const {db}=pub,files=[];t.after(()=>pub.close());
 db.exec(`
 INSERT INTO families(id,name,created_at) VALUES('family1','Family','now'),('other','Other','now');
 INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('user1','fixture@example.test','Parent','fixture','fixture','now'),('owner2','owner2@example.test','Other','fixture','fixture','now');
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('member1','family1','user1','parent','now'),('member2','other','user1','guest','now'),('member3','other','owner2','owner','now');
 INSERT INTO family_drive_connections(family_id,root_folder_id,refresh_token_encrypted,connected_at,updated_at) VALUES('family1','root1','fixture','now','now'),('other','root2','fixture','now','now');
 INSERT INTO family_drive_accounts(id,family_id,root_folder_id,google_account_email,refresh_token_encrypted,connected_at,updated_at) VALUES('secondary','family1','secondary-root','secondary@example.test','fixture','now','now'),('foreign','other','foreign-root','foreign@example.test','fixture','now','now');
 INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES('album1','family1','Album','album-folder','now','now',NULL),('album2','family1','Second','secondary-album','now','now','secondary'),('foreignalbum','other','Foreign','foreign-album','now','now','foreign');
 `);
 const make=(options={})=>createLocalPhotoContextV2({enabled:true,db:adapter(db),resolveFolders:async()=>primaryProof,...options});
 return {db,files,make};
}
import {createLocalPhotoPublicationFixture} from '../worker/pilots/hub-device-photos/photo-publication-v2.local.mjs';
import {openLocalPhotoSessionJournal} from '../worker/pilots/hub-device-photos/photo-session-journal.local.mjs';
const parent={...actor,session_id:'s-parent'},guest={family_id:'family1',user_id:'owner2',role:'guest',session_id:'s-guest'},other={family_id:'other',user_id:'owner2',role:'owner',session_id:'s-other'};
function fixture(t){
 const pub=createLocalPhotoPublicationFixture({enabled:true}),f=seed(t,pub),journal=openLocalPhotoSessionJournal({enabled:true,path:':memory:'});t.after(()=>journal.close());
 f.db.exec(`
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('guest-member','family1','owner2','guest','now');
 INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES
 ('s-parent','user1','family1','a','2099-01-01','now'),('s-guest','owner2','family1','b','2099-01-01','now'),('s-other','owner2','other','c','2099-01-01','now');
 `);
 const drive=store(),cache=store();
 const make=(body='',options={})=>createLocalPhotoStorageExecutor({enabled:true,resolveContext:f.make({authorizeGuestAudience:async()=>true,requireSession:true}),drive,cache,journal,approveArchive:async()=>true,cryptoProvider:webcrypto,allowJpegFallback:true,publishVerified:s=>pub.publishVerified(s,{body}),...options});
 const count=n=>f.db.prepare('SELECT count(*) AS n FROM '+n).get().n;
 return {...f,pub,drive,cache,context:f.make,make,count};
}
test('Memory publication after verified staging is atomic, idempotent, private and does not create legacy alias',async t=>{
 const f=fixture(t),req=await request(),result=await f.make().execute(parent,req);
 assert.equal(result.state,'sealed');assert.equal(result.publication.published,true);assert.equal(result.productionReady,false);
 assert.equal(f.count('local_v2_batches'),1);assert.equal(f.count('local_v2_photos'),1);assert.equal(f.count('event_outbox'),1);assert.equal(f.count('family_media'),0);assert.equal(f.count('hub_device_photos'),0);
 const album=f.pub.listAlbum(parent,'album1');assert.equal(album.length,1);assert.deepEqual(Object.keys(album[0]),['photoId','position','caption']);
 assert.deepEqual(f.pub.listAlbum(guest,'album1'),[]);assert.deepEqual(f.pub.listAlbum(other,'album1'),[]);
 const retry=await f.make().execute(parent,req);assert.equal(retry.publication.reused,true);assert.deepEqual(retry.publication.photoIds,result.publication.photoIds);
 assert.equal(f.drive.writes.length,2);assert.equal(f.count('event_outbox'),1);
});
test('Living Room default family audience, explicit guest share only, no Memory alias or supplement leak',async t=>{
 const f=fixture(t),req=await request({destination:'living'}),res=await f.make('Family moment').execute(parent,req);
 const postId=res.publication.postId;assert.ok(postId);assert.equal(f.pub.listPost(parent,postId).length,1);assert.deepEqual(f.pub.listPost(guest,postId),[]);assert.deepEqual(f.pub.listPost(other,postId),[]);
 assert.equal(f.count('family_hub_posts'),1);assert.equal(f.count('family_media'),0);assert.deepEqual(f.pub.listAlbum(parent,'album1'),[]);
 assert.equal(f.count('event_outbox'),1);
 // Use one fixture per distinct archive; same compressed hash is globally unique within family.
});
test('explicit guest share requires server proof and can be revoked by removing audience setting',async t=>{
 const f=fixture(t),req=await request({destination:'living',audience:'guests'});
 await assert.rejects(f.make('Share',{resolveContext:f.context({authorizeGuestAudience:async()=>false,requireSession:true})}).execute(parent,req),/guest-audience-not-authorized/);
 const postId=(await f.make('Share').execute(parent,req)).publication.postId;
 const visible=f.pub.listPost(guest,postId);assert.equal(visible.length,1);assert.deepEqual(Object.keys(visible[0]),['photoId','position','caption']);
 f.db.prepare('DELETE FROM app_settings WHERE key=?').run('hub.audience.'+postId);
 assert.deepEqual(f.pub.listPost(guest,postId),[]);assert.equal(f.pub.listPost(parent,postId).length,1);
 f.db.prepare("UPDATE family_hub_posts SET deleted_at='now' WHERE id=?").run(postId);
 assert.deepEqual(f.pub.listPost(parent,postId),[]);
 await assert.rejects(f.make('Share').execute(parent,req),/publication-payload-changed/);
});
test('publication outbox failure rolls back all metadata; same staged bytes safely retry',async t=>{
 const f=fixture(t),req=await request({destination:'living'});
 f.db.exec("CREATE TRIGGER test_fail_outbox BEFORE INSERT ON event_outbox BEGIN SELECT RAISE(ABORT,'test event failure'); END;");
 await assert.rejects(f.make('Moment').execute(parent,req),/test event failure/);
 for(const table of ['local_v2_batches','local_v2_photos','family_hub_posts','event_outbox'])assert.equal(f.count(table),0);
 assert.equal(f.drive.writes.length,2);assert.equal(f.cache.writes.length,2);
 f.db.exec('DROP TRIGGER test_fail_outbox');assert.equal((await f.make('Moment').execute(parent,req)).publication.published,true);
 assert.equal(f.drive.writes.length,2);assert.equal(f.count('event_outbox'),1);
});
test('same staged request cannot publish altered post body or second duplicate archive',async t=>{
 const f=fixture(t),req=await request({destination:'living'});await f.make('Original').execute(parent,req);
 await assert.rejects(f.make('Changed').execute(parent,req),/publication-payload-changed/);
 await assert.rejects(f.make('Another').execute(parent,{...req,requestId:'different'}),/duplicate-publication-archive/);
 assert.equal(f.count('local_v2_photos'),1);assert.equal(f.count('family_hub_posts'),1);assert.equal(f.count('event_outbox'),1);
});
test('revocation at metadata transaction blocks publication even AFTER storage seal',async t=>{
 const f=fixture(t),req=await request();
 await assert.rejects(f.make('',{publishVerified:s=>{f.db.exec("DELETE FROM sessions WHERE id='s-parent'");return f.pub.publishVerified(s);}}).execute(parent,req),/publication-not-authorized/);
 assert.equal(f.drive.writes.length,2);assert.equal(f.count('local_v2_photos'),0);assert.equal(f.count('event_outbox'),0);
});
test('incomplete snapshot and unavailable album fail closed, no publication without journal plus moderation',async t=>{
 const f=fixture(t),req=await request();
 await assert.rejects(f.make('',{journal:null}).execute(parent,req),/local-publication-gates-required/);
 await assert.rejects(f.make('',{publishVerified:s=>f.pub.publishVerified({...s,verifiedAssets:s.verifiedAssets.slice(1)})}).execute(parent,req),/incomplete-publication-proof/);
 await assert.rejects(f.make('',{publishVerified:s=>{f.db.exec("UPDATE family_memory_albums SET deletion_state='deleting' WHERE id='album1'");return f.pub.publishVerified(s);}}).execute(parent,req),/publication-album-changed/);
 assert.equal(f.count('local_v2_photos'),0);assert.equal(f.count('event_outbox'),0);
});
test('photo-only empty body is reported as incompatible with existing SQL constraint, no silent placeholder publication',async t=>{
 const f=fixture(t);await assert.rejects(f.make('').execute(parent,await request({destination:'living'})),/invalid-publication-destination/);
 assert.equal(f.count('family_hub_posts'),0);assert.equal(f.count('local_v2_photos'),0);
});
function alternatePhoto(photo){
 const bytes=Buffer.concat([JPEG.subarray(0,2),Buffer.from([0xff,0xfe,0,4,65,66]),JPEG.subarray(2)]);
 return {...photo,archive:new Blob([bytes],{type:'image/jpeg'}),supplement:null,caption:'second'};
}
test('multi-photo publication preserves ordering, distinct archives and one outbox event per batch',async t=>{
 const f=fixture(t),req=await request(),second=alternatePhoto(req.photos[0]);
 const result=await f.make().execute(parent,{...req,photos:[req.photos[0],second]});
 assert.equal(result.publication.photoIds.length,2);assert.equal(f.count('local_v2_photos'),2);assert.equal(f.count('event_outbox'),1);
 assert.deepEqual(f.pub.listAlbum(parent,'album1').map(x=>[x.position,x.caption]),[[0,'photo'],[1,'second']]);
});
test('duplicate in second photo rolls back first photo and entire new batch transaction',async t=>{
 const f=fixture(t),req=await request();await f.make().execute(parent,req);
 await assert.rejects(f.make().execute(parent,{...req,requestId:'next',photos:[alternatePhoto(req.photos[0]),req.photos[0]]}),/duplicate-publication-archive/);
 assert.equal(f.count('local_v2_photos'),1);assert.equal(f.count('local_v2_batches'),1);assert.equal(f.count('event_outbox'),1);
});
