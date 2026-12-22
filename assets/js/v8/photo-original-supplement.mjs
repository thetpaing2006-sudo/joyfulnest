// 08A.5-R3 — opaque PRIVATE original JPEG TIFF + trailing suffix.
// Local-only. Exact bytes as delivered by browser, not inaccessible iCloud asset.
// No inference about content of suffix; not reconstructable original JPEG.
import {copyPrivateJpegSupplement,restorePhotoExif} from './photo-exif.mjs';
const MAGIC=new Uint8Array([74,78,69,88,73,70,48,50]),HEADER=152;
const MAX_SOURCE=32*1024*1024,MAX_ARCHIVE=2_000_000,MAX_TIFF=65526,MAX_TAIL=8*1024*1024;
export class PhotoSupplementError extends Error{
 constructor(code){super('Private photo supplement: '+code);this.code=code;this.name='PhotoSupplementError';}
}
const check=(ok,code)=>{if(!ok)throw new PhotoSupplementError(code);};
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const input=(value,max)=>{const b=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):null;check(b&&b.length>0&&b.length<=max,'invalid-size-or-input');return new Uint8Array(b);};
async function hash(b,provider){
 check(typeof provider?.subtle?.digest==='function','secure-sha256-required');
 const h=new Uint8Array(await provider.subtle.digest('SHA-256',b));check(h.length===32,'invalid-sha256');return h;
}
function capture(src){
 const p=copyPrivateJpegSupplement(src);
 check(p.tiff.length<=MAX_TIFF&&p.trailing.length<=MAX_TAIL,'supplement-size-review-required');
 return p;
}
function canonical(src,out){
 const derived=restorePhotoExif(src,out,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true,replaceEncoderExif:true});
 check(equal(derived.bytes,out),'archive-source-exif-mismatch');
}
export function inspectPrivateJpegSupplement(source){
 const src=input(source,MAX_SOURCE),one=capture(src),two=capture(src);
 check(equal(one.tiff,two.tiff)&&equal(one.trailing,two.trailing),'capture-copy-mismatch');
 return {payloadBytes:one.tiff.length,trailingBytes:one.trailing.length,copyVerified:true,hashVerified:false};
}
export async function createPrivateJpegSupplement(source,archive,{cryptoProvider=globalThis.crypto}={}){
 const src=input(source,MAX_SOURCE),out=input(archive,MAX_ARCHIVE),p=capture(src);
 canonical(src,out);
 if(!p.tiff.length&&!p.trailing.length)return null;
 const data=new Uint8Array(HEADER+p.tiff.length+p.trailing.length),d=dv(data);
 data.set(MAGIC);[src.length,out.length,p.tiff.length,p.trailing.length].forEach((n,i)=>d.setUint32(8+i*4,n));
 for(const [i,bytes] of [src,out,p.tiff,p.trailing].entries())data.set(await hash(bytes,cryptoProvider),24+i*32);
 data.set(p.tiff,HEADER);data.set(p.trailing,HEADER+p.tiff.length);return data;
}
export async function verifyPrivateJpegSupplement(supplement,archive,{source,cryptoProvider=globalThis.crypto}={}){
 const b=input(supplement,HEADER+MAX_TIFF+MAX_TAIL),out=input(archive,MAX_ARCHIVE);
 check(b.length>=HEADER&&equal(MAGIC,b.subarray(0,8)),'invalid-header');const d=dv(b);
 const [sourceBytes,archiveBytes,payloadBytes,trailingBytes]=[8,12,16,20].map(i=>d.getUint32(i));
 check(sourceBytes>=12&&sourceBytes<=MAX_SOURCE&&archiveBytes===out.length&&payloadBytes<=MAX_TIFF&&trailingBytes<=MAX_TAIL&&payloadBytes+trailingBytes>0&&b.length===HEADER+payloadBytes+trailingBytes,'length-mismatch');
 const tiff=b.subarray(HEADER,HEADER+payloadBytes),tail=b.subarray(HEADER+payloadBytes);
 for(const [name,i,bytes] of [['archive',1,out],['payload',2,tiff],['trailing',3,tail]])check(equal(await hash(bytes,cryptoProvider),b.subarray(24+i*32,56+i*32)),name+'-hash-mismatch');
 let sourceVerified=false;
 if(source!==undefined){
  const src=input(source,MAX_SOURCE);check(src.length===sourceBytes&&equal(await hash(src,cryptoProvider),b.subarray(24,56)),'source-hash-mismatch');
  const p=capture(src);check(equal(p.tiff,tiff)&&equal(p.trailing,tail),'source-payload-mismatch');canonical(src,out);sourceVerified=true;
 }
 return {sourceVerified,payloadBytes,trailingBytes,supplementBytes:b.length,rawExifBytes:new Uint8Array(tiff),rawTrailingBytes:new Uint8Array(tail)};
}
