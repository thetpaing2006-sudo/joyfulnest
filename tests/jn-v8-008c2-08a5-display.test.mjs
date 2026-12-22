import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DISPLAY_POLICY as P,displayDimensions,cleanDisplayWebp,prepareDisplayDerivatives,createBrowserDisplayCodec} from '../assets/js/v8/photo-display-derivatives.mjs';
import {assertMetadataFreeDisplayWebp} from '../assets/js/v8/photo-exif.mjs';
import {validateHubPhoto} from '../assets/js/v8/hub-photo-policy.mjs';

const prior=readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8');
const JPG=Buffer.from(prior.match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const WEBP=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
function archive(w=2560,h=1920){
 const b=Buffer.from(JPG);let pos=2;
 while(pos<b.length){const m=b[pos+1],n=b.readUInt16BE(pos+2);if(m===0xc0){b.writeUInt16BE(h,pos+5);b.writeUInt16BE(w,pos+7);break;}pos+=n+2;}
 return new Blob([b],{type:'image/jpeg'});
}
function chunk(kind,data){const n=Buffer.alloc(4);n.writeUInt32LE(data.length);return Buffer.concat([Buffer.from(kind),n,data,...(data.length%2?[Buffer.alloc(1)]:[])]);}
function riff(...parts){const body=Buffer.concat([Buffer.from('WEBP'),...parts]),n=Buffer.alloc(4);n.writeUInt32LE(body.length);return Buffer.concat([Buffer.from('RIFF'),n,body]);}
// Contract-only fixtures: pad an actual frame with synthetic bytes to model
// output sizes. Modified SOF/header dimensions do not represent real rasters.
function frame(w,h,size=1000){const b=Buffer.alloc(Math.max(38,size-20));WEBP.subarray(20).copy(b);b.writeUInt16LE(w,6);b.writeUInt16LE(h,8);return chunk('VP8 ',b);}
function webp(w,h,size){return riff(frame(w,h,size));}
function ext(w,h,flags){const b=Buffer.alloc(10);b[0]=flags;b.writeUIntLE(w-1,4,3);b.writeUIntLE(h-1,7,3);return chunk('VP8X',b);}
function fixture({w=2560,h=1920,viewer=[250000],thumb=[20000],custom,abort}={}){
 const count={decode:0,disposed:0,render:[],encodes:[],renderDisposed:0};
 const codec={
  async decode(){count.decode++;return {width:w,height:h,pixelsNormalized:true,dispose(){count.disposed++}};},
  async render(decoded,{width,height}){
   const i=count.render.length,sizes=i===0?viewer:thumb;count.render.push([width,height]);let j=0;
   return {width,height,srgb:true,async encode(q){count.encodes.push([i,q]);if(abort)abort();return custom?custom(width,height):new Blob([webp(width,height,sizes[j++]??sizes.at(-1))],{type:'image/webp'});},dispose(){count.renderDisposed++;}};
  }
 };
 return {codec,count};
}
const opt=(codec,more={})=>({codec,yieldControl:async()=>{},...more});
test('08A5 role policy preserves 1600px viewer for Memory/Cinematic cards and 320px thumb',()=>{
 assert.equal(P.memoryCard,'viewer');assert.equal(P.cinematic,'viewer');
 assert.deepEqual(displayDimensions(2560,1920,1600),{width:1600,height:1200});
 assert.deepEqual(displayDimensions(1920,2560,320),{width:240,height:320});
 assert.deepEqual(displayDimensions(200,100,320),{width:200,height:100});
});
test('08A5 one decode, sequential render/release, highest acceptable qualities',async()=>{
 const f=fixture({viewer:[350000,290000],thumb:[46000,38000]});
 const r=await prepareDisplayDerivatives(archive(),opt(f.codec));
 assert.equal(r.status,'target');assert.equal(r.memoryCard,'viewer');
 assert.deepEqual(f.count.render,[[1600,1200],[320,240]]);
 assert.deepEqual(f.count.encodes,[[0,.90],[0,.86],[1,.84],[1,.80]]);
 assert.equal(f.count.decode,1);assert.equal(f.count.disposed,1);assert.equal(f.count.renderDisposed,2);
 assert.equal(r.viewer.quality,.86);assert.equal(r.thumbnail.quality,.80);
 assert.equal(assertMetadataFreeDisplayWebp(await r.viewer.blob.arrayBuffer()),true);
 assert.equal(assertMetadataFreeDisplayWebp(await r.thumbnail.blob.arrayBuffer()),true);
});
test('08A5 oversized result review-only at fixed resolution and quality floor',async()=>{
 const f=fixture({viewer:[550000,500000,450000,400000],thumb:[50000,48000,45000,42000]});
 const r=await prepareDisplayDerivatives(archive(),opt(f.codec));
 assert.equal(r.status,'review');assert.equal(r.viewer.quality,.78);assert.equal(r.thumbnail.quality,.72);
 assert.equal(r.viewer.width,1600);assert.equal(r.thumbnail.width,320);
 const bad=fixture({viewer:[700000]});
 await assert.rejects(prepareDisplayDerivatives(archive(),opt(bad.codec)),/display-size-review-required/);
 assert.equal(bad.count.disposed,1);assert.equal(bad.count.renderDisposed,1);
});
test('08A5 small archives not upscaled; old Hub limit remains unchanged',async()=>{
 const f=fixture({w:200,h:100});const r=await prepareDisplayDerivatives(archive(200,100),opt(f.codec));
 assert.deepEqual(f.count.render,[[200,100],[200,100]]);
 assert.equal(r.viewer.width,200);assert.equal(r.thumbnail.width,200);
 assert.throws(()=>validateHubPhoto(webp(1600,1200,200000)),/dimensions/);
});
test('08A5 exact encoder EXIF and XMP removal preserves frame and strips flags',()=>{
 const image=frame(1600,1200,1000),data=riff(ext(1600,1200,12),image,chunk('EXIF',Buffer.from('PRIVATE-EXIF')),chunk('XMP ',Buffer.from('PRIVATE-XMP')));
 const r=cleanDisplayWebp(data,{width:1600,height:1200});
 assert.deepEqual(r.removedMetadata,{exif:true,xmp:true});assert.equal(Buffer.from(r.bytes).includes(Buffer.from('PRIVATE-')),false);
 assert.deepEqual(Buffer.from(r.bytes),riff(ext(1600,1200,0),image));assert.equal(assertMetadataFreeDisplayWebp(r.bytes),true);
});
test('08A5 fail closed for ICC, alpha, animation, unknown chunk and lying dimensions',()=>{
 const image=frame(1600,1200,1000),target={width:1600,height:1200};
 for(const flag of [32,16,2,128])assert.throws(()=>cleanDisplayWebp(riff(ext(1600,1200,flag),image),target),/extended-flags/);
 assert.throws(()=>cleanDisplayWebp(riff(image,chunk('ICCP',Buffer.from('x'))),target),/forbidden-chunk/);
 assert.throws(()=>cleanDisplayWebp(riff(image,chunk('JUNK',Buffer.from('x'))),target),/forbidden-chunk/);
 assert.throws(()=>cleanDisplayWebp(riff(ext(1600,1201,0),image),target),/canvas-dimensions/);
 assert.throws(()=>cleanDisplayWebp(webp(1599,1200,1000),target),/output-dimensions/);
});
test('08A5 malformed sizes/metadata flags/duplicate images are rejected',()=>{
 const image=frame(1600,1200,1000),target={width:1600,height:1200};
 assert.throws(()=>cleanDisplayWebp(riff(ext(1600,1200,8),image),target),/metadata-flags/);
 assert.throws(()=>cleanDisplayWebp(riff(image,chunk('EXIF',Buffer.from('x'))),target),/metadata-layout/);
 assert.throws(()=>cleanDisplayWebp(riff(ext(1600,1200,8),image,chunk('EXIF',Buffer.from('a')),chunk('EXIF',Buffer.from('b'))),target),/duplicate/);
 assert.throws(()=>cleanDisplayWebp(riff(image,image),target),/vp8-frame/);
 const invalid=webp(1600,1200,1000);invalid.writeUInt32LE(1,4);assert.throws(()=>cleanDisplayWebp(invalid,target),/container/);
});
test('08A5 unsupported Safari WebP encoder PNG fallback rejected cleanly',async()=>{
 const f=fixture({custom:()=>new Blob(['png'],{type:'image/png'})});
 await assert.rejects(prepareDisplayDerivatives(archive(),opt(f.codec)),/webp-encoder-unavailable/);
 assert.equal(f.count.renderDisposed,1);assert.equal(f.count.disposed,1);
});
test('08A5 cancel discards incomplete batch and disposes objects',async()=>{
 const c=new AbortController(),f=fixture({abort:()=>c.abort()});
 await assert.rejects(prepareDisplayDerivatives(archive(),opt(f.codec,{signal:c.signal})),/cancelled/);
 assert.equal(f.count.disposed,1);assert.equal(f.count.renderDisposed,1);
});
test('08A5 reject raw/non-archive dimensions before decode',async()=>{
 const f=fixture();
 await assert.rejects(prepareDisplayDerivatives(archive(4000,3000),opt(f.codec)),/archive-dimensions/);
 await assert.rejects(prepareDisplayDerivatives(new Blob([WEBP],{type:'image/jpeg'}),opt(f.codec)),/archive-jpeg-required/);
 assert.equal(f.count.decode,0);
});
test('08A5 browser codec one bitmap, two sRGB canvases, real WebP MIME and cleanup',async()=>{
 const canvases=[];let closed=0;
 const codec=createBrowserDisplayCodec({bitmapFactory:async()=>({width:2560,height:1920,close(){closed++}}),canvasFactory:()=>{
  const canvas={width:0,height:0,getContext(type,opts){assert.equal(type,'2d');assert.equal(opts.colorSpace,'srgb');assert.equal(opts.alpha,false);return {getContextAttributes:()=>({colorSpace:'srgb'}),drawImage(){}};},
   toBlob(fn,mime){assert.equal(mime,'image/webp');fn(new Blob([webp(this.width,this.height,1000)],{type:mime}));}};
  canvases.push(canvas);return canvas;
 }});
 const r=await prepareDisplayDerivatives(archive(),opt(codec));
 assert.equal(r.status,'target');assert.equal(closed,1);assert.equal(canvases.length,2);assert.ok(canvases.every(x=>x.width===1&&x.height===1));
});
test('08A5R2 explicit JPEG-only fallback on MIME mismatch, never target-ready',async()=>{
 const f=fixture();
 const render=f.codec.render;f.codec.render=async(...args)=>{
  const r=await render(...args);
  r.encode=async(_,mime)=>mime==='image/webp'?new Blob(['png'],{type:'image/png'}):archive(r.width,r.height);
  return r;
 };
 const result=await prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true}));
 assert.equal(result.status,'review');assert.equal(result.viewer.mime,'image/jpeg');assert.equal(result.thumbnail.mime,'image/jpeg');
 assert.equal(result.viewer.fallbackReason,'webp-mime:image/png');assert.equal(result.viewer.status,'review');
 assert.equal(result.viewer.removedMetadata.jpegSegments,1); // fixture APP13
 const bytes=new Uint8Array(await result.viewer.blob.arrayBuffer());assert.equal(bytes[0],255);assert.equal(bytes[1],216);
});
test('08A5R2 strict legacy WebP path remains fail-closed, malformed WebP not bypassed',async()=>{
 const bad=fixture({custom:()=>new Blob(['not webp'],{type:'image/webp'})});
 await assert.rejects(prepareDisplayDerivatives(archive(),opt(bad.codec,{allowJpegFallback:true})),/webp-size/);
 const good=fixture();const result=await prepareDisplayDerivatives(archive(),opt(good.codec,{allowJpegFallback:true}));
 assert.equal(result.viewer.mime,'image/webp');assert.equal(result.status,'target');assert.equal(result.viewer.fallbackReason,null);
});

function extendedEncoderFixture(makeWebp,makeJpeg=(w,h)=>archive(w,h)){
 const f=fixture(),encodeCalls=[];
 const render=f.codec.render;f.codec.render=async(...args)=>{
  const r=await render(...args);r.encode=async(_,mime)=>{encodeCalls.push(mime);return mime==='image/webp'?new Blob([makeWebp(r.width,r.height)],{type:mime}):makeJpeg(r.width,r.height);};return r;
 };
 return {...f,encodeCalls};
}
test('08DR1 opt-in fresh JPEG fallback for static WebP ICC signalling; strict sanitizer unchanged',async()=>{
 const make=(w,h)=>riff(ext(w,h,32),chunk('ICCP',Buffer.from('encoder ICC profile')),frame(w,h));
 const f=extendedEncoderFixture(make);const r=await prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true}));
 assert.equal(r.status,'review');assert.equal(r.viewer.mime,'image/jpeg');assert.equal(r.thumbnail.mime,'image/jpeg');
 assert.equal(r.viewer.fallbackReason,'webp-static-extended-flags');
 assert.deepEqual(f.encodeCalls,['image/webp','image/jpeg','image/webp','image/jpeg']);
 assert.throws(()=>cleanDisplayWebp(make(1600,1200),{width:1600,height:1200}),/webp-extended-flags/);
 assert.equal(Buffer.from(await r.viewer.blob.arrayBuffer()).includes(Buffer.from('encoder ICC profile')),false);
});
test('08DR1 explicit fallback for opaque-canvas static WebP alpha signalling',async()=>{
 const f=extendedEncoderFixture((w,h)=>riff(ext(w,h,16),chunk('ALPH',Buffer.from([0,255])),frame(w,h)));
 const r=await prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true}));
 assert.equal(r.viewer.mime,'image/jpeg');assert.equal(r.thumbnail.status,'review');
});
test('08DR1 fallback disabled keeps strict WebP rejection',async()=>{
 const f=extendedEncoderFixture((w,h)=>riff(ext(w,h,32),chunk('ICCP',Buffer.from('profile')),frame(w,h)));
 await assert.rejects(prepareDisplayDerivatives(archive(),opt(f.codec)),/webp-extended-flags/);
 assert.deepEqual(f.encodeCalls,['image/webp']);
});
test('08DR1 malformed, reserved, animated and missing ICC chunks never trigger fallback',async()=>{
 for(const make of [
  (w,h)=>riff(ext(w,h,32),frame(w,h)),
  (w,h)=>riff(ext(w,h,34),chunk('ICCP',Buffer.from('profile')),frame(w,h)),
  (w,h)=>riff(ext(w,h,160),chunk('ICCP',Buffer.from('profile')),frame(w,h)),
  (w,h)=>riff(ext(w+1,h,32),chunk('ICCP',Buffer.from('profile')),frame(w,h)),
  (w,h)=>riff(ext(w,h,32),chunk('ICCP',Buffer.from('profile')),frame(w,h),chunk('JUNK',Buffer.from('x')))
 ]){
  const f=extendedEncoderFixture(make);
  await assert.rejects(prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true})),/webp-extended-flags/);
  assert.deepEqual(f.encodeCalls,['image/webp']);
 }
});
test('08DR1 fresh JPEG is independently validated and cannot retain ICC APP2',async()=>{
 const f=extendedEncoderFixture((w,h)=>riff(ext(w,h,32),chunk('ICCP',Buffer.from('profile')),frame(w,h)),async(w,h)=>{
  const b=Buffer.from(await archive(w,h).arrayBuffer()),app2=Buffer.from([255,226,0,5,73,67,67]);
  return new Blob([b.subarray(0,2),app2,b.subarray(2)],{type:'image/jpeg'});
 });
 await assert.rejects(prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true})),/display-jpeg-app2-review-required/);
 assert.deepEqual(f.encodeCalls,['image/webp','image/jpeg']);
});

import {inspectDisplayEncoderProfile,removeMatchingDisplayEncoderProfile} from '../assets/js/v8/photo-display-encoder-profile.mjs';
import {cleanMetadataFreeDisplayJpeg} from '../assets/js/v8/photo-exif.mjs';
// Synthetic structurally bounded RGB profile; not a claim of real ICC color
// calibration. Browser-codec tests model equality with the synthetic canvas.
function rgbProfile(tweak=0){
 const p=Buffer.alloc(160);p.writeUInt32BE(p.length,0);p[8]=4;p.write('mntr',12);p.write('RGB ',16);p.write('XYZ ',20);p.write('acsp',36);p.writeUInt32BE(1,128);p.write('desc',132);p.writeUInt32BE(144,136);p.writeUInt32BE(16,140);p.write('text',144);p[152]=tweak;return p;
}
function iccWebp(w,h,profile=rgbProfile()){return riff(ext(w,h,32),chunk('ICCP',profile),frame(w,h));}
function app2Part(profile,seq=1,count=1){
 const payload=Buffer.concat([Buffer.from('ICC_PROFILE\0'),Buffer.from([seq,count]),profile]),size=Buffer.alloc(2);
 size.writeUInt16BE(payload.length+2);return Buffer.concat([Buffer.from([255,226]),size,payload]);
}
async function iccJpeg(w,h,profile=rgbProfile(),parts=1){
 const b=Buffer.from(await archive(w,h).arrayBuffer());
 const segments=parts===1?[app2Part(profile)]:[app2Part(profile.subarray(0,80),1,2),app2Part(profile.subarray(80),2,2)];
 return Buffer.concat([b.subarray(0,2),...segments,b.subarray(2)]);
}
test('08DR2 WebP profile removed only on exact independent profile match and strict gate still rejects original',()=>{
 const actual=iccWebp(1600,1200),known=iccWebp(8,8);
 assert.throws(()=>cleanDisplayWebp(actual,{width:1600,height:1200}),/webp-extended-flags/);
 const clean=removeMatchingDisplayEncoderProfile(actual,known,'image/webp');
 assert.notEqual(clean,actual);assert.equal(Buffer.from(clean).includes(Buffer.from('ICCP')),false);
 assert.equal(cleanDisplayWebp(clean,{width:1600,height:1200}).bytes.length,clean.length);
 assert.equal(removeMatchingDisplayEncoderProfile(actual,iccWebp(8,8,rgbProfile(1)),'image/webp'),actual);
});
test('08DR2 JPEG multipart profile match removes only known ICC segments; strict sanitizer still rejects original',async()=>{
 const actual=await iccJpeg(1600,1200,rgbProfile(),2),known=await iccJpeg(8,8);
 assert.throws(()=>cleanMetadataFreeDisplayJpeg(actual,{width:1600,height:1200}),/display-jpeg-app2-review-required/);
 const clean=removeMatchingDisplayEncoderProfile(actual,known,'image/jpeg');
 assert.equal(Buffer.from(clean).includes(Buffer.from('ICC_PROFILE')),false);
 assert.equal(cleanMetadataFreeDisplayJpeg(clean,{width:1600,height:1200}).removedMetadata.jpegSegments,1);
 assert.equal(removeMatchingDisplayEncoderProfile(actual,await iccJpeg(8,8,rgbProfile(1)),'image/jpeg'),actual);
});
test('08DR2 malformed profile, extra APP2, duplicate and inconsistent ICC segments fail closed',async()=>{
 const profile=rgbProfile(),bad=Buffer.from(profile);bad.writeUInt32BE(200,140);
 assert.equal(inspectDisplayEncoderProfile(iccWebp(8,8,bad),'image/webp'),null);
 const raw=Buffer.from(await archive(8,8).arrayBuffer());
 for(const segments of [
  [app2Part(profile,2,2)], [app2Part(profile,1,2),app2Part(profile,1,2)],
  [app2Part(profile),Buffer.from([255,226,0,5,1,2,3])]
 ]){
  const b=Buffer.concat([raw.subarray(0,2),...segments,raw.subarray(2)]);
  assert.equal(inspectDisplayEncoderProfile(b,'image/jpeg'),null);
 }
});
function profileBrowserCodec({profileFor=(w,h)=>rgbProfile(),color='srgb',webpMime='image/webp'}={}){
 const canvases=[],encodes=[];
 const codec=createBrowserDisplayCodec({bitmapFactory:async()=>({width:2560,height:1920,close(){}}),canvasFactory:()=>{
  const canvas={width:0,height:0,getContext(type,options){assert.deepEqual(options,{colorSpace:'srgb',alpha:false});return {getContextAttributes:()=>({colorSpace:color}),drawImage(){},fillRect(){}};},
   toBlob(fn,mime,q){const w=this.width,h=this.height;encodes.push([w,h,mime,q]);if(mime==='image/webp'){fn(new Blob([iccWebp(w,h,profileFor(w,h,mime))],{type:webpMime}));}else iccJpeg(w,h,profileFor(w,h,mime)).then(b=>fn(new Blob([b],{type:mime})));}};
  canvases.push(canvas);return canvas;
 }});
 return {codec,canvases,encodes};
}
test('08DR2 actual browser adapter keeps verified WebP first with independent sRGB references',async()=>{
 const f=profileBrowserCodec();const r=await prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true}));
 assert.equal(r.status,'target');assert.equal(r.viewer.mime,'image/webp');assert.equal(r.thumbnail.mime,'image/webp');
 assert.equal(f.encodes.filter(e=>e[0]===8&&e[1]===8).length,2);
 assert.ok(f.canvases.every(x=>x.width===1&&x.height===1));
 for(const kind of ['viewer','thumbnail'])assert.equal(assertMetadataFreeDisplayWebp(await r[kind].blob.arrayBuffer()),true);
});
test('08DR2 native JPEG fallback may remove independently matching encoder ICC, remains review',async()=>{
 const f=profileBrowserCodec({webpMime:'image/png'});const r=await prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true}));
 assert.equal(r.status,'review');assert.equal(r.viewer.mime,'image/jpeg');assert.equal(r.thumbnail.mime,'image/jpeg');
 for(const kind of ['viewer','thumbnail']){const b=await r[kind].blob.arrayBuffer();assert.equal(Buffer.from(b).includes(Buffer.from('ICC_PROFILE')),false);cleanMetadataFreeDisplayJpeg(b,r[kind]);}
});
test('08DR2 mismatching actual/reference profile and unreported canvas color reject instead of stripping',async()=>{
 for(const f of [profileBrowserCodec({profileFor:w=>rgbProfile(w===8?0:1)}),profileBrowserCodec({color:null})]){
  await assert.rejects(prepareDisplayDerivatives(archive(),opt(f.codec,{allowJpegFallback:true})),/display-jpeg-app2-review-required|non-srgb-canvas/);
  assert.ok(f.canvases.every(x=>x.width===1&&x.height===1));
 }
});
