// 08A.3 — local-only quality-first archive candidate. No upload/cache activation.
// Uses the verified 08A.2 metadata module. No File reference is retained in results.
import {extractPhotoExif,restorePhotoExif} from './photo-exif.mjs';

export const ARCHIVE_POLICY=Object.freeze({
 maxEdge:2560,targetBytes:800000,preferredMaxBytes:1200000,reviewHardBytes:2000000,
 qualitySteps:Object.freeze([.92,.90,.88,.85]),maxSourceBytes:32*1024*1024,maxPixels:55_000_000
});
export class PhotoArchiveError extends Error{
 constructor(code){super('Photo archive: '+code);this.name='PhotoArchiveError';this.code=code;}
}
const bad=code=>{throw new PhotoArchiveError(code);};
const check=(ok,code)=>{if(!ok)bad(code);};
const alive=signal=>{if(signal?.aborted)bad('cancelled');};
const imageSize=(w,h)=>Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0&&w*h<=ARCHIVE_POLICY.maxPixels;
const defaultYield=()=>new Promise(resolve=>setTimeout(resolve,0));
const clock=()=>globalThis.performance?.now?.()??Date.now();
const str=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);

// Bounded size preflight before native decode (HEIF size association is not
// inferred from arbitrary ispe boxes; the experimental adapter owns that check).
export function inspectRasterHeader(b,format){
 check(b instanceof Uint8Array&&b.length>=12,'invalid-raster-header');const d=dv(b);
 if(format==='jpeg'){
  let p=2,steps=0;while(p<b.length&&++steps<=4096){
   check(b[p++]===255,'invalid-jpeg-marker');while(b[p]===255)p++;check(p+3<=b.length,'jpeg-header-bounds');
   const marker=b[p++],n=d.getUint16(p);check(n>=2&&p+n<=b.length,'jpeg-header-bounds');
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
    check(n>=8,'jpeg-sof');return {width:d.getUint16(p+5),height:d.getUint16(p+3),mayHaveAlpha:false};
   }
   check(marker!==0xda,'jpeg-no-sof');p+=n;
  }bad('jpeg-no-sof');
 }
 if(format==='png'){
  check(b.length>=33&&str(b,12,4)==='IHDR','png-header');
  const width=d.getUint32(16),height=d.getUint32(20),color=b[25];
  // PNG transparency can also be declared by tRNS (indexed/RGB/gray).
  let p=8,alpha=color===4||color===6,steps=0;
  while(p+12<=b.length&&++steps<=4096){
   const n=d.getUint32(p),type=str(b,p+4,4);check(n<=b.length-p-12,'png-chunk-bounds');
   if(type==='tRNS')alpha=true;if(type==='IDAT'||type==='IEND')break;p+=n+12;
  }
  check(steps<=4096,'png-chunk-limit');return {width,height,mayHaveAlpha:alpha};
 }
 if(format==='webp'){
  let p=12,steps=0;while(p+8<=b.length&&++steps<=4096){
   const tag=str(b,p,4),n=d.getUint32(p+4,true),a=p+8;check(n+(n&1)<=b.length-a,'webp-chunk-bounds');
   if(tag==='VP8X'){check(n===10&&!(b[a]&2),'unsupported-animated-webp');const u24=o=>b[o]|(b[o+1]<<8)|(b[o+2]<<16);return {width:1+u24(a+4),height:1+u24(a+7),mayHaveAlpha:!!(b[a]&16)};}
   if(tag==='VP8 '){check(n>=10&&b[a+3]===0x9d&&b[a+4]===1&&b[a+5]===0x2a,'webp-vp8-header');return {width:d.getUint16(a+6,true)&0x3fff,height:d.getUint16(a+8,true)&0x3fff,mayHaveAlpha:false};}
   if(tag==='VP8L'){check(n>=5&&b[a]===0x2f,'webp-vp8l-header');const bits=d.getUint32(a+1,true);return {width:1+(bits&16383),height:1+((bits>>>14)&16383),mayHaveAlpha:!!(bits&(1<<28))};}
   p=a+n+(n&1);
  }bad('webp-no-image-header');
 }
 if(format==='heif')return null;
 bad('unsupported-raster-format');
}
export function archiveDimensions(width,height){
 check(imageSize(width,height),'pixel-limit');
 const scale=Math.min(1,ARCHIVE_POLICY.maxEdge/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}

// A codec must decode only once, confirm actual orientation-normalized pixels,
// provide one sRGB render and encode from that render at the requested qualities.
export async function prepareArchivePhoto(file,{codec=createBrowserArchiveCodec(),signal,onProgress=()=>{},yieldControl=defaultYield,now=clock,allowOmittedMetadata=false}={}){
 check(file&&typeof file.arrayBuffer==='function'&&Number.isSafeInteger(file.size)&&file.size>0&&file.size<=ARCHIVE_POLICY.maxSourceBytes,'source-size');
 check(codec&&typeof codec.decode==='function'&&typeof codec.render==='function'&&typeof yieldControl==='function','codec-required');
 let decoded=null,rendered=null,source=null,selected=null,preferred=null,review=null;
 const timings={},attempts=[];const start=now();
 const progress=(phase,detail={})=>{try{onProgress({phase,...detail});}catch{}};
 const phase=async(name,fn,detail)=>{alive(signal);progress(name,detail);await yieldControl();alive(signal);const t=now();const result=await fn();timings[name]=(timings[name]||0)+Math.max(0,now()-t);return result;};
 try{
  source=new Uint8Array(await phase('reading',()=>file.arrayBuffer()));alive(signal);
  check(source.length===file.size,'source-size-mismatch');
  const exif=await phase('metadata',()=>extractPhotoExif(source));alive(signal);
  if(exif.omitted.length&&allowOmittedMetadata!==true){
   const e=new PhotoArchiveError('omitted-metadata-review-required');e.omitted=exif.omitted;throw e;
  }
  const header=inspectRasterHeader(source,exif.format);
  if(header)check(imageSize(header.width,header.height),'pixel-limit');
  decoded=await phase('decoding',()=>codec.decode(file,{format:exif.format,header,orientation:exif.metadata?.orientation||1,signal}));
  alive(signal);check(decoded&&imageSize(decoded.width,decoded.height)&&decoded.pixelsNormalized===true&&typeof decoded.dispose==='function','decode-orientation-or-size-unverified');
  const orientation=exif.metadata?.orientation||1;
  if(header){const swap=orientation>=5&&orientation<=8;check(decoded.width===(swap?header.height:header.width)&&decoded.height===(swap?header.width:header.height),'decoded-dimensions-mismatch');}
  const target=archiveDimensions(decoded.width,decoded.height);
  rendered=await phase('resizing',()=>codec.render(decoded,{...target,mayHaveAlpha:exif.format!=='jpeg',signal}));
  alive(signal);check(rendered&&rendered.width===target.width&&rendered.height===target.height&&rendered.srgb===true&&rendered.opaque===true&&typeof rendered.encode==='function'&&typeof rendered.dispose==='function','render-color-opacity-or-size-unverified');
  // The full-size decoded raster is no longer needed during trial encoding.
  decoded.dispose();decoded=null;
  for(const quality of ARCHIVE_POLICY.qualitySteps){
   const candidate=await phase('encoding',()=>rendered.encode(quality),{quality,attempt:attempts.length+1});alive(signal);
   check(candidate instanceof Blob&&candidate.type==='image/jpeg'&&candidate.size>0&&candidate.size<=ARCHIVE_POLICY.maxSourceBytes,'encoder-invalid-jpeg');
   // Include actual restored EXIF bytes in the size decision.
   const result=await phase('verifying',async()=>restorePhotoExif(source,await candidate.arrayBuffer(),{pixelsNormalized:true,srgb:true,allowOmittedMetadata,replaceEncoderExif:true}),{quality});alive(signal);
   check(result.width===target.width&&result.height===target.height,'encoder-output-dimensions-mismatch');
   const item={...result,quality,byteLength:result.bytes.byteLength};attempts.push({quality,bytes:item.byteLength});
   if(item.byteLength<=ARCHIVE_POLICY.targetBytes){selected=item;break;}
   if(item.byteLength<=ARCHIVE_POLICY.preferredMaxBytes&&!preferred)preferred=item;
   if(!preferred&&item.byteLength<=ARCHIVE_POLICY.reviewHardBytes&&(!review||item.byteLength<review.byteLength))review=item;
  }
  selected||=preferred||review;
  check(selected,'archive-size-review-required');
  const reasons=[];
  if(selected.byteLength>ARCHIVE_POLICY.preferredMaxBytes)reasons.push('above-preferred-size');
  if(selected.byteLength>=source.length)reasons.push('no-size-benefit');
  if(selected.omitted.length)reasons.push('approved-metadata-omissions');
  const status=reasons.length?'review':selected.byteLength<=ARCHIVE_POLICY.targetBytes?'target':'preferred';
  alive(signal);progress('ready',{status,bytes:selected.byteLength});
  return {blob:new Blob([selected.bytes],{type:'image/jpeg'}),width:selected.width,height:selected.height,
   quality:selected.quality,bytes:selected.byteLength,sourceBytes:source.length,sourceFormat:exif.format,
   hasExif:selected.hasExif,preservedTags:selected.preservedTags,omitted:selected.omitted,encoderExifRemoved:selected.encoderExifRemoved,
   status,reviewReasons:reasons,attempts,timings:{...timings,total:Math.max(0,now()-start)}};
 }finally{
  try{rendered?.dispose();}finally{decoded?.dispose();}
 }
}

// Browser adapter, intentionally native JPEG/PNG/WebP only by default. HEIF
// fallback/orientation/HDR need real-device UAT before being enabled. No legacy
// compressor changes, no use of the source bytes as a public display object.
export function createBrowserArchiveCodec({bitmapFactory=globalThis.createImageBitmap,
 canvasFactory=()=>document.createElement('canvas')}={}){
 return {
  async decode(file,{format,signal}){
   alive(signal);check(format!=='heif','heif-device-validation-required');
   check(typeof bitmapFactory==='function','native-image-decoder-unavailable');
   let bitmap;
   try{bitmap=await bitmapFactory(file,{imageOrientation:'from-image',colorSpaceConversion:'default'});alive(signal);
    check(imageSize(bitmap.width,bitmap.height),'pixel-limit');
    const owned=bitmap;bitmap=null;
    return {width:owned.width,height:owned.height,pixelsNormalized:true,bitmap:owned,dispose:()=>owned.close()};
   }finally{bitmap?.close();}
  },
  async render(decoded,{width,height,mayHaveAlpha,signal}){
   alive(signal);const canvas=canvasFactory();let success=false;
   try{
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{colorSpace:'srgb',alpha:mayHaveAlpha});check(ctx,'canvas-unavailable');
    // Fail closed if an explicit non-sRGB context is reported; older engines
    // using the default 2D sRGB context require platform pixel/color UAT.
    const actual=ctx.getContextAttributes?.().colorSpace;
    check(actual===undefined||actual==='srgb','non-srgb-canvas');
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(decoded.bitmap,0,0,width,height);
    if(mayHaveAlpha)for(let y=0;y<height;y+=64){
     alive(signal);
     const rgba=ctx.getImageData(0,y,width,Math.min(64,height-y)).data;
     for(let i=3;i<rgba.length;i+=4)if(rgba[i]!==255)bad('transparency-policy-required');
     await defaultYield();
    }
    alive(signal);success=true;
    return {width,height,srgb:true,opaque:true,encode:quality=>new Promise((resolve,reject)=>{
      try{canvas.toBlob(blob=>blob?resolve(blob):reject(new PhotoArchiveError('jpeg-encode-failed')),'image/jpeg',quality);}catch(e){reject(e);}
     }),dispose:()=>{canvas.width=canvas.height=1;}};
   }finally{if(!success)canvas.width=canvas.height=1;}
  }
 };
}

// Privacy-safe diagnostic for the native file picker and browser hand-off.
// This measures open-to-change, which includes time spent selecting photos.
// It cannot measure the moment of iOS's checkmark or force the picker to close.
export function createPhotoPickerTiming({now=clock}={}){
 let opened=null;
 return Object.freeze({
  opened(){opened=now();},
  returned(fileCount){if(opened===null)return null;const elapsedMs=Math.max(0,now()-opened);opened=null;return {pickerElapsedMs:elapsedMs,fileCount:Number.isSafeInteger(fileCount)&&fileCount>=0?fileCount:0};},
  cancelled(){opened=null;}
 });
}
