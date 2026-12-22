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
const adapter=db=>({prepare(sql){return {bind:(...args)=>({first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:{changes:db.prepare(sql).run(...args).changes}})})};}});
const memory={destination:'memory',albumId:'album1'},living={destination:'living',albumId:null};
const primaryProof={familyId:'family1',driveAccountId:null,rootFolderId:'root1',archiveFolderId:'album-folder',privateFolderId:'private-folder',privateFolderRestricted:true};
function seed(t){
 const {db,files}=reconstructPhotoSourceSchema({shared:true});t.after(()=>db.close());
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
import worker from '../worker/src/index.js';
import {registerLocalPhotoV2Fixture,PHOTO_V2_FIXTURE_ORIGIN as origin,PHOTO_V2_FIXTURE_BASE as base} from '../worker/src/photo-v2-fixture-bridge.mjs';
import {encodePhotoTransportWireV2} from '../assets/js/v8/photo-transport-wire-v2.mjs';
import {openLocalPhotoSessionJournal} from '../worker/pilots/hub-device-photos/photo-session-journal.local.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const tokens={parent:'a'.repeat(64),guest:'b'.repeat(64),foreign:'c'.repeat(64)};
async function workerFixture(t,extra={}){
 const f=seed(t),dir=mkdtempSync(join(tmpdir(),'jn-v2-worker-')),path=join(dir,'fixture.sqlite');
 const oldFetch=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Unexpected network access in local fixture');};
 const handles=new Set();
 const open=()=>{const j=openLocalPhotoSessionJournal({enabled:true,path});handles.add(j);return j;};
 let journal=open();
 const drive=store(),cache=store(),moderation=[],env={DB:adapter(f.db)};
 let uninstall=()=>{};
 const options={enabled:true,familyId:'family1',resolveFolders:async()=>primaryProof,
  authorizeGuestAudience:async()=>false,approveArchive:async(bytes,mime)=>{moderation.push({mime,size:bytes.length});return true;},
  drive,cache,journal,allowJpegFallback:true,...extra};
 function install(extra={}){uninstall();uninstall=registerLocalPhotoV2Fixture(env,{...options,journal,...extra});}
 install();
 t.after(()=>{uninstall();for(const j of handles)j.close();rmSync(dir,{recursive:true,force:true});globalThis.fetch=oldFetch;});
 for(const [role,u,family] of [['parent','user1','family1'],['guest','user1','other'],['foreign','owner2','other']]){
  const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(tokens[role]))).toString('hex');
  f.db.prepare("INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)").run('session-'+role,u,family,hash,'2099-01-01','2026-01-01');
 }
 const send=(form,{role='parent',url=origin+base+'stage',from=origin,method='POST',target=env}={})=>{
  const headers={...(from?{Origin:from}:{}),...(role?{cookie:'jn_session='+tokens[role]}:{})};
  return worker.fetch(new Request(url,{method,headers,...(form?{body:form}:{})}),target,{waitUntil(){throw Error('unexpected publication/event');}});
 };
 const restart=()=>{uninstall();journal.close();handles.delete(journal);journal=open();install();};
 return {...f,env,drive,cache,moderation,send,restart,install,uninstall};
}
test('actual Worker route stages Memory and Living Room via real cookie, source SQL and multipart; never publishes',async t=>{
 const h=await workerFixture(t);
 for(const destination of ['memory','living']){
  const input=await request({destination,requestId:destination,fallback:true});
  const r=await h.send(encodePhotoTransportWireV2(input));assert.equal(r.status,200);
  const receipt=await r.json();assert.deepEqual(receipt,{state:'sealed',verified:4,expected:4,productionReady:false,published:false});
  assert.ok(r.headers.get('cache-control').includes('no-store'));
 }
 assert.equal(h.drive.writes.length,4);assert.equal(h.moderation.length,2);assert.ok(h.moderation.every(x=>x.mime==='image/jpeg'&&x.size===JPEG.length));
 assert.equal(h.cache.writes.length,4);assert.ok(h.cache.writes.every(x=>x.mime==='image/jpeg'));
 for(const table of ['family_media','family_hub_posts','hub_device_posts','memory_upload_sessions','event_outbox','notifications','photo_r2_pilot_objects']){
  assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0);
 }
});
test('default OFF even with flags; production/lookalike origin and /publish unavailable, no auth DB read',async t=>{
 const h=await workerFixture(t),form=()=>request().then(encodePhotoTransportWireV2);
 const forbiddenDb={prepare(){throw Error('should not read DB');}};
 assert.equal((await h.send(await form(),{target:{DB:forbiddenDb,PHOTO_V2_ENABLED:'true',PHOTO_V2_FIXTURE:'true'}})).status,404);
 for(const url of ['https://joyfulnest.life'+base+'stage','https://photo-v2.fixture.test.evil.test'+base+'stage',origin+base+'publish',origin+base+'stage?debug=1']){
  assert.equal((await h.send(await form(),{url})).status,404);
 }
 assert.equal(h.drive.writes.length,0);assert.equal(h.moderation.length,0);
 h.uninstall();assert.equal((await h.send(await form())).status,404);
});
test('real auth denies missing cookie, guest, foreign family, CSRF and expired sessions before writes',async t=>{
 const h=await workerFixture(t),form=()=>request().then(encodePhotoTransportWireV2);
 assert.equal((await h.send(await form(),{role:null})).status,401);
 assert.equal((await h.send(await form(),{role:'guest'})).status,403);
 assert.equal((await h.send(await form(),{role:'foreign'})).status,403);
 assert.equal((await h.send(await form(),{from:'https://other.test'})).status,403);
 h.db.exec("UPDATE sessions SET expires_at='2000-01-01' WHERE id='session-parent'");
 assert.equal((await h.send(await form())).status,401);
 assert.equal(h.drive.writes.length,0);assert.equal(h.moderation.length,0);
});
test('recovery lock, forbidden audience, malformed multipart and denied capability cannot stage',async t=>{
 const h=await workerFixture(t),req=await request({destination:'living',audience:'guests'});
 assert.equal((await h.send(encodePhotoTransportWireV2(req))).status,403);
 const normal=await request(),bad=encodePhotoTransportWireV2(normal);bad.append('userId','fake');
 assert.equal((await h.send(bad)).status,400);
 h.db.exec("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES('job','invite','owner2','other','family1',0,'now','now','now')");
 assert.equal((await h.send(encodePhotoTransportWireV2(normal))).status,403);
 assert.equal(h.drive.writes.length,0);assert.equal(h.moderation.length,0);
});
test('moderation fails closed before storage; private supplement never enters moderation',async t=>{
 let calls=0;const h=await workerFixture(t,{approveArchive:async(bytes,mime)=>{calls++;assert.equal(mime,'image/jpeg');assert.deepEqual(bytes,new Uint8Array(JPEG));return false;}});
 const r=await h.send(encodePhotoTransportWireV2(await request()));assert.equal(r.status,422);assert.equal(calls,1);assert.equal(h.drive.writes.length,0);assert.equal(h.cache.writes.length,0);
});
test('session revoked during moderation is rechecked before first Drive write',async t=>{
 const h=await workerFixture(t);h.install({approveArchive:async()=>{h.db.exec("DELETE FROM sessions WHERE id='session-parent'");return true;}});
 const r=await h.send(encodePhotoTransportWireV2(await request()));assert.equal(r.status,403);assert.equal(h.drive.writes.length,0);
});
test('Worker retry after R2 failure and journal reopening does not duplicate Drive objects',async t=>{
 const h=await workerFixture(t),put=h.cache.putIfAbsent;let fail=true;
 h.cache.putIfAbsent=async(...args)=>{if(fail)throw Error('secret path token');return put(...args);};
 const input=await request(),r=await h.send(encodePhotoTransportWireV2(input));
 assert.equal(r.status,503);assert.ok(!(await r.text()).includes('secret'));assert.equal(h.drive.writes.length,2);
 fail=false;h.restart();
 const retried=await h.send(encodePhotoTransportWireV2(input));assert.equal(retried.status,200);assert.equal(h.drive.writes.length,2);assert.equal(h.cache.writes.length,2);
 const changed={...input,photos:[{...input.photos[0],caption:'changed'}]};assert.equal((await h.send(encodePhotoTransportWireV2(changed))).status,409);
});
test('guest audience explicit server proof allows staging only, never publishes or exposes asset roles',async t=>{
 const h=await workerFixture(t,{authorizeGuestAudience:async()=>true});
 const response=await h.send(encodePhotoTransportWireV2(await request({destination:'living',audience:'guests'})));
 assert.equal(response.status,200);const result=await response.text();assert.ok(!result.includes('private'));assert.ok(!result.includes('folder'));assert.equal(JSON.parse(result).published,false);
});
