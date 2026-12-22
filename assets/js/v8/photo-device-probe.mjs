// Local device diagnostic only. No upload, raw EXIF output or conversion.
import {extractPhotoExif} from './photo-exif.mjs';
import {inspectRasterHeader,ARCHIVE_POLICY} from './photo-archive.mjs';
export async function probePhotoDevice(file,{bitmapFactory=globalThis.createImageBitmap}={}){
 const out={format:'unknown',metadata:'unverified',orientation:null,decoded:null,orientationVerified:false,publishSupported:false};
 if(!(file instanceof Blob)||!file.size||file.size>ARCHIVE_POLICY.maxSourceBytes)return {...out,error:'source-size'};
 const bytes=new Uint8Array(await file.arrayBuffer());
 out.format=bytes[0]===255&&bytes[1]===216?'jpeg':String.fromCharCode(...bytes.subarray(4,8))==='ftyp'?'heif':'unknown';
 if(!['jpeg','heif'].includes(out.format))return {...out,error:'unsupported-format'};
 try{const meta=extractPhotoExif(bytes);out.metadata=meta.hasExif?'present':'absent';out.orientation=meta.metadata?.orientation??1;out.omittedTags=meta.omitted.length;}
 catch(e){out.metadata='unverified';out.metadataError=e.code||'metadata-unverified';}
 if(out.format==='jpeg'){try{const head=inspectRasterHeader(bytes,'jpeg');if(head.width*head.height>ARCHIVE_POLICY.maxPixels)return {...out,error:'pixel-limit'};}catch(e){return {...out,error:e.code||'invalid-jpeg'};}}
 if(typeof bitmapFactory!=='function')return {...out,error:'native-decoder-unavailable'};
 let bitmap;
 try{
  bitmap=await bitmapFactory(file,{imageOrientation:'from-image',colorSpaceConversion:'default'});
  const w=bitmap?.width,h=bitmap?.height;
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w*h>ARCHIVE_POLICY.maxPixels)return {...out,error:'pixel-limit'};
  out.decoded={width:w,height:h};
  if(out.format==='jpeg'&&out.metadata!=='unverified'){
   const head=inspectRasterHeader(bytes,'jpeg'),swap=out.orientation>=5&&out.orientation<=8;
   out.orientationVerified=w===(swap?head.height:head.width)&&h===(swap?head.width:head.height);
   // This is only a decode/orientation check; not an archive or upload proof.
  }
  if(out.format==='heif')out.error='heif-transform-and-private-preservation-uat-required';
  return out;
 }catch(e){return {...out,error:'native-decode-failed'};}finally{bitmap?.close?.();}
}
