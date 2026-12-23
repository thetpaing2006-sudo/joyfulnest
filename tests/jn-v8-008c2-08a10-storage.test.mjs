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
test('local storage defaults off and requires server verified private folder routing',async()=>{
 const req=await request();
 await assert.rejects(createLocalPhotoStorageExecutor().execute(actor,req),/local-storage-disabled/);
 const h=harness({resolveContext:async(s,q)=>({...await routing(s,q),privateFolderRestricted:false})});
 await assert.rejects(h.executor.execute(actor,req),/verified-drive-routing/);
 assert.equal(h.drive.writes.length,0);
});
test('Drive archive and private supplement staged separately before cache; receipt contains no paths or private hashes',async()=>{
 const h=harness(),req=await request(),result=await h.executor.execute(actor,req);
 assert.deepEqual(result,{state:'sealed',verified:4,expected:4,productionReady:false,published:false});
 assert.deepEqual(h.drive.writes.map(w=>w.loc.folderId),['album-folder','private-folder']);
 assert.deepEqual(h.cache.writes.map(w=>w.loc.key.split('/').at(-1)),['viewer','thumbnail']);
 assert.ok(!JSON.stringify(result).includes('private'));
 await h.executor.execute(actor,req);assert.equal(h.drive.writes.length,2);assert.equal(h.cache.writes.length,2);
});
test('R2 outage leaves verified Drive assets intact; retry does not rewrite existing objects',async()=>{
 const drive=store(),cache=store(),put=cache.putIfAbsent;let fail=true;
 cache.putIfAbsent=async(...a)=>{if(fail)throw Error('private error detail');return put(...a);};
 const executor=createLocalPhotoStorageExecutor({enabled:true,resolveContext:routing,drive,cache,cryptoProvider:webcrypto});
 const req=await request();
 await assert.rejects(executor.execute(actor,req),/^Error: storage-adapter-failed$/);
 assert.equal(drive.writes.length,2);assert.equal(cache.writes.length,0);
 fail=false;assert.equal((await executor.execute(actor,req)).state,'sealed');assert.equal(drive.writes.length,2);
});
test('failed readback or corrupt existing bytes fail closed without replacement',async()=>{
 const h=harness(),req=await request(),put=h.drive.putIfAbsent;
 h.drive.putIfAbsent=async(loc,b,m)=>{await put(loc,b,m);h.drive.items.get(JSON.stringify(loc))[0]^=1;};
 await assert.rejects(h.executor.execute(actor,req),/storage-readback-mismatch/);
 await assert.rejects(h.executor.execute(actor,req),/storage-readback-mismatch/);
 assert.equal(h.drive.writes.length,1);assert.equal(h.cache.writes.length,0);
});
test('retry rejects changed payload and pinned Drive account change',async()=>{
 let account='drive1';const h=harness({resolveContext:async(s,q)=>({...await routing(s,q),driveAccountId:account})}),req=await request();
 await h.executor.execute(actor,req);
 await assert.rejects(h.executor.execute(actor,{...req,photos:[{...req.photos[0],caption:'different'}]}),/payload-changed/);
 account='drive2';await assert.rejects(h.executor.execute(actor,req),/drive-routing-changed/);
 assert.equal(h.drive.writes.length,2);
});
test('write lock during staging blocks all subsequent writes and seal, including guest authority',async()=>{
 let unlocked=true;
 const h=harness({resolveContext:async(s,q)=>({...await routing(s,q),writeUnlocked:unlocked})}),req=await request();
 const put=h.drive.putIfAbsent;h.drive.putIfAbsent=async(...args)=>{await put(...args);unlocked=false;};
 await assert.rejects(h.executor.execute(actor,req),/verified-primary-write/);assert.equal(h.drive.writes.length,1);assert.equal(h.cache.writes.length,0);
 unlocked=true;h.drive.putIfAbsent=put;assert.equal((await h.executor.execute(actor,req)).state,'sealed');
 await assert.rejects(h.executor.execute({...actor,role:'guest'},req),/invalid-storage-scope/);
});
test('sealed missing object fails closed and a simultaneous retry is rejected',async()=>{
 const h=harness(),req=await request(),run=h.executor.execute(actor,req);
 await assert.rejects(h.executor.execute(actor,req),/reservation-busy/);await run;
 h.cache.items.clear();
 await assert.rejects(h.executor.execute(actor,req),/sealed-asset-missing/);assert.equal(h.cache.writes.length,2);
});
test('JPEG fallback stays opt-in and cross-family keys are separate',async()=>{
 const h=harness(),req=await request({fallback:true});
 await h.executor.execute(actor,req);
 await h.executor.execute({...actor,family_id:'family2'},req);
 assert.equal(h.drive.items.size,4);assert.equal(h.cache.items.size,4);
 const denied=harness({allowJpegFallback:false});
 await assert.rejects(denied.executor.execute(actor,req),/invalid-asset/);assert.equal(denied.drive.writes.length,0);
});
test('ambiguous write acknowledgement is retried by reading the existing asset, not duplicating it',async()=>{
 const h=harness(),req=await request(),put=h.drive.putIfAbsent;let fail=true;
 h.drive.putIfAbsent=async(...a)=>{await put(...a);if(fail)throw Error('network');};
 await assert.rejects(h.executor.execute(actor,req),/storage-adapter-failed/);
 assert.equal(h.drive.writes.length,1);
 fail=false;assert.equal((await h.executor.execute(actor,req)).state,'sealed');assert.equal(h.drive.writes.length,2);
});
test('guest sharing revoked during readback prevents seal even after all objects were written',async()=>{
 let share=true;const h=harness({resolveContext:async(s,q)=>({...await routing(s,q),canShareWithGuests:share})});
 const req=await request({destination:'living',audience:'guests'}),read=h.cache.read;
 h.cache.read=async(loc)=>{const result=await read(loc);if(result&&loc.key.endsWith('/thumbnail'))share=false;return result;};
 await assert.rejects(h.executor.execute(actor,req),/guest-audience-not-authorized/);
 assert.equal(h.drive.writes.length,2);assert.equal(h.cache.writes.length,2);
 share=true;h.cache.read=read;assert.equal((await h.executor.execute(actor,req)).state,'sealed');
 assert.equal(h.cache.writes.length,2);
});
test('transient read error is not treated as object absence',async()=>{
 const h=harness(),req=await request(),read=h.drive.read;
 h.drive.read=async()=>{throw Error('timeout');};
 await assert.rejects(h.executor.execute(actor,req),/storage-adapter-failed/);assert.equal(h.drive.writes.length,0);
 h.drive.read=read;assert.equal((await h.executor.execute(actor,req)).state,'sealed');
});


for(const mode of ['confirmed','denied','unavailable']){
 test(`B2.05I duplicate retirement: ${mode}`,async()=>{
  const drive=store(),cache=store();
  let retireCalls=0,claimCalls=0;

  const journal={
   async claim(){claimCalls++;throw Error('unexpected claim')},
   async refresh(){},
   async seal(){},
   async release(){},
   async rejectDuplicateUnstarted(s,r,receipt){
    retireCalls++;
    assert.equal(receipt.kind,'duplicate-archive');
    assert.equal(receipt.payloadHash,'a'.repeat(64));
    assert.deepEqual(receipt.duplicateIndices,[0]);
    if(mode==='unavailable')throw Error('journal unavailable');
    return mode==='confirmed';
   }
  };

  const executor=createLocalPhotoStorageExecutor({
   enabled:true,resolveContext:routing,drive,cache,
   cryptoProvider:webcrypto,journal,
   rejectionFingerprint:async()=>'a'.repeat(64),
   duplicatePreflight:async hashes=>{
    assert.equal(hashes.length,1);
    assert.match(hashes[0],/^[0-9a-f]{64}$/);
    return {
     state:'unstarted',checked:true,duplicateIndices:[0]
    };
   }
  });

  await assert.rejects(
   executor.execute(actor,await request()),
   e=>{
    assert.equal(e.code,'duplicate-publication-archive');
    assert.deepEqual(e.duplicateIndices,[0]);
    assert.equal(e.draftUnlockAllowed,mode==='confirmed');
    return true;
   }
  );

  assert.equal(retireCalls,1);
  assert.equal(claimCalls,0);
  assert.equal(drive.writes.length,0);
  assert.equal(cache.writes.length,0);
 });
}

test('B2.05I duplicate lookup never runs without authorization',async()=>{
 const drive=store(),cache=store();
 let checks=0;

 const executor=createLocalPhotoStorageExecutor({
  enabled:true,drive,cache,cryptoProvider:webcrypto,
  resolveContext:async(s,q)=>({
   ...await routing(s,q),writeUnlocked:false
  }),
  duplicatePreflight:async()=>{
   checks++;
   throw Error('unexpected duplicate lookup');
  }
 });

 await assert.rejects(
  executor.execute(actor,await request()),
  /verified-primary-write-required/
 );

 assert.equal(checks,0);
 assert.equal(drive.writes.length,0);
 assert.equal(cache.writes.length,0);
});
