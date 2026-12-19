import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildDevicePhotoPlan,reserveDevicePhotos,recordDeviceAllocation,verifyDevicePhoto,sealDeviceBatch,abandonDeviceBatch} from './hub-device-photos.mjs';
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
 const stmt=(sql,args)=>({run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}}),first:async()=>raw.prepare(sql).get(...args),all:async()=>({results:raw.prepare(sql).all(...args)}),sql,args});
 const db={prepare:sql=>({bind:(...args)=>stmt(sql,args)}),batch:async statements=>{
  raw.exec('BEGIN');try{const results=[];for(const s of statements)results.push(await s.run());raw.exec('COMMIT');return results;}catch(e){raw.exec('ROLLBACK');throw e;}
 }};
 return {raw,db};
}
const reserve=(db,p=[photo()],extra={})=>reserveDevicePhotos(db,owner,{requestId:'req',driveAccountId:'a',photos:p,...extra},now);
const allocate=(db,b,p,n='file',s=owner,c=now)=>recordDeviceAllocation(db,s,{batchId:b.batchId,photoId:p.id,driveFileId:n},c);
const verify=(db,b,p,n='file',bytes=webp,s=owner,c=now)=>verifyDevicePhoto(db,s,{batchId:b.batchId,photoId:p.id,driveFileId:n,observedBytes:bytes},c);
test('compressed bytes validated at Worker boundary; no original, no metadata or raw image in plan',async()=>{
 const plan=await buildDevicePhotoPlan([photo()]);
 assert.equal(plan.photos[0].sha256.length,64);
 assert.equal(plan.photos[0].bytes,webp.length);
 assert.equal(typeof plan.photos[0].bytes,'number');
 assert.equal(plan.photos[0].width,8);
 await assert.rejects(buildDevicePhotoPlan([photo('bad',Buffer.from('jpeg'))]));
 await assert.rejects(buildDevicePhotoPlan(Array(10).fill(photo())));
 await assert.rejects(buildDevicePhotoPlan([photo('x'.repeat(301))]));
 const exif=Buffer.alloc(10);exif.write('EXIF');exif.writeUInt32LE(2,4);
 const bad=Buffer.concat([webp,exif]);bad.writeUInt32LE(bad.length-8,4);
 await assert.rejects(buildDevicePhotoPlan([photo('',bad)]),/Forbidden/);
});
test('reservation persists only metadata with distinct ordered IDs and pinned account; retries reuse',async t=>{
 const {db,raw}=fixture(t);const b=await reserve(db,[photo('first'),photo('second')]);
 assert.equal(b.photos.length,2);assert.notEqual(b.photos[0].id,b.photos[1].id);
 assert.deepEqual(b.photos.map(x=>x.caption),['first','second']);
 assert.deepEqual(b.photos.map(x=>x.position),[0,1]);
 const repeat=await reserve(db,[photo('first'),photo('second')]);
 assert.equal(repeat.batchId,b.batchId);assert.equal(repeat.reused,true);assert.deepEqual(repeat.photos,b.photos);
 await assert.rejects(reserve(db,[photo('changed'),photo('second')]),/conflict/);
 await assert.rejects(reserve(db,[photo('first'),photo('second')],{driveAccountId:null}),/conflict/);
 assert.equal(raw.prepare('SELECT drive_account_id FROM hub_device_batches').get().drive_account_id,'a');
 assert.equal(raw.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('family_media','family_memory_albums')").get().n,0);
});
test('rejects guest, role spoof, revoked members, foreign Drive account',async t=>{
 const {db,raw}=fixture(t);
 const opts={requestId:'req',photos:[photo()],driveAccountId:'a'};
 for(const role of ['guest','owner'])await assert.rejects(reserveDevicePhotos(db,{family_id:'f',user_id:'guest',role},opts,now));
 await assert.rejects(reserveDevicePhotos(db,foreign,opts,now),/Drive/);
 raw.exec("UPDATE family_members SET status='removed' WHERE user_id='u'");
 await assert.rejects(reserve(db),/Active/);
 assert.equal(raw.prepare('SELECT count(*) AS n FROM hub_device_batches').get().n,0);
});
test('partial batch cannot seal; readback checks exact hashed bytes and recorded file identity',async t=>{
 const {db,raw}=fixture(t),b=await reserve(db,[photo('first'),photo('second')]),[a,c]=b.photos;
 assert.equal(await sealDeviceBatch(db,owner,b.batchId,now),false);
 assert.equal(await verify(db,b,a),false);
 assert.equal(await allocate(db,b,a,'file1'),true);
 assert.equal(await allocate(db,b,a,'file2'),false);
 assert.equal(await verify(db,b,a,'wrong'),false);
 const changed=Buffer.from(webp);changed[40]^=1;
 assert.equal(await verify(db,b,a,'file1',changed),false);
 assert.equal(await verify(db,b,a,'file1'),true);
 assert.equal(await sealDeviceBatch(db,owner,b.batchId,now),false);
 await assert.rejects(allocate(db,b,c,'file1'),/UNIQUE/);
 assert.equal(await allocate(db,b,c,'file2'),true);
 assert.equal(await verify(db,b,c,'file2'),true);
 assert.equal(await sealDeviceBatch(db,owner,b.batchId,now),true);
 assert.equal(await abandonDeviceBatch(db,owner,b.batchId),false);
 assert.equal(raw.prepare('SELECT state FROM hub_device_batches').get().state,'sealed');
});
test('same-family nonowner and foreign family cannot change reservation, even with identifier',async t=>{
 const {db}=fixture(t),b=await reserve(db),p=b.photos[0];
 for(const s of [other,foreign]){
  assert.equal(await allocate(db,b,p,'file',s),false);
  assert.equal(await sealDeviceBatch(db,s,b.batchId,now),false);
  assert.equal(await abandonDeviceBatch(db,s,b.batchId),false);
 }
 assert.equal(await allocate(db,b,p),true);
 assert.equal(await verify(db,b,p,'file',webp,other),false);
});
test('expiration, abandonment and membership revocation block late write and seal',async t=>{
 const {db,raw}=fixture(t),b=await reserve(db),p=b.photos[0];
 assert.equal(await allocate(db,b,p,'file',owner,late),false);
 assert.equal(await allocate(db,b,p),true);
 assert.equal(await verify(db,b,p,'file',webp,owner,late),false);
 assert.equal(await abandonDeviceBatch(db,owner,b.batchId),true);
 assert.equal(await verify(db,b,p),false);
 await assert.rejects(reserve(db),/conflict/);
 const second=await reserve(db,[photo()],{requestId:'second'});
 raw.exec("UPDATE users SET status='disabled' WHERE id='u'");
 assert.equal(await allocate(db,second,second.photos[0]),false);
 assert.equal(await sealDeviceBatch(db,owner,second.batchId,now),false);
 assert.equal(raw.prepare("SELECT count(*) AS n FROM hub_device_photos WHERE drive_file_id='file'").get().n,1,'abandoned object ledger retained');
});
test('SQL guards prevent mutation or premature seal; batch insert is atomic',async t=>{
 const {db,raw}=fixture(t),b=await reserve(db),p=b.photos[0];
 assert.throws(()=>raw.prepare("UPDATE hub_device_batches SET state='sealed' WHERE id=?").run(b.batchId),/incomplete/);
 assert.throws(()=>raw.prepare("UPDATE hub_device_photos SET caption='changed' WHERE id=?").run(p.id),/transition/);
 assert.throws(()=>raw.prepare("UPDATE hub_device_batches SET drive_account_id='b' WHERE id=?").run(b.batchId),/transition/);
 // Simulate a failure during child insert; no partial reservation remains.
 raw.exec("CREATE TRIGGER force_failure BEFORE INSERT ON hub_device_photos BEGIN SELECT RAISE(ABORT,'forced failure'); END");
 await assert.rejects(reserve(db,[photo()],{requestId:'forced'}),/forced failure/);
 assert.equal(raw.prepare('SELECT count(*) AS n FROM hub_device_batches').get().n,1);
});
