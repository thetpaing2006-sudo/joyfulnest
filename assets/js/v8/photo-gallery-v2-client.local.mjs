import {parseModerationRejection} from './photo-moderation-warning.mjs';
// Local browser integration client for 08C/08D. Never installed by default.
// No production URL, public cache key, Drive ID, storage credentials or raw EXIF.
import {encodePhotoPublicationWireV2} from './photo-transport-wire-v2.mjs';
const ORIGIN='https://photo-v2.fixture.test',BASE='/api/family/photo-v2/';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
export function createLocalPhotoGalleryClient({enabled=false,origin=globalThis.location?.origin,request=globalThis.fetch,identity}={}){
 check(enabled===true&&origin===ORIGIN&&typeof request==='function'&&typeof identity==='function','photo-v2-client-disabled');
 return makeClient({origin,request,identity});
}
// Production constructor is separate from the reserved fixture opt-in. The
// caller must check server capability on every action; Worker still authorizes.
export function createProductionPhotoGalleryClient({origin=globalThis.location?.origin,request=globalThis.fetch,identity,authorize}={}){
 check(origin==='https://joyfulnest.life'&&typeof request==='function'&&typeof identity==='function'&&typeof authorize==='function','photo-v2-client-disabled');
 return makeClient({origin,request,identity,authorize});
}
function makeClient({origin,request,identity,authorize=null}){
 const production=authorize!==null;
 const receipt=r=>r?.productionReady===false&&(!production||r.earlyAccess===true);
 const who=identity();check(typeof who==='string'&&who.length>0,'photo-v2-session-required');
 const controller=new AbortController();
 const guard=()=>check(!controller.signal.aborted&&identity()===who,'photo-v2-session-changed');
 async function send(path,options={},context=null){
  guard();
  if(production){check(await authorize(path,context)===true,'photo-v2-not-ready');guard();}
  let response;
  try{
   response=await request(origin+BASE+path,{...options,credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
  }catch(err){
   guard();
   if(err?.name==='AbortError')throw Object.assign(new Error('photo-v2-cancelled'),{code:'photo-v2-cancelled'});
   throw Object.assign(new Error('photo-v2-network-error'),{code:'photo-v2-network-error',cause:err});
  }
  guard();
  if(production&&path==='publish'&&response.status===409){
   const data=await response.json().catch(()=>null);guard();
   if(data?.code==='duplicate-publication-archive'&&Array.isArray(data.duplicateIndices)&&data.duplicateIndices.length>0&&Number.isInteger(context?.photoCount)&&data.duplicateIndices.every(i=>Number.isInteger(i)&&i>=0&&i<context.photoCount))throw Object.assign(Error(data.code),{code:data.code,duplicateIndices:[...new Set(data.duplicateIndices)],draftUnlockAllowed:data.draftUnlockAllowed===true});
   const serverCode=typeof data?.code==='string'&&/^[a-z][a-z0-9_-]{0,79}$/.test(data.code)?data.code:null;
   throw Object.assign(new Error(serverCode||'photo-v2-request-failed'),{code:serverCode||'photo-v2-request-failed',httpStatus:response.status,serverCode});
  }
  if(production&&path==='publish'&&(
   response.status===202||
   response.status===422||
   response.status===503
  )){
   const data=await response.json().catch(()=>null);
   guard();
   const rejection=parseModerationRejection(data,context?.photoCount);
   if(response.status===202){
    check(
     rejection?.code==='photo-owner-review-pending'&&
     !!rejection.ownerReviewRequestId&&
     rejection.draftUnlockAllowed===false,
     'photo-v2-invalid-review-response'
    );
   }
   if(rejection){
    throw Object.assign(
     new Error(rejection.code),
     rejection
    );
   }
   const serverCode=typeof data?.code==='string'&&/^[a-z][a-z0-9_-]{0,79}$/.test(data.code)?data.code:null;
   throw Object.assign(new Error(serverCode||'photo-v2-request-failed'),{code:serverCode||'photo-v2-request-failed',httpStatus:response.status,serverCode});
  }
  if(!response.ok){
   const data=await response.json().catch(()=>null);guard();
   const serverCode=typeof data?.code==='string'&&/^[a-z][a-z0-9_-]{0,79}$/.test(data.code)?data.code:null;
   throw Object.assign(new Error(serverCode||'photo-v2-request-failed'),{code:serverCode||'photo-v2-request-failed',httpStatus:response.status,serverCode});
  }
  return response;
 }
 const qs=q=>new URLSearchParams(q).toString();
 async function json(path,options,context){
  const response=await send(path,options,context);
  const data=await response.json();guard();return data;
 }
 async function page(path){
  const result=await json(path);
  check(receipt(result)&&Array.isArray(result.photos)&&result.photos.length<=50&&typeof result.hasMore==='boolean'&&result.photos.every(p=>id(p.photoId)&&p.version===2&&Number.isInteger(p.position)&&p.position>=0&&p.position<=8&&typeof p.caption==='string'&&p.caption.length<=300),'photo-v2-invalid-gallery');
  return {photos:result.photos.map(({photoId,position,caption,version})=>({photoId,position,caption,version})),hasMore:result.hasMore};
 }
 return {
  dispose(){controller.abort();},
  async publish(input,body=''){
   if(production)check(input.audience==='family','photo-v2-primary-only');
   const result=await json('publish',{method:'POST',body:encodePhotoPublicationWireV2(input,body)},{destination:input.destination,albumId:input.albumId,photoCount:input.photos?.length});
   check(result?.published===true&&receipt(result)&&id(result.batchId)&&(result.postId===null||id(result.postId))&&Array.isArray(result.photoIds)&&result.photoIds.length>=1&&result.photoIds.length<=9&&result.photoIds.every(id),'photo-v2-invalid-publication');
   // Optional receipt-only place labels. Drop unrecognized/malformed
   // enrichment rather than treating a successful publication as failed.
   const places=result.geoPlaces,seen=new Set();
   const valid=input.audience==='family'&&Array.isArray(places)&&places.length<=result.photoIds.length&&places.every(p=>{
    if(!p||!result.photoIds.includes(p.photoId)||seen.has(p.photoId)||p.source!=='joyfulnest_geo'||typeof p.placeName!=='string'||p.placeName.length<1||p.placeName.length>250||p.placeName.trim()!==p.placeName||/[\u0000-\u001f\u007f]/.test(p.placeName))return false;
    seen.add(p.photoId);return true;
   });
   const geoPlaces=valid?places.map(({photoId,placeName,source})=>({photoId,placeName,source})):[];
   return {published:true,batchId:result.batchId,postId:result.postId,photoIds:result.photoIds,reused:result.reused===true,...(geoPlaces.length?{geoPlaces}:{})};
  },
  listPost(postId){check(id(postId),'photo-v2-invalid-id');return page('post?'+qs({postId}));},
  listAlbum(albumId,offset=0){check(id(albumId)&&Number.isInteger(offset)&&offset>=0&&offset<=5000,'photo-v2-invalid-id');return page('album?'+qs({albumId,offset}));},
  async saveToMemories(postId,albumId,photoIds){
   check(id(postId)&&id(albumId)&&Array.isArray(photoIds)&&photoIds.length>=1&&photoIds.length<=9&&photoIds.every(id)&&new Set(photoIds).size===photoIds.length,'photo-v2-invalid-save');
   const r=await json('save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({postId,albumId,photoIds})},{albumId});
   check(r?.saved===true&&receipt(r)&&Number.isInteger(r.added)&&r.added>=0&&r.added<=photoIds.length&&r.reused===photoIds.length-r.added&&Array.isArray(r.photoIds)&&r.photoIds.length===photoIds.length&&r.photoIds.every((x,i)=>x===photoIds[i]),'photo-v2-invalid-save-receipt');
   return {saved:true,added:r.added,reused:r.reused,photoIds:[...photoIds]};
  },
  async editMetadata(scope,scopeId,photoId,edit){
   check(['album','post'].includes(scope)&&id(scopeId)&&id(photoId),'photo-v2-invalid-id');
   check(edit&&typeof edit==='object'&&!Array.isArray(edit)&&Object.keys(edit).length>0&&Object.keys(edit).every(k=>['placeName','hidden'].includes(k)),'photo-v2-invalid-edit');
   const clean={};
   if(Object.hasOwn(edit,'placeName')){const p=edit.placeName;check(typeof p==='string'&&p.length>0&&p.length<=250&&p.trim()===p&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(p),'photo-v2-invalid-edit');clean.placeName=p;}
   if(Object.hasOwn(edit,'hidden')){check(typeof edit.hidden==='boolean','photo-v2-invalid-edit');clean.hidden=edit.hidden;}
   const result=await json('metadata-edit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope,scopeId,photoId,edit:clean})},{scope,scopeId,photoId});
   check(result?.saved===true,'photo-v2-invalid-edit-receipt');
   return {saved:true};
  },
  async metadata(scope,scopeId,photoId){
   check(['album','post'].includes(scope)&&id(scopeId)&&id(photoId),'photo-v2-invalid-id');
   const result=await json('metadata?'+qs({scope,scopeId,photoId}));
   const m=result?.metadata;check(m&&typeof m==='object'&&!Array.isArray(m),'photo-v2-invalid-metadata');
   const out={};
   if(typeof m.photoDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(m.photoDate))out.photoDate=m.photoDate;
   if(typeof m.photoTime==='string'&&/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(m.photoTime))out.photoTime=m.photoTime;
   for(const k of ['cameraMake','cameraModel'])if(typeof m[k]==='string'&&m[k].length<=128&&/^[\x20-\x7e]+$/.test(m[k]))out[k]=m[k];
   if(Number.isInteger(m.iso)&&m.iso>0&&m.iso<10000000)out.iso=m.iso;
   if(typeof m.placeName==='string'&&m.placeName.length>0&&m.placeName.length<=250&&m.placeName.trim()===m.placeName&&!/[\u0000-\u001f\u007f]/.test(m.placeName))out.placeName=m.placeName;
   if(result.locationEdit&&typeof result.locationEdit.hidden==='boolean')out.locationEdit={hidden:result.locationEdit.hidden};
   return out;
  },
  async media(scope,scopeId,photoId,kind){
   check(['album','post'].includes(scope)&&id(scopeId)&&id(photoId)&&['viewer','thumbnail'].includes(kind),'photo-v2-invalid-media');
   const response=await send('media?'+qs({scope,scopeId,photoId,kind}));
   const mime=response.headers.get('Content-Type')?.split(';')[0],limit=kind==='viewer'?600000:80000;
   check(['image/jpeg','image/webp'].includes(mime)&&response.body,'photo-v2-invalid-media');
   const reader=response.body.getReader(),parts=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();guard();if(done)break;size+=value.length;check(size<=limit,'photo-v2-invalid-media');parts.push(value);}}
   finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   guard();check(size>0,'photo-v2-invalid-media');return new Blob(parts,{type:mime});
  }
 };
}
