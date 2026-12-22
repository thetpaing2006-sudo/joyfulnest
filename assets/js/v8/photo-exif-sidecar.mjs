// JN-V8-008C.2 08A.4 — PRIVATE, local-only JPEG TIFF archival sidecar.
// No DB/Drive/R2 calls, no upload or display integration. The payload may include
// exact location, serials, proprietary data and a private embedded thumbnail.
import {copyPrivateJpegExifPayload,restorePhotoExif,inspectPrivateJpegEnvelope} from './photo-exif.mjs';

const MAGIC=new Uint8Array([74,78,69,88,73,70,48,49]); // JNEXIF01
const HEADER=116,MAX_PAYLOAD=65526,MAX_SOURCE=32*1024*1024,MAX_ARCHIVE=2_000_000;
export class PrivateExifSidecarError extends Error{
 constructor(code){super('Private EXIF sidecar: '+code);this.name='PrivateExifSidecarError';this.code=code;}
}
const check=(ok,code)=>{if(!ok)throw new PrivateExifSidecarError(code);};
const input=(value,max)=>{const b=value instanceof Uint8Array?value:value instanceof ArrayBuffer?new Uint8Array(value):null;check(b&&b.length>0&&b.length<=max,'invalid-size-or-input');return new Uint8Array(b);};
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
async function sha256(b,cryptoProvider){
 check(typeof cryptoProvider?.subtle?.digest==='function','secure-sha256-required');
 const hash=new Uint8Array(await cryptoProvider.subtle.digest('SHA-256',b));
 check(hash.length===32,'invalid-sha256');return hash;
}
function verifyArchiveAgainstSource(src,archive){
 // Verify the exact candidate is the canonical JPEG restored from this source.
 // Acknowledge omissions solely for this isolated verification, never for upload.
 const canonical=restorePhotoExif(src,archive,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true,replaceEncoderExif:true});
 check(equal(canonical.bytes,archive),'archive-source-exif-mismatch');
}
export function inspectPrivateJpegExifCapture(source){
 const src=input(source,MAX_SOURCE),envelope=inspectPrivateJpegEnvelope(src);
 if(envelope.trailingBytes)return {...envelope,copyVerified:false};
 const first=copyPrivateJpegExifPayload(src),again=copyPrivateJpegExifPayload(src);
 check(first===null?again===null:again&&equal(first,again),'capture-copy-mismatch');
 // Diagnostic only, no metadata contents or hash values in display.
 return {hasExif:first!==null,payloadBytes:first?.length??0,copyVerified:true};
}
export async function createPrivateJpegExifSidecar(source,archive,{cryptoProvider=globalThis.crypto}={}){
 const src=input(source,MAX_SOURCE),out=input(archive,MAX_ARCHIVE);
 const payload=copyPrivateJpegExifPayload(src);
 verifyArchiveAgainstSource(src,out);
 if(payload===null)return null;
 check(payload.length<=MAX_PAYLOAD,'payload-size');
 const sourceHash=await sha256(src,cryptoProvider),archiveHash=await sha256(out,cryptoProvider),payloadHash=await sha256(payload,cryptoProvider);
 const data=new Uint8Array(HEADER+payload.length),d=view(data);
 data.set(MAGIC);d.setUint32(8,src.length);d.setUint32(12,out.length);d.setUint32(16,payload.length);
 data.set(sourceHash,20);data.set(archiveHash,52);data.set(payloadHash,84);data.set(payload,HEADER);
 return data;
}
// Verify archive identity and payload readback. If original browser bytes are
// provided, verify their exact identity and payload too. SHA-256 is integrity,
// not authentication or access control. Never return the payload to a guest.
export async function verifyPrivateJpegExifSidecar(sidecar,archive,{source,cryptoProvider=globalThis.crypto}={}){
 const data=input(sidecar,HEADER+MAX_PAYLOAD),out=input(archive,MAX_ARCHIVE);
 check(data.length>=HEADER&&equal(data.subarray(0,8),MAGIC),'invalid-header');
 const d=view(data),sourceBytes=d.getUint32(8),archiveBytes=d.getUint32(12),payloadBytes=d.getUint32(16);
 check(sourceBytes>=12&&sourceBytes<=MAX_SOURCE&&archiveBytes===out.length&&payloadBytes>=8&&payloadBytes<=MAX_PAYLOAD&&data.length===HEADER+payloadBytes,'length-mismatch');
 const payload=data.subarray(HEADER);
 check(equal(await sha256(out,cryptoProvider),data.subarray(52,84)),'archive-hash-mismatch');
 check(equal(await sha256(payload,cryptoProvider),data.subarray(84,116)),'payload-hash-mismatch');
 let sourceVerified=false;
 if(source!==undefined){
  const src=input(source,MAX_SOURCE);
  check(src.length===sourceBytes&&equal(await sha256(src,cryptoProvider),data.subarray(20,52)),'source-hash-mismatch');
  const original=copyPrivateJpegExifPayload(src);
  check(original!==null&&equal(original,payload),'source-payload-mismatch');
  verifyArchiveAgainstSource(src,out);sourceVerified=true;
 }
 return {payloadBytes,sidecarBytes:data.length,sourceBytes,archiveBytes,sourceVerified,rawExifBytes:new Uint8Array(payload)};
}
