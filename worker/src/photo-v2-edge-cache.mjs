// 08F isolated Cache API adapter: only authorized V2 thumbnail/viewer proof.
// Never return Cache API responses or internal cache keys to browsers; caller
// retains current authorization and rechecks after the asynchronous read.
// Exact fixture origin only, not registered on production or a public route.
import {photoKey} from './photo-r2-pilot.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const max=kind=>kind==='thumbnail'?80000:kind==='viewer'?600000:0;
export function validV2DisplayProof(p){
 return !!p&&id(p.familyId)&&id(p.photoId)&&id(p.driveFileId)&&max(p.kind)>0&&['image/webp','image/jpeg'].includes(p.mime)&&sha(p.sha256)&&Number.isSafeInteger(p.size)&&p.size>0&&p.size<=max(p.kind)&&Number.isSafeInteger(p.expiresAt)&&p.key===photoKey(p.familyId,p.photoId,p.kind,p.driveFileId);
}
async function verifiedBlob(blob,p){
 if(!(blob instanceof Blob)||blob.type!==p.mime||blob.size!==p.size)return null;
 return await digest(await blob.arrayBuffer())===p.sha256?blob:null;
}
async function bounded(response,p){
 if(!response||response.status!==200||response.headers.get('Content-Type')!==p.mime||response.headers.get('Content-Length')!==String(p.size)||!response.body)return null;
 const reader=response.body.getReader(),out=new Uint8Array(p.size);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>out.length)return null;out.set(value,offset);offset+=value.length;}}
 finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 return offset===out.length&&await digest(out)===p.sha256?new Blob([out],{type:p.mime}):null;
}
export function createPhotoV2EdgeReader({enabled=false,origin,cache,readR2,clock=Date.now,ttlSeconds=300}={}){
 if(enabled!==true||origin!=='https://photo-v2.fixture.test'||typeof readR2!=='function'||!['match','put','delete'].every(k=>typeof cache?.[k]==='function')||!Number.isInteger(ttlSeconds)||ttlSeconds<1||ttlSeconds>300)throw Error('private-edge-disabled');
 return async proof=>{
  if(!validV2DisplayProof(proof)||proof.expiresAt<=clock())return null;
  const keyHash=await digest(new TextEncoder().encode(JSON.stringify([proof.familyId,proof.photoId,proof.kind,proof.driveFileId,proof.sha256,proof.mime,proof.size,proof.expiresAt])));
  const key=new Request(origin+'/__jn_photo_v2_internal_edge/'+keyHash);
  // Short-lived internal response only; never used as an authorization proof.
  try{
   const hit=await cache.match(key);
   if(hit){
    const expiry=Number(hit.headers.get('X-JN-Internal-Expires'));
    const result=Number.isSafeInteger(expiry)&&expiry>clock()&&expiry<=proof.expiresAt?await bounded(hit,proof):null;
    if(result&&proof.expiresAt>clock()&&expiry>clock())return result;
    void hit.body?.cancel().catch(()=>{});await cache.delete(key);
   }
  }catch{} // A Cache API error must not bypass the exact R2 verifier.
  if(proof.expiresAt<=clock())return null;
  const blob=await verifiedBlob(await readR2(proof),proof);
  if(!blob||proof.expiresAt<=clock())return null;
  const expiry=Math.min(proof.expiresAt,clock()+ttlSeconds*1000),ttl=Math.floor((expiry-clock())/1000);
  if(ttl>0)try{await cache.put(key,new Response(blob,{headers:{'Content-Type':proof.mime,'Content-Length':String(proof.size),'Cache-Control':'public, max-age='+ttl,'X-JN-Internal-Expires':String(expiry),'X-Content-Type-Options':'nosniff'}}));}catch{}
  return proof.expiresAt>clock()?blob:null;
 };
}
