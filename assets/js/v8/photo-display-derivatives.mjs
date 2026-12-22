// 08A.5 — local-only R2-style view candidates. Never upload or enable cache.
// Memory/Cinematic cards use viewer, not thumbnail; Drive remains primary.
import {extractPhotoExif,assertMetadataFreeDisplayWebp,cleanMetadataFreeDisplayJpeg} from './photo-exif.mjs';
import {inspectRasterHeader,createBrowserArchiveCodec,ARCHIVE_POLICY} from './photo-archive.mjs';
import {inspectDisplayEncoderProfile,removeMatchingDisplayEncoderProfile} from './photo-display-encoder-profile.mjs';

export const DISPLAY_POLICY=Object.freeze({
 viewer:Object.freeze({maxEdge:1600,targetBytes:300000,reviewMaxBytes:600000,qualities:Object.freeze([.90,.86,.82,.78])}),
 thumbnail:Object.freeze({maxEdge:320,targetBytes:40000,reviewMaxBytes:80000,qualities:Object.freeze([.84,.80,.76,.72])}),
 memoryCard:'viewer',cinematic:'viewer'
});
export class DisplayDerivativeError extends Error{
 constructor(code){super('Photo display: '+code);this.name='DisplayDerivativeError';this.code=code;}
}
const check=(ok,code)=>{if(!ok)throw new DisplayDerivativeError(code);};
const alive=s=>check(!s?.aborted,'cancelled');
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const tag=(b,p)=>String.fromCharCode(...b.subarray(p,p+4));
const tick=()=>new Promise(r=>setTimeout(r,0));
const clock=()=>globalThis.performance?.now?.()??Date.now();
const dims=(w,h)=>Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0;
export function displayDimensions(w,h,maxEdge){
 check(dims(w,h)&&[1600,320].includes(maxEdge),'invalid-dimensions');
 const scale=Math.min(1,maxEdge/Math.max(w,h));
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}

// Opaque still WebP only (the source is an opaque normalized archive JPEG).
// Drop solely bounded encoder EXIF/XMP chunks, not ICC or unknown chunks. Color
// profile stripping is not authorized; reject ICC, alpha and animation.
export function cleanDisplayWebp(input,{width,height}){
 check(input instanceof Uint8Array&&input.length>=20&&input.length<=ARCHIVE_POLICY.reviewHardBytes,'webp-size');
 const b=input,d=dv(b);
 check(tag(b,0)==='RIFF'&&tag(b,8)==='WEBP'&&d.getUint32(4,true)===b.length-8,'webp-container');
 let pos=12,flags=null,canvas=null,frame=null,exif=false,xmp=false,parts=[],steps=0;
 const u24=p=>b[p]|(b[p+1]<<8)|(b[p+2]<<16);
 while(pos<b.length){
  check(pos+8<=b.length&&++steps<=4096,'webp-chunk-limit');
  const kind=tag(b,pos),len=d.getUint32(pos+4,true),start=pos+8,end=start+len,padded=end+(len&1);
  check(padded<=b.length&&(!(len&1)||b[end]===0),'webp-chunk-size');
  if(kind==='VP8X'){
   check(steps===1&&len===10&&flags===null&&!(b[start]&~0x0c)&&!b[start+1]&&!b[start+2]&&!b[start+3],'webp-extended-flags');
   flags=b[start];canvas={width:u24(start+4)+1,height:u24(start+7)+1};
   const extended=new Uint8Array(b.subarray(pos,padded));extended[8]=0;parts.push(extended);
  }else if(kind==='VP8 '){
   check(frame===null&&len>=10&&!(b[start]&1)&&b[start+3]===0x9d&&b[start+4]===1&&b[start+5]===0x2a,'webp-vp8-frame');
   frame={width:d.getUint16(start+6,true)&0x3fff,height:d.getUint16(start+8,true)&0x3fff};parts.push(b.subarray(pos,padded));
  }else if(kind==='VP8L'){
   check(frame===null&&len>=5&&b[start]===0x2f,'webp-vp8l-frame');
   const bits=d.getUint32(start+1,true);check(!(bits>>>28),'webp-vp8l-alpha-or-version');
   frame={width:1+(bits&16383),height:1+((bits>>>14)&16383)};parts.push(b.subarray(pos,padded));
  }else if(kind==='EXIF'||kind==='XMP '){
   check(frame!==null&&flags!==null&&len>0,'webp-metadata-layout');
   if(kind==='EXIF'){check(!exif&&(flags&8),'webp-exif-flag-or-duplicate');exif=true;}
   else{check(!xmp&&(flags&4),'webp-xmp-flag-or-duplicate');xmp=true;}
  }else check(false,'webp-forbidden-chunk');
  pos=padded;
 }
 check(frame&&dims(frame.width,frame.height)&&frame.width===width&&frame.height===height,'webp-output-dimensions');
 check(!canvas||(canvas.width===width&&canvas.height===height),'webp-canvas-dimensions');
 check(Boolean(flags&8)===exif&&Boolean(flags&4)===xmp,'webp-metadata-flags');
 const size=12+parts.reduce((n,p)=>n+p.length,0),out=new Uint8Array(size);
 out.set(b.subarray(0,12));dv(out).setUint32(4,size-8,true);let at=12;
 for(const p of parts){out.set(p,at);at+=p.length;}
 assertMetadataFreeDisplayWebp(out);
 return {bytes:out,removedMetadata:{exif,xmp}};
}
// A static encoder may attach ICC or alpha signalling even to an opaque sRGB
// canvas. Do not accept/strip those bytes. Only an explicitly enabled fallback
// may discard that entire candidate and encode a fresh, independently checked
// JPEG. Reserved/animated/malformed headers remain hard failures.
function staticExtendedEncoderOutput(b,{width,height}){
 if(b.length<30||tag(b,0)!=='RIFF'||tag(b,8)!=='WEBP')return false;
 const d=dv(b),u24=p=>b[p]|(b[p+1]<<8)|(b[p+2]<<16);
 if(d.getUint32(4,true)!==b.length-8||tag(b,12)!=='VP8X'||d.getUint32(16,true)!==10)return false;
 const flags=b[20];
 if(!(flags&0x30)||(flags&~0x3c)||b[21]||b[22]||b[23]||u24(24)+1!==width||u24(27)+1!==height)return false;
 let at=30,steps=0,frame=false,icc=false,alpha=false,exif=false,xmp=false;
 while(at<b.length){
  if(at+8>b.length||++steps>4096)return false;
  const kind=tag(b,at),size=d.getUint32(at+4,true),start=at+8,end=start+size,padded=end+(size&1);
  if(!size||padded>b.length||((size&1)&&b[end]!==0))return false;
  if(kind==='ICCP'){if(icc||frame||alpha||!(flags&0x20))return false;icc=true;}
  else if(kind==='ALPH'){if(alpha||frame||!(flags&0x10))return false;alpha=true;}
  else if(kind==='VP8 '){
   if(frame||size<10||(b[start]&1)||b[start+3]!==0x9d||b[start+4]!==1||b[start+5]!==0x2a||(d.getUint16(start+6,true)&0x3fff)!==width||(d.getUint16(start+8,true)&0x3fff)!==height)return false;frame=true;
  }else if(kind==='VP8L'){
   if(frame||alpha||size<5||b[start]!==0x2f)return false;
   const bits=d.getUint32(start+1,true);if((bits>>>29)!==0||(bits&16383)+1!==width||((bits>>>14)&16383)+1!==height)return false;
   alpha=Boolean(bits&0x10000000);frame=true;
  }else if(kind==='EXIF'){if(!frame||exif||!(flags&8))return false;exif=true;}
  else if(kind==='XMP '){if(!frame||xmp||!(flags&4))return false;xmp=true;}
  else return false;
  at=padded;
 }
 return frame&&icc===Boolean(flags&0x20)&&alpha===Boolean(flags&0x10)&&exif===Boolean(flags&8)&&xmp===Boolean(flags&4);
}
export function createBrowserDisplayCodec({bitmapFactory=globalThis.createImageBitmap,canvasFactory=()=>document.createElement('canvas')}={}){
 const archive=createBrowserArchiveCodec({bitmapFactory});
 const encodeCanvas=(canvas,quality,mime)=>new Promise((resolve,reject)=>{
  try{canvas.toBlob(blob=>blob?resolve(blob):reject(new DisplayDerivativeError('display-encode-failed')),mime,quality);}catch(e){reject(e);}
 });
 const references=new Map();
 async function syntheticReference(mime,quality,signal){
  const key=mime+':'+quality;
  if(references.has(key))return references.get(key);
  const canvas=canvasFactory();
  try{
   alive(signal);canvas.width=canvas.height=8;
   const ctx=canvas.getContext('2d',{colorSpace:'srgb',alpha:false});
   if(ctx?.getContextAttributes?.().colorSpace!=='srgb')return null;
   ctx.fillStyle='#696969';ctx.fillRect(0,0,8,8);
   const blob=await encodeCanvas(canvas,quality,mime);alive(signal);
   if(blob.type!==mime||blob.size>131072)return null;
   const raw=new Uint8Array(await blob.arrayBuffer());alive(signal);
   if(!inspectDisplayEncoderProfile(raw,mime))return null;
   references.set(key,raw);return raw;
  }finally{canvas.width=canvas.height=1;}
 }
 async function encodeVerified(canvas,color,quality,mime,signal){
  const blob=await encodeCanvas(canvas,quality,mime);alive(signal);
  // Do not claim ICC provenance if the browser does not report explicit sRGB.
  if(color!=='srgb'||blob.type!==mime||blob.size>ARCHIVE_POLICY.reviewHardBytes)return blob;
  // Fast path: simple WebP has no ICC flag; do not read the full image twice.
  if(mime==='image/webp'){const prefix=new Uint8Array(await blob.slice(0,30).arrayBuffer());alive(signal);if(prefix.length<30||tag(prefix,12)!=='VP8X'||!(prefix[20]&32))return blob;}
  const bytes=new Uint8Array(await blob.arrayBuffer());alive(signal);
  if(!inspectDisplayEncoderProfile(bytes,mime))return blob;
  let reference=null;
  try{reference=await syntheticReference(mime,quality,signal);}catch{alive(signal);}
  alive(signal);
  if(!reference)return blob;
  const cleaned=removeMatchingDisplayEncoderProfile(bytes,reference,mime);
  return cleaned===bytes?blob:new Blob([cleaned],{type:mime});
 }
 return {
  decode:(file,options)=>archive.decode(file,options),
  async render(decoded,{width,height,signal}){
   alive(signal);const canvas=canvasFactory();let success=false;
   try{
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{colorSpace:'srgb',alpha:false});
    check(ctx,'canvas-unavailable');const color=ctx.getContextAttributes?.().colorSpace;
    check(color===undefined||color==='srgb','non-srgb-canvas');
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(decoded.bitmap,0,0,width,height);alive(signal);success=true;
    return {width,height,srgb:true,encode:(quality,mime='image/webp')=>encodeVerified(canvas,color,quality,mime,signal),dispose:()=>{canvas.width=canvas.height=1;}};
   }finally{if(!success)canvas.width=canvas.height=1;}
  }
 };
}
export async function prepareDisplayDerivatives(archive,{codec=createBrowserDisplayCodec(),signal,onProgress=()=>{},yieldControl=tick,now=clock,allowJpegFallback=false}={}){
 check(archive instanceof Blob&&archive.type==='image/jpeg'&&archive.size>0&&archive.size<=ARCHIVE_POLICY.reviewHardBytes,'archive-required');
 check(typeof codec?.decode==='function'&&typeof codec?.render==='function'&&typeof yieldControl==='function','codec-required');
 const started=now(),progress=(phase,kind,quality)=>{try{onProgress({phase,kind,quality});}catch{}};
 async function step(phase,kind,quality,fn){alive(signal);progress(phase,kind,quality);await yieldControl();alive(signal);const v=await fn();return v;}
 let decoded=null,rendered=null;
 try{
  const src=new Uint8Array(await step('reading',null,null,()=>archive.arrayBuffer()));alive(signal);
  const exif=extractPhotoExif(src);
  check(exif.format==='jpeg','archive-jpeg-required');const head=inspectRasterHeader(src,'jpeg');
  check(dims(head.width,head.height)&&Math.max(head.width,head.height)<=ARCHIVE_POLICY.maxEdge,'archive-dimensions');
  if(exif.hasExif){const m=exif.metadata,n=m.normalized;check(m.orientation===1&&!m.omitted.length&&n[0x100]===head.width&&n[0x101]===head.height&&n[0xa002]===head.width&&n[0xa003]===head.height&&n[0xa001]===1,'archive-exif-not-normalized');}
  decoded=await step('decoding',null,null,()=>codec.decode(archive,{format:'jpeg',header:head,orientation:1,signal}));alive(signal);
  check(decoded?.width===head.width&&decoded.height===head.height&&decoded.pixelsNormalized===true&&typeof decoded.dispose==='function','archive-decode-mismatch');
  const result={};
  for(const kind of ['viewer','thumbnail']){
   const p=DISPLAY_POLICY[kind],target=displayDimensions(head.width,head.height,p.maxEdge),attempts=[];
   rendered=await step('rendering',kind,null,()=>codec.render(decoded,{...target,signal}));alive(signal);
   check(rendered?.width===target.width&&rendered.height===target.height&&rendered.srgb===true&&typeof rendered.encode==='function'&&typeof rendered.dispose==='function','render-unverified');
   let selected=null,review=null,mime='image/webp',fallbackReason=null;
   const encode=async(quality,requested)=>step('encoding',kind,quality,()=>rendered.encode(quality,requested));
   for(const quality of p.qualities){
    let blob=await encode(quality,mime);alive(signal);
    if(mime==='image/webp'&&blob instanceof Blob&&blob.type!=='image/webp'&&blob.size>0&&allowJpegFallback===true){
     fallbackReason='webp-mime:'+String(blob.type||'none').slice(0,60);mime='image/jpeg';
     selected=null;review=null;blob=await encode(quality,mime);alive(signal);
    }
    check(blob instanceof Blob&&blob.type===mime&&blob.size>0&&blob.size<=ARCHIVE_POLICY.reviewHardBytes,mime==='image/webp'?'webp-encoder-unavailable-or-invalid':'jpeg-fallback-encoder-unavailable-or-invalid');
    let raw=new Uint8Array(await blob.arrayBuffer());alive(signal);
    let clean;
    if(mime==='image/webp'){
     try{clean=cleanDisplayWebp(raw,target);}
     catch(error){
      if(allowJpegFallback!==true||error?.code!=='webp-extended-flags'||!staticExtendedEncoderOutput(raw,target))throw error;
      // Restart at this quality; no WebP candidate (including earlier review
      // attempts) may survive a switch to JPEG. JPEG has its own strict gate.
      fallbackReason='webp-static-extended-flags';mime='image/jpeg';selected=null;review=null;
      blob=await encode(quality,mime);alive(signal);
      check(blob instanceof Blob&&blob.type===mime&&blob.size>0&&blob.size<=ARCHIVE_POLICY.reviewHardBytes,'jpeg-fallback-encoder-unavailable-or-invalid');
      raw=new Uint8Array(await blob.arrayBuffer());alive(signal);
      clean=cleanMetadataFreeDisplayJpeg(raw,target);
     }
    }else clean=cleanMetadataFreeDisplayJpeg(raw,target);
    const item={...clean,quality};attempts.push({quality,bytes:clean.bytes.length,...(fallbackReason?{mime}: {})});
    if(clean.bytes.length<=p.targetBytes){selected=item;break;}
    if(clean.bytes.length<=p.reviewMaxBytes&&(!review||clean.bytes.length<review.bytes.length))review=item;
   }
   selected||=review;check(selected,'display-size-review-required');
   const status=selected.bytes.length<=p.targetBytes&&!fallbackReason?'target':'review';
   result[kind]={...target,quality:selected.quality,bytes:selected.bytes.length,mime,blob:new Blob([selected.bytes],{type:mime}),status,fallbackReason,removedMetadata:selected.removedMetadata,attempts};
   const owned=rendered;rendered=null;owned.dispose();
  }
  alive(signal);progress('ready',null,null);
  return {...result,memoryCard:'viewer',cinematic:'viewer',status:Object.values(result).every(x=>x.status==='target')?'target':'review',totalMs:Math.max(0,now()-started)};
 }finally{try{rendered?.dispose();}finally{decoded?.dispose();}}
}
