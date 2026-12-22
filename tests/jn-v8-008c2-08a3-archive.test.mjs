import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ARCHIVE_POLICY as P,archiveDimensions,inspectRasterHeader,prepareArchivePhoto,createBrowserArchiveCodec,createPhotoPickerTiming,PhotoArchiveError} from '../assets/js/v8/photo-archive.mjs';
import {extractPhotoExif} from '../assets/js/v8/photo-exif.mjs';
// Actual JPEG bytes from the 08A.2 synthetic fixture. Contract-size tests add
// harmless APP2 padding to simulate sizes; those are not compression benchmarks.
const sourceTest=readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8');
const JPG=Buffer.from(sourceTest.match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
function sizedJpeg(bytes=JPG.length,w=32,h=24){
 const jpeg=Buffer.from(JPG);let p=2;
 while(p<jpeg.length){const marker=jpeg[p+1],n=jpeg.readUInt16BE(p+2);if(marker===0xc0||marker===0xc2){jpeg.writeUInt16BE(h,p+5);jpeg.writeUInt16BE(w,p+7);break;}p+=n+2;}
 const parts=[jpeg.subarray(0,2)];let remain=Math.max(0,bytes-jpeg.length);
 while(remain>=4){const size=Math.min(remain,65533);const part=Buffer.alloc(size);part[0]=255;part[1]=226;part.writeUInt16BE(size-2,2);parts.push(part);remain-=size;}
 parts.push(jpeg.subarray(2));return Buffer.concat(parts);
}
function source(size=3_000_000,w=32,h=24){return new Blob([sizedJpeg(size,w,h)],{type:'image/jpeg'});}
function withExif(jpeg,orientation=6,unknown=false){
 // little-endian IFD0: orientation and one retained ASCII camera brand.
 const tiff=Buffer.alloc(8+2+3*12+4+16);tiff.write('II');tiff.writeUInt16LE(42,2);tiff.writeUInt32LE(8,4);tiff.writeUInt16LE(3,8);
 const e=(p,tag,type,n,val)=>{tiff.writeUInt16LE(tag,p);tiff.writeUInt16LE(type,p+2);tiff.writeUInt32LE(n,p+4);tiff.writeUInt32LE(val,p+8);};
 e(10,0x010f,2,8,50);e(22,0x0112,3,1,orientation);e(34,unknown?0xc123:0x0110,2,8,58);tiff.write('Fixture\0',50);tiff.write('Example\0',58);
 const seg=Buffer.alloc(10);seg.set([255,225,0,0,69,120,105,102,0,0]);seg.writeUInt16BE(8+tiff.length,2);
 return new Blob([jpeg.subarray(0,2),seg,tiff,jpeg.subarray(2)],{type:'image/jpeg'});
}
function fixture(sizes,{w=32,h=24,orientation=true,srgb=true,opaque=true,encode,decode}={}){
 const counts={decode:0,render:0,encode:0,decodedDisposed:0,renderedDisposed:0,qualities:[],dimensions:null};
 let target;
 const codec={
  async decode(){counts.decode++;if(decode)await decode();return {width:w,height:h,pixelsNormalized:orientation,dispose(){counts.decodedDisposed++}}},
  async render(d,{width,height}){counts.render++;counts.dimensions=[width,height];target={width,height};return {width,height,srgb,opaque,async encode(q){counts.encode++;counts.qualities.push(q);if(encode)await encode(q);const bytes=sizes[counts.encode-1]??sizes.at(-1);return new Blob([sizedJpeg(bytes,target.width,target.height)],{type:'image/jpeg'});},dispose(){counts.renderedDisposed++}}}
 };
 return {codec,counts};
}
const opt=(codec,extra={})=>({codec,yieldControl:async()=>{},...extra});
test('approved quality range and dimensions; never upscales',()=>{
 assert.deepEqual(P.qualitySteps,[.92,.90,.88,.85]);assert.deepEqual(archiveDimensions(4032,3024),{width:2560,height:1920});
 assert.deepEqual(archiveDimensions(3024,4032),{width:1920,height:2560});
 assert.deepEqual(archiveDimensions(32,24),{width:32,height:24});assert.throws(()=>archiveDimensions(20000,20000),/pixel-limit/);
});
test('first 92% candidate meeting target stops; decode and render once; release both resources',async()=>{
 const f=fixture([650000,500000]);const out=await prepareArchivePhoto(source(),opt(f.codec));
 assert.equal(out.quality,.92);assert.equal(out.status,'target');assert.equal(out.bytes,650000);assert.equal(out.blob.type,'image/jpeg');
 assert.deepEqual(f.counts,{decode:1,render:1,encode:1,decodedDisposed:1,renderedDisposed:1,qualities:[.92],dimensions:[32,24]});
});
test('highest quality within target is selected, trial order bounded',async()=>{
 const f=fixture([950000,790000,600000]);const out=await prepareArchivePhoto(source(),opt(f.codec));
 assert.equal(out.quality,.90);assert.equal(out.status,'target');assert.deepEqual(f.counts.qualities,[.92,.90]);
});
test('preferred size preserves original higher quality rather than forcing 85%',async()=>{
 const f=fixture([1150000,1000000,950000,850000]);const out=await prepareArchivePhoto(source(),opt(f.codec));
 assert.equal(out.quality,.92);assert.equal(out.status,'preferred');assert.equal(out.attempts.length,4);
});
test('choose highest quality under preferred threshold if 92% is too large',async()=>{
 const f=fixture([1500000,1300000,1150000,900000]);const out=await prepareArchivePhoto(source(),opt(f.codec));
 assert.equal(out.quality,.88);assert.equal(out.status,'preferred');assert.equal(f.counts.encode,4);
});
test('oversized candidate is review-only; below quality floor is never attempted',async()=>{
 const f=fixture([2300000,1900000,1650000,1400000]);const out=await prepareArchivePhoto(source(),opt(f.codec));
 assert.equal(out.status,'review');assert.equal(out.quality,.85);assert.deepEqual(out.reviewReasons,['above-preferred-size']);
 const no=fixture([2400000,2300000,2200000,2100000]);await assert.rejects(prepareArchivePhoto(source(),opt(no.codec)),/archive-size-review-required/);
 assert.deepEqual(no.counts.qualities,P.qualitySteps);assert.equal(no.counts.decodedDisposed,1);assert.equal(no.counts.renderedDisposed,1);
});
test('EXIF bytes count toward target; orientation and metadata verified after restoration',async()=>{
 const input=withExif(sizedJpeg(3_000_000),6),f=fixture([799995,725000],{w:24,h:32});
 const out=await prepareArchivePhoto(input,opt(f.codec));
 assert.equal(out.quality,.90);assert.equal(out.width,24);assert.equal(out.height,32);assert.ok(out.hasExif);assert.equal(out.preservedTags,2);
 const read=extractPhotoExif(await out.blob.arrayBuffer());assert.equal(read.metadata.orientation,1);assert.equal(read.metadata.normalized[0x100],24);assert.equal(read.metadata.normalized[0x101],32);
 assert.equal(Buffer.from(read.metadata.dirs.ifd0.find(e=>e.tag===0x010f).raw).toString(),'Fixture\0');
});
test('resize full 12MP source once; rotate-dimension mismatch is rejected',async()=>{
 const f=fixture([600000],{w:4032,h:3024});const out=await prepareArchivePhoto(source(3_000_000,4032,3024),opt(f.codec));
 assert.deepEqual(f.counts.dimensions,[2560,1920]);assert.equal(out.width,2560);assert.equal(out.height,1920);
 const bad=fixture([600000]);await assert.rejects(prepareArchivePhoto(withExif(JPG,6),opt(bad.codec)),/decoded-dimensions-mismatch/);assert.equal(bad.counts.decodedDisposed,1);
});
test('large declared raster is rejected before decode',async()=>{
 const f=fixture([600000]);await assert.rejects(prepareArchivePhoto(source(3000,15000,15000),opt(f.codec)),/pixel-limit/);assert.equal(f.counts.decode,0);
});
test('opaque MakerNote/unknown tag review happens before decoding; explicit omission remains flagged',async()=>{
 const input=withExif(sizedJpeg(3000000),1,true),f=fixture([600000]);
 await assert.rejects(prepareArchivePhoto(input,opt(f.codec)),/omitted-metadata-review-required/);assert.equal(f.counts.decode,0);
 const out=await prepareArchivePhoto(input,opt(f.codec,{allowOmittedMetadata:true}));assert.equal(out.status,'review');assert.ok(out.reviewReasons.includes('approved-metadata-omissions'));
});
test('no silent small-photo expansion; codec orientation/color/alpha confirmation required',async()=>{
 const f=fixture([2000]);const out=await prepareArchivePhoto(source(1000),opt(f.codec));assert.ok(out.reviewReasons.includes('no-size-benefit'));
 for(const flags of [{orientation:false},{srgb:false},{opaque:false}]){
  const bad=fixture([600000],flags);await assert.rejects(prepareArchivePhoto(source(),opt(bad.codec)),PhotoArchiveError);assert.equal(bad.counts.decodedDisposed,1);if(flags.orientation!==false)assert.equal(bad.counts.renderedDisposed,1);
 }
});
test('progress is emitted before decode and encoding; cancellation discards work and releases canvas',async()=>{
 const c=new AbortController(),events=[];const f=fixture([600000],{encode:()=>c.abort()});
 await assert.rejects(prepareArchivePhoto(source(),opt(f.codec,{signal:c.signal,onProgress:e=>events.push(e.phase)})),/cancelled/);
 assert.deepEqual(events,['reading','metadata','decoding','resizing','encoding']);
 assert.equal(f.counts.decodedDisposed,1);assert.equal(f.counts.renderedDisposed,1);
});
test('cancellation while native decode resolves does not retain bitmap',async()=>{
 const c=new AbortController();const f=fixture([600000],{decode:()=>c.abort()});
 await assert.rejects(prepareArchivePhoto(source(),opt(f.codec,{signal:c.signal})),/cancelled/);assert.equal(f.counts.decodedDisposed,1);assert.equal(f.counts.render,0);
});
test('browser adapter keeps HEIF fail-closed until real-device verification',async()=>{
 const c=createBrowserArchiveCodec({bitmapFactory:async()=>{throw Error('must not call');}});
 await assert.rejects(c.decode(new Blob(),{format:'heif'}),/heif-device-validation-required/);
});
test('picker timing records open-to-change only, clears on cancellation',()=>{
 let t=100;const timing=createPhotoPickerTiming({now:()=>t});assert.equal(timing.returned(1),null);
 timing.opened();t=1500;assert.deepEqual(timing.returned(3),{pickerElapsedMs:1400,fileCount:3});assert.equal(timing.returned(1),null);
 timing.opened();timing.cancelled();assert.equal(timing.returned(1),null);
});
test('source header reports actual fixture dimensions',()=>{
 assert.deepEqual(inspectRasterHeader(JPG,'jpeg'),{width:32,height:24,mayHaveAlpha:false});
 const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
 assert.deepEqual(inspectRasterHeader(webp,'webp'),{width:8,height:6,mayHaveAlpha:false});
});
test('browser codec uses one native decode, sRGB canvas, closes raster before JPEG encoding',async()=>{
 const record={decodes:0,draws:0,closes:0,encode:0,canvas:null,options:null};
 const codec=createBrowserArchiveCodec({
  bitmapFactory:async(file,options)=>{record.decodes++;record.options=options;return {width:32,height:24,close(){record.closes++}};},
  canvasFactory:()=>{
   const canvas={width:0,height:0,getContext(type,options){assert.equal(type,'2d');assert.equal(options.colorSpace,'srgb');return {getContextAttributes:()=>({colorSpace:'srgb'}),drawImage(){record.draws++}};},
    toBlob(fn,mime,quality){record.encode++;assert.equal(record.closes,1);assert.equal(mime,'image/jpeg');assert.equal(quality,.92);fn(new Blob([sizedJpeg(600000)],{type:mime}));}};
   record.canvas=canvas;return canvas;
  }
 });
 const r=await prepareArchivePhoto(source(),opt(codec));assert.equal(r.status,'target');assert.equal(record.decodes,1);assert.equal(record.draws,1);assert.equal(record.closes,1);assert.equal(record.encode,1);
 assert.deepEqual(record.options,{imageOrientation:'from-image',colorSpaceConversion:'default'});assert.equal(record.canvas.width,1);assert.equal(record.canvas.height,1);
});
test('browser canvas adapter refuses transparent raster instead of flattening it',async()=>{
 let canvas;const codec=createBrowserArchiveCodec({canvasFactory:()=>canvas={width:0,height:0,getContext(type,options){
  assert.equal(options.alpha,true);return {getContextAttributes:()=>({colorSpace:'srgb'}),drawImage(){},getImageData:()=>({data:new Uint8ClampedArray([10,20,30,127])})};
 }}});
 await assert.rejects(codec.render({bitmap:{}},{width:32,height:24,mayHaveAlpha:true}),/transparency-policy-required/);
 assert.equal(canvas.width,1);assert.equal(canvas.height,1);
});

test('08A3R1 Safari-like canvas EXIF is replaced and original metadata is verified',async()=>{
 const input=withExif(sizedJpeg(3000000),1);
 const codec=createBrowserArchiveCodec({
  bitmapFactory:async()=>({width:32,height:24,close(){}}),
  canvasFactory:()=>({width:0,height:0,getContext:()=>({getContextAttributes:()=>({colorSpace:'srgb'}),drawImage(){}}),
   toBlob(fn){fn(withExif(sizedJpeg(600000),6,true));}})
 });
 const out=await prepareArchivePhoto(input,opt(codec));
 const restored=extractPhotoExif(await out.blob.arrayBuffer());
 assert.equal(out.status,'target');assert.equal(out.encoderExifRemoved,true);
 assert.equal(out.preservedTags,2);assert.equal(restored.metadata.orientation,1);
 assert.equal(restored.metadata.omitted.length,0);
 assert.equal(Buffer.from(restored.metadata.dirs.ifd0.find(e=>e.tag===0x0110).raw).toString(),'Example\0');
});
test('08A3R1 omission guard returns only tag identity without raw metadata',async()=>{
 const input=withExif(sizedJpeg(3000000),1,true),f=fixture([600000]);
 await assert.rejects(prepareArchivePhoto(input,opt(f.codec)),e=>{
  assert.equal(e.code,'omitted-metadata-review-required');
  assert.deepEqual(e.omitted,[{directory:'ifd0',tag:0xc123}]);return true;
 });
 assert.equal(f.counts.decode,0);
});
