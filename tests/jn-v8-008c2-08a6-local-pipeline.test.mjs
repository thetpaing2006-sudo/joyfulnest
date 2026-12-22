import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {prepareLocalPhoto,runLocalPhotoQueue} from '../assets/js/v8/photo-local-pipeline.mjs';
const prior=readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8');
const jpeg=Buffer.from(prior.match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
function fixtures(){
 const record={decodes:0,disposes:0,active:0,peak:0};
 const codec=(type)=>({
  async decode(){record.decodes++;record.active++;record.peak=Math.max(record.peak,record.active);return {width:32,height:24,pixelsNormalized:true,dispose(){record.disposes++;record.active--;}};},
  async render(_,target){return {...target,srgb:true,opaque:true,async encode(){if(type==='image/jpeg')return new Blob([jpeg],{type});
   const b=Buffer.from(webp);b.writeUInt16LE(target.width,26);b.writeUInt16LE(target.height,28);
   return new Blob([b],{type});},dispose(){}};}
 });
 return {record,opts:{cryptoProvider:webcrypto,archiveCodec:codec('image/jpeg'),displayCodec:codec('image/webp')}};
}
const original=()=>new Blob([jpeg],{type:'image/jpeg'});
const compound=()=>new Blob([jpeg,jpeg],{type:'image/jpeg'});
test('08A6 private supplement and cache candidates separate; compound is review-only',async()=>{
 const f=fixtures();const r=await prepareLocalPhoto(compound(),{...f.opts,allowMetadataReview:true});
 assert.equal(r.productionReady,false);assert.equal(r.status,'review');
 assert.ok(r.reviewReasons.includes('source-trailing-private-review'));
 assert.equal(r.privateAssets.verification.trailingBytes,jpeg.length);
 assert.equal(r.privateAssets.verification.sourceVerified,true);
 assert.equal(r.privateAssets.supplement.type,'application/octet-stream');
 assert.equal(r.cacheCandidates.viewer.type,'image/webp');assert.equal(r.cacheCandidates.memoryCard,'viewer');
 assert.ok(!('sourceHash' in r.cacheCandidates));assert.equal(f.record.peak,1);assert.equal(f.record.active,0);
});
test('08A6 trailing guard remains strict by default and no native HEIC activation',async()=>{
 const f=fixtures();
 await assert.rejects(prepareLocalPhoto(compound(),f.opts),/source-trailing-review-required/);
 await assert.rejects(prepareLocalPhoto(new Blob(['heic']),f.opts),/local-jpeg-only/);
 assert.equal(f.record.decodes,0);
});
test('08A7 sequential queue identifies completed local duplicate only, no global authority',async()=>{
 const f=fixtures(),events=[];
 const r=await runLocalPhotoQueue([original(),original(),compound()],{...f.opts,allowMetadataReview:true,onProgress:e=>events.push(e)});
 assert.deepEqual(r.results.map(x=>x.status),['review','duplicate-local','review']);
 assert.equal(f.record.peak,1);assert.equal(f.record.active,0);assert.equal(f.record.decodes,4);
 assert.ok(events.some(e=>e.stage==='private-supplement'));assert.equal(r.productionReady,false);
});
test('08A7 cancellation skips later files and returns no partial artifact for cancelled item',async()=>{
 const f=fixtures(),c=new AbortController();
 const r=await runLocalPhotoQueue([original(),compound()],{...f.opts,signal:c.signal,onProgress:e=>{if(e.stage==='archive'&&e.phase==='encoding')c.abort();}});
 assert.deepEqual(r.results.map(x=>x.status),['cancelled','cancelled']);assert.ok(r.results.every(x=>!x.result));assert.equal(f.record.active,0);
});
test('08A7 failing item does not count as duplicate and invalid file counts rejected',async()=>{
 const f=fixtures();
 const r=await runLocalPhotoQueue([compound(),compound(),original()],f.opts);
 assert.deepEqual(r.results.map(x=>x.status),['error','error','review']);
 await assert.rejects(runLocalPhotoQueue([],f.opts),/photo-count/);
 await assert.rejects(runLocalPhotoQueue(Array(10).fill(original()),f.opts),/photo-count/);
});
