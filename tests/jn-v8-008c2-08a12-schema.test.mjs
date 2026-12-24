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
test('source rebuild uses 49 checked-in scripts only; 07B schema exact manifest agrees with full source schema',async t=>{
 const f=seed(t),a=inspectPhotoSourceSchema(f.db);
 assert.equal(f.files.length,49);assert.equal(a.foreignKeyViolations,0);
 assert.ok(Object.values(a.reusable).every(Boolean));assert.ok(Object.values(a.gaps).every(Boolean));
 assert.equal(a.productionReady,false);assert.equal(await verifySharedSchema(adapter(f.db)),true);
});
test('legacy batch capacity and legacy photo schema cannot hold v2 archives',t=>{
 const f=seed(t);
 assert.throws(()=>f.db.prepare("INSERT INTO hub_device_batches(id,family_id,user_id,request_id,state,photo_count,total_bytes,created_at,expires_at) VALUES('b','family1','user1','r','reserved',2,3000000,'2026','2027')").run(),/CHECK constraint/);
 const sql=f.db.prepare("SELECT sql FROM sqlite_schema WHERE name='hub_device_photos'").get().sql;
 assert.match(sql,/bytes BETWEEN 1 AND 250000/);assert.match(sql,/width BETWEEN 1 AND 1280/);
 assert.equal(inspectPhotoSourceSchema(f.db).gaps.privateSupplementPointer,true);
});
test('actual parent role and null primary Drive route authorize real planner and storage fixture',async t=>{
 const f=seed(t),h=harness({resolveContext:f.make()}),req=await request();
 const result=await h.executor.execute(actor,req);
 assert.equal(result.state,'sealed');assert.deepEqual(h.drive.writes.map(x=>x.loc.accountId),[null,null]);
 assert.deepEqual(h.drive.writes.map(x=>x.loc.folderId),['album-folder','private-folder']);
});
test('existing album pins secondary account; active choice cannot override the album',async t=>{
 const f=seed(t),scope={...memory,albumId:'album2'};
 assert.equal(await f.make()(actor,scope),null);
 const secondary={...primaryProof,driveAccountId:'secondary',rootFolderId:'secondary-root',archiveFolderId:'secondary-album'};
 const resolver=f.make({resolveFolders:async(s,q)=>{assert.equal(q.pinnedAccount,'secondary');return secondary;}});
 assert.equal((await resolver(actor,scope)).driveAccountId,'secondary');
 assert.equal(await f.make({resolveFolders:async()=>({...secondary,driveAccountId:'foreign',rootFolderId:'foreign-root'})})(actor,scope),null);
});
test('Connected Family guest, forged roles, foreign album and suspended members fail closed',async t=>{
 const f=seed(t),resolve=f.make();
 assert.equal(await resolve({...actor,family_id:'other',role:'guest'},living),null);
 assert.equal(await resolve({...actor,family_id:'other',role:'owner'},living),null);
 assert.equal(await resolve({...actor,role:'adult'},memory),null);
 assert.equal(await resolve(actor,{...memory,albumId:'foreignalbum'}),null);
 f.db.exec("UPDATE family_members SET status='suspended' WHERE id='member1'");
 assert.equal(await resolve(actor,memory),null);
});
test('family_admin and child match actual schema; permission restrictions and malformed settings block writes',async t=>{
 const f=seed(t),resolve=f.make();
 f.db.exec("UPDATE family_members SET role='family_admin' WHERE id='member1'");
 assert.equal((await resolve({...actor,role:'family_admin'},memory)).canWrite,true);
 f.db.exec("UPDATE family_members SET role='child' WHERE id='member1'");
 const child={...actor,role:'child'};
 assert.equal((await resolve(child,memory)).canWrite,true);
 f.db.prepare("INSERT INTO app_settings(key,value_json,scope,updated_at) VALUES(? ,? ,'platform','now')").run('auth.permissions.family1.user1','{"denied":["hubPost"]}');
 assert.equal(await resolve(child,living),null);assert.equal((await resolve(child,memory)).canWrite,true);
 f.db.exec("UPDATE app_settings SET value_json='not-json' WHERE key='auth.permissions.family1.user1'");
 assert.equal(await resolve(child,memory),null);
});
test('recovery lock on either family and unavailable album prevent writes',async t=>{
 const f=seed(t),resolve=f.make();
 f.db.exec("UPDATE family_memory_albums SET deletion_state='deleting' WHERE id='album1'");
 assert.equal(await resolve(actor,memory),null);
 f.db.exec("UPDATE family_memory_albums SET deletion_state='active' WHERE id='album1'");
 f.db.exec("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES('job','invite','owner2','other','family1',0,'now','now','now')");
 assert.equal(await resolve(actor,memory),null);assert.equal(await resolve(actor,living),null);
});
test('guest audience requires explicit server authorization; private folder proof must be isolated',async t=>{
 const f=seed(t),req=await request({destination:'living',audience:'guests'});
 const denied=harness({resolveContext:f.make()});await assert.rejects(denied.executor.execute(actor,req),/guest-audience-not-authorized/);assert.equal(denied.drive.writes.length,0);
 const allowed=harness({resolveContext:f.make({authorizeGuestAudience:async()=>true})});assert.equal((await allowed.executor.execute(actor,req)).state,'sealed');
 for(const proof of [{...primaryProof,privateFolderRestricted:false},{...primaryProof,privateFolderId:'root1'},{...primaryProof,driveAccountId:'foreign',rootFolderId:'foreign-root'},{...primaryProof,driveAccountId:undefined}]){
  assert.equal(await f.make({resolveFolders:async()=>proof})(actor,living),null);
 }
});
