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
import {openLocalPhotoSessionJournal} from '../worker/pilots/hub-device-photos/photo-session-journal.local.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'jn-photo-session-')),path=join(dir,'fixture.sqlite');
 const handles=new Set();let time=1000;
 const open=()=>{const j=openLocalPhotoSessionJournal({enabled:true,path,clock:()=>time,leaseMs:100});handles.add(j);return j;};
 const close=j=>{j.close();handles.delete(j);};
 t.after(()=>{for(const j of handles)j.close();rmSync(dir,{recursive:true,force:true});});
 return {open,close,path,advance:n=>{time+=n;}};
}
const manifest={manifestHash:'a'.repeat(64),routeHash:'b'.repeat(64),expected:4};
test('fixture journal default disabled; refuses unrelated local database without changing schema',t=>{
 const f=fixture(t);assert.throws(()=>openLocalPhotoSessionJournal({path:f.path}),/local-journal-disabled/);
 const db=new DatabaseSync(f.path);db.exec('CREATE TABLE other (x TEXT)');db.close();
 assert.throws(()=>f.open(),/not-a-photo-fixture-db/);
 const verify=new DatabaseSync(f.path);assert.equal(verify.prepare("SELECT name FROM sqlite_master WHERE type='table'").get().name,'other');verify.close();
});
test('restart after R2 outage reuses Drive objects and seals same reservation',async t=>{
 const f=fixture(t),drive=store(),cache=store(),put=cache.putIfAbsent;let fail=true;
 cache.putIfAbsent=async(...a)=>{if(fail)throw Error('network');return put(...a);};
 const make=journal=>createLocalPhotoStorageExecutor({enabled:true,resolveContext:routing,drive,cache,cryptoProvider:webcrypto,journal});
 const req=await request(),j=f.open();
 await assert.rejects(make(j).execute(actor,req),/storage-adapter-failed/);
 assert.equal(drive.writes.length,2);f.close(j);fail=false;
 const second=f.open();assert.deepEqual(await make(second).execute(actor,req),{state:'sealed',verified:4,expected:4,productionReady:false,published:false});
 assert.equal(drive.writes.length,2);assert.equal(cache.writes.length,2);
});
test('sealed receipt and route survive reopening; missing sealed object is not silently recreated',async t=>{
 const f=fixture(t),drive=store(),cache=store();let driveId='drive1';
 const make=journal=>createLocalPhotoStorageExecutor({enabled:true,resolveContext:async(s,q)=>({...await routing(s,q),driveAccountId:driveId}),drive,cache,cryptoProvider:webcrypto,journal});
 const req=await request(),j=f.open();await make(j).execute(actor,req);f.close(j);
 const j2=f.open(),e=make(j2);await e.execute(actor,req);
 await assert.rejects(e.execute(actor,{...req,photos:[{...req.photos[0],caption:'new'}]}),/payload-changed/);
 driveId='drive2';await assert.rejects(e.execute(actor,req),/drive-routing-changed/);
 driveId='drive1';cache.items.clear();await assert.rejects(e.execute(actor,req),/sealed-asset-missing/);
 assert.equal(cache.writes.length,2);assert.equal(drive.writes.length,2);
});
test('separate connections serialize claims, expiry permits takeover, stale token cannot refresh or seal',t=>{
 const f=fixture(t),a=f.open(),b=f.open(),old=a.claim(actor,'r1',manifest);
 assert.throws(()=>b.claim(actor,'r1',manifest),/reservation-busy/);
 f.advance(99);a.refresh(old);f.advance(99);
 assert.throws(()=>b.claim(actor,'r1',manifest),/reservation-busy/);
 f.advance(1);const fresh=b.claim(actor,'r1',manifest);
 assert.throws(()=>a.refresh(old),/session-lease-lost/);
 assert.throws(()=>a.seal(old,{verified:4}),/session-lease-lost/);
 assert.equal(a.release(old),false);assert.throws(()=>b.seal(fresh,{verified:3}),/reservation-not-sealable/);
 assert.equal(b.seal(fresh,{verified:4}).state,'sealed');assert.equal(b.release(fresh),true);
});
test('actual process exit with active lease recovers after expiry, preserving manifest and route',t=>{
 const f=fixture(t),moduleUrl=new URL('../worker/pilots/hub-device-photos/photo-session-journal.local.mjs',import.meta.url).href;
 const code=`import {openLocalPhotoSessionJournal} from ${JSON.stringify(moduleUrl)};
 const j=openLocalPhotoSessionJournal({enabled:true,path:${JSON.stringify(f.path)},clock:()=>1000,leaseMs:100});
 j.claim(${JSON.stringify(actor)},'r1',${JSON.stringify(manifest)});process.exit(0);`;
 const child=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8'});assert.equal(child.status,0,child.stderr);
 const j=f.open();assert.throws(()=>j.claim(actor,'r1',manifest),/reservation-busy/);
 f.advance(100);assert.throws(()=>j.claim(actor,'r1',{...manifest,manifestHash:'c'.repeat(64)}),/payload-changed/);
 assert.throws(()=>j.claim(actor,'r1',{...manifest,routeHash:'c'.repeat(64)}),/drive-routing-changed/);
 const claim=j.claim(actor,'r1',manifest);assert.equal(claim.sealed,false);j.release(claim);
});
test('lease expires during ambiguous Drive write; stale executor stops, new executor verifies existing bytes',async t=>{
 const f=fixture(t),drive=store(),cache=store(),put=drive.putIfAbsent;
 const make=journal=>createLocalPhotoStorageExecutor({enabled:true,resolveContext:routing,drive,cache,cryptoProvider:webcrypto,journal});
 const req=await request();
 let expire=true;drive.putIfAbsent=async(...args)=>{await put(...args);if(expire)f.advance(100);};
 await assert.rejects(make(f.open()).execute(actor,req),/session-lease-lost/);
 assert.equal(drive.writes.length,1);assert.equal(cache.writes.length,0);
 expire=false;assert.equal((await make(f.open()).execute(actor,req)).state,'sealed');
 assert.equal(drive.writes.length,2);assert.equal(cache.writes.length,2);
});
test('recovery lock and guest permission are rechecked after restart before writes',async t=>{
 const f=fixture(t),drive=store(),cache=store();let unlocked=true,share=true;
 const make=journal=>createLocalPhotoStorageExecutor({enabled:true,resolveContext:async(s,q)=>({...await routing(s,q),writeUnlocked:unlocked,canShareWithGuests:share}),drive,cache,cryptoProvider:webcrypto,journal});
 const req=await request({destination:'living',audience:'guests'}),j=f.open();
 const put=drive.putIfAbsent;drive.putIfAbsent=async(...a)=>{await put(...a);unlocked=false;};
 await assert.rejects(make(j).execute(actor,req),/verified-primary-write/);f.close(j);
 const j2=f.open();await assert.rejects(make(j2).execute(actor,req),/verified-primary-write/);
 unlocked=true;share=false;await assert.rejects(make(j2).execute(actor,req),/guest-audience-not-authorized/);
 assert.equal(drive.writes.length,1);share=true;drive.putIfAbsent=put;
 assert.equal((await make(j2).execute(actor,req)).state,'sealed');
});
test('journal contains only scoped reservation metadata, not binary EXIF or captions; family scope isolated',async t=>{
 const f=fixture(t),h=harness({journal:f.open()}),req=await request();
 await h.executor.execute(actor,req);await h.executor.execute({...actor,family_id:'family2'},req);
 const db=new DatabaseSync(f.path),rows=db.prepare('SELECT * FROM local_photo_session_v1 ORDER BY scope').all();
 assert.equal(rows.length,2);assert.deepEqual(Object.keys(rows[0]),['scope','manifest_hash','route_hash','expected','sealed','token','expires']);
 assert.ok(rows.every(r=>r.sealed===1&&r.token===null&&r.expected===4&&r.route_hash.length===64));
 assert.ok(!JSON.stringify(rows).includes('album-folder'));assert.ok(!JSON.stringify(rows).includes('private-folder'));db.close();
});
import {encodePhotoTransportWireV2,decodePhotoTransportWireV2} from '../assets/js/v8/photo-transport-wire-v2.mjs';
const wire=form=>new Request('https://fixture.invalid/upload-v2',{method:'POST',body:form});
test('Memory and Living Room candidates roundtrip real multipart, validate, stage and seal locally',async t=>{
 const f=fixture(t),h=harness({journal:f.open()});
 for(const destination of ['memory','living']){
  const req=await request({destination,requestId:destination,fallback:true});
  const form=encodePhotoTransportWireV2(req);
  const decoded=await decodePhotoTransportWireV2(wire(form));
  assert.equal(decoded.audience,'family');assert.equal(decoded.destination,destination);
  assert.deepEqual(new Uint8Array(await decoded.photos[0].supplement.arrayBuffer()),new Uint8Array(await req.photos[0].supplement.arrayBuffer()));
  assert.equal((await h.executor.execute(actor,decoded)).state,'sealed');
 }
 assert.equal(h.drive.writes.length,4);assert.equal(h.cache.writes.length,4);
});
test('multipart rejects unexpected identity, duplicate files, absent file and oversize declaration',async()=>{
 const req=await request();
 let form=encodePhotoTransportWireV2(req);form.append('familyId','foreign');
 await assert.rejects(decodePhotoTransportWireV2(wire(form)),/unexpected-wire-part/);
 form=encodePhotoTransportWireV2(req);form.append('0.archive',req.photos[0].archive);
 await assert.rejects(decodePhotoTransportWireV2(wire(form)),/invalid-wire-part-count/);
 form=encodePhotoTransportWireV2(req);form.delete('0.supplement');
 await assert.rejects(decodePhotoTransportWireV2(wire(form)),/invalid-wire-part-count/);
 form=encodePhotoTransportWireV2(req);const h=wire(form);h.headers.set('content-length','999999999');
 await assert.rejects(decodePhotoTransportWireV2(h),/wire-byte-limit/);
});
test('wire header cannot claim server authority, guest audience still checked server-side',async t=>{
 const req=await request({destination:'living',audience:'guests'}),form=encodePhotoTransportWireV2(req);
 const header=JSON.parse(form.get('manifest'));header.familyId='family1';form.set('manifest',JSON.stringify(header));
 await assert.rejects(decodePhotoTransportWireV2(wire(form)),/invalid-wire-header/);
 const decoded=await decodePhotoTransportWireV2(wire(encodePhotoTransportWireV2(req)));
 const f=fixture(t),h=harness({journal:f.open(),resolveContext:async(s,q)=>({...await routing(s,q),canShareWithGuests:false})});
 await assert.rejects(h.executor.execute(actor,decoded),/guest-audience-not-authorized/);assert.equal(h.drive.writes.length,0);
});
test('wire allows missing optional supplement only when declared absent',async t=>{
 const req=await request();req.photos[0].supplement=null;
 const f=fixture(t),h=harness({journal:f.open()}),form=encodePhotoTransportWireV2(req);
 assert.equal(form.has('0.supplement'),false);
 const decoded=await decodePhotoTransportWireV2(wire(form));
 assert.equal(decoded.photos[0].supplement,null);assert.equal((await h.executor.execute(actor,decoded)).expected,3);
 form.append('0.supplement',new Blob(['unexpected'],{type:'application/octet-stream'}));
 await assert.rejects(decodePhotoTransportWireV2(wire(form)),/unexpected-wire-part/);
});
