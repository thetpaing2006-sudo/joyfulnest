// Local review component. No cleanup, no external writes, no legacy guard changes.
import {preparePhotoV2Recovery} from './photo-v2-recovery-authorization.mjs';
const valid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const denied=()=>({status:'denied',cleanupAuthorized:false,recoveryAuthorized:false});
// storage is a dedicated Durable Object storage instance, shared by ALL recovery jobs.
// Do not shard by family: overlapping source/target pairs must serialize together.
export async function reserveRecoveryFence({enabled=false,scope,adapters,storage}={}){
 try{
  if(enabled!==true||!storage?.transaction||!scope||!['jobId','sourceFamilyId','targetFamilyId'].every(k=>valid(scope[k])))return denied();
  const s=Object.freeze({...scope});
  const p=await preparePhotoV2Recovery({enabled,scope:s,adapters});
  if(p.status!=='preflight-verified')return denied();
  return await storage.transaction(async tx=>{
   const jk='job:'+s.jobId, sk='family:'+s.sourceFamilyId, tk='family:'+s.targetFamilyId;
   const [j,a,b]=await Promise.all([tx.get(jk),tx.get(sk),tx.get(tk)]);
   const same=x=>x?.jobId===s.jobId&&x?.key===p.key;
   if(j||a||b){if(same(j)&&same(a)&&same(b)&&j.sourceFamilyId===s.sourceFamilyId&&j.targetFamilyId===s.targetFamilyId)return {...denied(),status:'already-reserved'};return denied();}
   const record={jobId:s.jobId,key:p.key,sourceFamilyId:s.sourceFamilyId,targetFamilyId:s.targetFamilyId,state:'reserved'};
   await tx.put(jk,record);await tx.put(sk,{jobId:s.jobId,key:p.key});await tx.put(tk,{jobId:s.jobId,key:p.key});
   return {...denied(),status:'reserved'};
  });
 }catch{return denied();}
}
// Intentionally no release/expiry or destructive execution API. A reservation is
// not a D1 write fence; production wiring must atomically guard every writer.
