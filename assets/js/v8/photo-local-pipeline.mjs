// 08A.6/7 local orchestration candidate — no uploader, D1, Drive, R2, or UI.
// Private assets and cache candidates are deliberately separated.
// Never use queue outputs as authority for actual storage/access.
import {prepareArchivePhoto,ARCHIVE_POLICY} from './photo-archive.mjs';
import {prepareDisplayDerivatives} from './photo-display-derivatives.mjs';
import {inspectPrivateJpegSupplement,createPrivateJpegSupplement,verifyPrivateJpegSupplement} from './photo-original-supplement.mjs';

export class LocalPhotoPipelineError extends Error{
 constructor(code){super('Local photo pipeline: '+code);this.name='LocalPhotoPipelineError';this.code=code;}
}
const check=(ok,code)=>{if(!ok)throw new LocalPhotoPipelineError(code);};
const alive=s=>check(!s?.aborted,'cancelled');
const notice=(cb,event)=>{try{cb(event);}catch{}};
const reason=e=>typeof e?.code==='string'?e.code:'local-processing-failed';
async function readJpeg(file,signal){
 alive(signal);check(file instanceof Blob&&file.size>0&&file.size<=ARCHIVE_POLICY.maxSourceBytes,'source-size');
 const b=new Uint8Array(await file.arrayBuffer());alive(signal);
 check(b[0]===255&&b[1]===216,'local-jpeg-only');return b;
}
async function identity(b,cryptoProvider){
 check(typeof cryptoProvider?.subtle?.digest==='function','secure-sha256-required');
 const h=new Uint8Array(await cryptoProvider.subtle.digest('SHA-256',b));
 check(h.length===32,'invalid-sha256');return Array.from(h,x=>x.toString(16).padStart(2,'0')).join('');
}
async function prepareSnapshot(src,sourceHash,{allowMetadataReview=false,allowJpegFallback=false,signal,cryptoProvider,onProgress=()=>{},archiveCodec,displayCodec}={}){
 alive(signal);const original=inspectPrivateJpegSupplement(src);
 check(!original.trailingBytes||allowMetadataReview===true,'source-trailing-review-required');
 const archive=await prepareArchivePhoto(new Blob([src],{type:'image/jpeg'}),{
  ...(archiveCodec?{codec:archiveCodec}:{}),signal,allowOmittedMetadata:allowMetadataReview,onProgress:e=>notice(onProgress,{stage:'archive',...e})});
 alive(signal);notice(onProgress,{stage:'private-supplement',phase:'verifying'});
 const out=new Uint8Array(await archive.blob.arrayBuffer());alive(signal);
 const data=await createPrivateJpegSupplement(src,out,{cryptoProvider});alive(signal);
 let supplement=null,verification=null;
 if(data){
  const verified=await verifyPrivateJpegSupplement(data,out,{source:src,cryptoProvider});alive(signal);
  check(verified.sourceVerified,'private-supplement-unverified');
  supplement=new Blob([data],{type:'application/octet-stream'});
  verification={sourceVerified:true,payloadBytes:verified.payloadBytes,trailingBytes:verified.trailingBytes,supplementBytes:verified.supplementBytes};
 }
 // Metadata review is accepted only with verified private preservation.
 if(archive.reviewReasons.includes('approved-metadata-omissions')||original.trailingBytes){
  check(supplement&&verification?.sourceVerified===true,'private-supplement-unverified');
  check(verification.payloadBytes===original.payloadBytes&&verification.trailingBytes===original.trailingBytes,'private-supplement-size-mismatch');
 }
 const display=await prepareDisplayDerivatives(archive.blob,{...(displayCodec?{codec:displayCodec}:{}),signal,allowJpegFallback,onProgress:e=>notice(onProgress,{stage:'display',...e})});alive(signal);
 const reasons=[...archive.reviewReasons];
 if(original.trailingBytes)reasons.push('source-trailing-private-review');
 if(display.status==='review')reasons.push('display-review');
 const status=reasons.length?'review':'candidate';
 const result={
  status,reviewReasons:reasons,productionReady:false,
  privateAssets:{archive:archive.blob,supplement,sourceHash,verification},
  cacheCandidates:{viewer:display.viewer.blob,thumbnail:display.thumbnail.blob,memoryCard:'viewer',cinematic:'viewer'},
  summary:{archive:{bytes:archive.bytes,width:archive.width,height:archive.height,quality:archive.quality,preservedTags:archive.preservedTags},
   supplement:verification,display:Object.fromEntries(['viewer','thumbnail'].map(k=>[k,{bytes:display[k].bytes,width:display[k].width,height:display[k].height,mime:display[k].mime,status:display[k].status}])),
   privateBytes:archive.bytes+(supplement?.size||0)}
 };
 notice(onProgress,{stage:'ready',status});return result;
}
export async function prepareLocalPhoto(file,{cryptoProvider=globalThis.crypto,signal,...options}={}){
 const src=await readJpeg(file,signal),sourceHash=await identity(src,cryptoProvider);alive(signal);
 return prepareSnapshot(src,sourceHash,{...options,signal,cryptoProvider});
}
// One active item, maximum nine; duplicates of completed photos in this batch
// only. Failed/cancelled items never publish partial artifacts. Not global or
// server duplicate detection. No persistent queue or background upload claim.
export async function runLocalPhotoQueue(files,{signal,onProgress=()=>{},cryptoProvider=globalThis.crypto,...options}={}){
 check(Array.isArray(files)&&files.length>0&&files.length<=9,'photo-count');
 const done=new Set(),results=[];
 for(let i=0;i<files.length;i++){
  if(signal?.aborted){results.push({index:i,status:'cancelled'});continue;}
  notice(onProgress,{index:i,total:files.length,stage:'selected'});
  try{
   const src=await readJpeg(files[i],signal),sourceHash=await identity(src,cryptoProvider);alive(signal);
   if(done.has(sourceHash)){results.push({index:i,status:'duplicate-local'});continue;}
   const result=await prepareSnapshot(src,sourceHash,{...options,signal,cryptoProvider,onProgress:e=>notice(onProgress,{index:i,total:files.length,...e})});alive(signal);
   done.add(sourceHash);results.push({index:i,status:result.status,result});
  }catch(e){results.push({index:i,status:signal?.aborted?'cancelled':'error',error:reason(e)});}
 }
 return {productionReady:false,results};
}
