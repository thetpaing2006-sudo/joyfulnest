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
test('08A8 memory transport derives authority server-side and separates Drive and cache roles',async()=>{
 const req=await request(),plan=await planPhotoTransportV2(actor,req,opts);
 assert.equal(plan.manifest.audience,'family');assert.equal(plan.manifest.albumId,'album1');
 assert.deepEqual(plan.planned[0].drive.map(x=>x.role),['archive','privateSupplement']);
 assert.deepEqual(plan.planned[0].cache.map(x=>x.role),['viewer','thumbnail']);
 assert.equal(plan.planned[0].supplementVerified,true);assert.equal(plan.productionReady,false);
 assert.equal('sourceHash' in req.photos[0],false);assert.ok(!JSON.stringify(publicPhotoPlanSummary(plan)).includes('privateSupplement'));
});
test('08A9 living room explicit guest audience requires separate authorization',async()=>{
 const req=await request({destination:'living',audience:'guests'});
 await assert.rejects(planPhotoTransportV2(actor,req,{...opts,resolveContext:async(s,q)=>({...await auth(s,q),canShareWithGuests:false})}),/guest-audience/);
 const plan=await planPhotoTransportV2(actor,req,opts);
 assert.equal(plan.manifest.audience,'guests');assert.equal(plan.manifest.albumId,null);
});
test('08A9 default disabled, guest/connected family cannot write, wrong album rejected',async()=>{
 const req=await request();
 await assert.rejects(planPhotoTransportV2(actor,req),/v2-disabled/);
 await assert.rejects(planPhotoTransportV2({...actor,role:'guest'},req,opts),/primary-membership/);
 await assert.rejects(planPhotoTransportV2(actor,req,{...opts,resolveContext:async(s,q)=>({...await auth(s,q),primaryFamilyId:'other'})}),/verified-primary-write/);
 await assert.rejects(planPhotoTransportV2(actor,req,{...opts,resolveContext:async(s,q)=>({...await auth(s,q),albumFamilyId:'other'})}),/album-scope/);
 await assert.rejects(planPhotoTransportV2(actor,{...req,familyId:'other'},opts),/invalid-envelope/);
});
test('08A10 fallback explicit, raw EXIF and metadata never accepted in cache',async()=>{
 const req=await request({fallback:true});
 await assert.rejects(planPhotoTransportV2(actor,req,{...opts,allowJpegFallback:false}),/invalid-asset/);
 const plan=await planPhotoTransportV2(actor,req,opts);assert.ok(plan.planned[0].reviewReasons.includes('viewer-jpeg-fallback'));
 const modified={...req,photos:[{...req.photos[0],viewer:new Blob([JPEG],{type:'image/jpeg'})}]};
 await assert.rejects(planPhotoTransportV2(actor,modified,opts),/display-metadata-or-noncanonical/);
});
test('08A10 corrupted supplement rejected and duplicate archive detected',async()=>{
 const req=await request(),photo=req.photos[0],bad=new Uint8Array(await photo.supplement.arrayBuffer());bad[bad.length-1]^=1;
 await assert.rejects(planPhotoTransportV2(actor,{...req,photos:[{...photo,supplement:new Blob([bad],{type:'application/octet-stream'})}]},opts),/trailing-hash-mismatch/);
 await assert.rejects(planPhotoTransportV2(actor,{...req,photos:[photo,photo]},opts),/duplicate-archive-in-batch/);
});
test('08A10 local ledger validates readback, binds retries, isolates family and fails closed before seal',async()=>{
 const req=await request(),plan=await planPhotoTransportV2(actor,req,opts),ledger=createLocalPhotoReservationLedger({cryptoProvider:webcrypto});
 assert.equal(ledger.reserve(plan).state,'reserved');assert.equal(ledger.reserve(plan).expected,4);
 assert.throws(()=>ledger.seal(actor,'r1',{writeUnlocked:true}),/not-sealable/);
 assert.throws(()=>ledger.inspect({...actor,family_id:'other'},'r1'),/not-found/);
 const changed=await planPhotoTransportV2(actor,{...req,photos:[{...req.photos[0],caption:'changed'}]},opts);
 assert.throws(()=>ledger.reserve(changed),/payload-changed/);
 for(const storage of ['drive','cache'])for(const item of plan.planned[0][storage]){
  const bytes=new Uint8Array(item.bytes);bytes[0]^=1;
  await assert.rejects(ledger.recordReadback(actor,'r1',{index:0,storage,role:item.role,bytes}),/readback-hash-mismatch/);
  await ledger.recordReadback(actor,'r1',{index:0,storage,role:item.role,bytes:item.bytes});
 }
 assert.equal(ledger.inspect(actor,'r1').state,'verified');
 assert.throws(()=>ledger.seal(actor,'r1'),/not-sealable/);
 assert.equal(ledger.seal(actor,'r1',{writeUnlocked:true}).state,'sealed');
 assert.equal(ledger.reserve(plan).state,'sealed');
});
