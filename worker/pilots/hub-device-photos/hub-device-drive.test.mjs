import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildDevicePhotoPlan,reserveDevicePhotos,recordDeviceAllocation,verifyDevicePhoto,sealDeviceBatch,abandonDeviceBatch} from './hub-device-photos.mjs';
import {createDeviceDriveAdapter} from './hub-device-drive.mjs';
import {deviceRecoveryPage,verifyDeviceRecoveryPage} from './hub-device-recovery.mjs';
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
test('Drive allocation recorded before upload; metadata, readback and per-photo identity verified',async t=>{
 const m=mock(t),b=await reserve(m.db,[photo('one'),photo('two')]);
 for(const p of b.photos)assert.equal((await m.upload(b,p)).verified,true);
 assert.equal(m.files.size,2);assert.equal(await sealDeviceBatch(m.db,owner,b.batchId,now),true);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM hub_device_drive_targets').get().n,1);
 assert.equal(m.calls.filter(x=>x.method==='POST').length,2);
 assert.equal(m.raw.prepare('SELECT count(*) AS n FROM sqlite_master WHERE name IN (\'family_media\',\'family_memory_albums\')').get().n,0);
});
test('lost Drive response reconciles same allocated ID, no duplicate upload',async t=>{
 const m=mock(t),b=await reserve(m.db);m.state.lose=true;
 await assert.rejects(m.upload(b),/lost response/);
 assert.equal(m.files.size,1);assert.equal(m.raw.prepare('SELECT state FROM hub_device_photos').get().state,'allocated');
 assert.equal(await sealDeviceBatch(m.db,owner,b.batchId,now),false);
 assert.deepEqual(await m.upload(b),{photoId:b.photos[0].id,verified:true,reused:true});
 assert.equal(m.calls.filter(x=>x.method==='POST').length,1);
 assert.equal(m.calls.filter(x=>x.path.includes('generateIds')).length,1);
});
test('409 conflict is reconciled only using exact object identity and matching bytes',async t=>{
 const m=mock(t),b=await reserve(m.db);m.state.conflict=true;
 assert.equal((await m.upload(b)).reused,true);
 const file=[...m.files.values()][0];file.metadata.appProperties.familyId='foreign';
 await assert.rejects(m.upload(b),/identity mismatch/);
 assert.equal(m.calls.filter(x=>x.method==='POST').length,1);
});
test('rejects unapproved, quota unavailable, recovery lock, wrong folder or wrong account',async t=>{
 const m=mock(t),b=await reserve(m.db);
 for(const [key,value,error] of [['allow',false,/lock/],['wrongFolder',true,/folder/],['account','b',/Pinned/],['moderation',false,/moderation/],['capacity',false,/capacity/]]){
  const old=m.state[key];m.state[key]=value;await assert.rejects(m.upload(b),error);m.state[key]=old;
 }
 assert.equal(m.files.size,0);assert.equal(m.calls.filter(x=>x.method==='POST').length,0);
 assert.equal(m.raw.prepare('SELECT state FROM hub_device_photos').get().state,'reserved');
});
test('changed target, cross-family actor, wrong compressed bytes and corrupt readback fail closed',async t=>{
 const m=mock(t),b=await reserve(m.db);
 await assert.rejects(m.upload(b,b.photos[0],webp,foreign),/Active reservation/);
 const changed=Buffer.from(webp);changed[40]^=1;
 await assert.rejects(m.upload(b,b.photos[0],changed),/Reservation photo mismatch/);
 m.state.corrupt=true;await assert.rejects(m.upload(b),/checksum/);assert.equal(m.files.size,1);
 m.state.corrupt=false;m.state.folder='other-folder';await assert.rejects(m.upload(b),/target changed/);
 m.state.folder='folder';assert.equal((await m.upload(b)).verified,true);
 assert.equal(m.calls.filter(x=>x.method==='POST').length,1);
});
test('oversize readback with forged size is rejected before verification',async t=>{
 const m=mock(t),b=await reserve(m.db);m.state.lose=true;await assert.rejects(m.upload(b));
 [...m.files.values()][0].bytes=Buffer.alloc(250001);
 await assert.rejects(m.upload(b),/Oversized/);
 assert.equal(await sealDeviceBatch(m.db,owner,b.batchId,now),false);
});
test('recovery manifest blocks unresolved batches, paginates sealed photos and verifies durable bytes',async t=>{
 const m=mock(t),b=await reserve(m.db,[photo('one'),photo('two')]);
 await assert.rejects(deviceRecoveryPage(m.db,'f'),/Unresolved/);
 for(const p of b.photos)await m.upload(b,p);
 assert.equal(await sealDeviceBatch(m.db,owner,b.batchId,now),true);
 const a=await deviceRecoveryPage(m.db,'f','',1),c=await deviceRecoveryPage(m.db,'f',a.nextCursor,1);
 assert.equal(a.items.length,1);assert.equal(c.items.length,1);assert.equal(c.nextCursor,null);
 assert.deepEqual([...a.items,...c.items].map(x=>x.caption).sort(),['one','two']);
 assert.equal(a.items[0].drive_account_id,'a');assert.equal(a.items[0].folder_id,'folder');
 assert.equal(a.items[0].token,undefined);
 assert.deepEqual((await deviceRecoveryPage(m.db,'g')).items,[]);
 assert.equal(await verifyDeviceRecoveryPage(m.adapter,a),true);
 m.state.corrupt=true;await assert.rejects(verifyDeviceRecoveryPage(m.adapter,c),/checksum/);
});
test('abandonment retains ledger and blocks recovery until reconciliation, no delete request',async t=>{
 const m=mock(t),b=await reserve(m.db);m.state.lose=true;await assert.rejects(m.upload(b));
 assert.equal(await abandonDeviceBatch(m.db,owner,b.batchId),true);
 await assert.rejects(deviceRecoveryPage(m.db,'f'),/Unresolved/);
 assert.equal(m.files.size,1);assert.equal(m.calls.some(x=>x.method==='DELETE'),false);
});
