import {moderationWarningText} from './photo-moderation-warning.mjs';
// 08H.8.8.5 production UI candidate. No query-string or window fixture flag
// can enable production writes. Capability comes from the authenticated Worker.
import {createProductionPhotoGalleryClient} from './photo-gallery-v2-client.local.mjs';
import {photoV2Identity,primaryRole,createV2DraftQueue,createV2Publication,createV2MemoryUpload,photoV2Error} from './photo-ui-v2.local.mjs';
const ORIGIN='https://joyfulnest.life',CAP=ORIGIN+'/api/family/photo-v2/ui-capability';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const none=Object.freeze({reads:false,livingUpload:false,memoryUpload:false,save:false});
const valid=r=>r?.reads===true&&['livingUpload','memoryUpload','save'].every(k=>typeof r[k]==='boolean');
export function createPhotoV2CapabilityGate({origin=globalThis.location?.origin,identity=photoV2Identity,request=globalThis.fetch,now=Date.now}={}){
 let who=null,epoch=0;const cache=new Map();
 function invalidate(){++epoch;for(const e of cache.values())e.controller.abort();cache.clear();who=null;}
 async function capability(albumId=null,{refresh=false}={}){
  if(origin!==ORIGIN||typeof request!=='function'||albumId!==null&&!id(albumId))return none;
  const current=identity();let role=null;try{role=JSON.parse(current)?.[2];}catch{}
  if(current!==who){invalidate();who=current;}
  if(!current||!primaryRole(role))return none;
  const key=albumId??'',old=cache.get(key),start=epoch;
  if(old&&(!refresh||old.pending)&&(old.pending||old.until>now()))return old.promise;
  if(old)old.controller.abort();
  const controller=new AbortController(),entry={controller,pending:true,until:0,promise:null};
  entry.promise=(async()=>{
   try{
    const response=await request(CAP+(albumId===null?'':'?'+new URLSearchParams({albumId})),{credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal});
    if(!response.ok)return none;const r=await response.json();
    if(start!==epoch||current!==identity()||controller.signal.aborted||!valid(r))return none;
    return Object.freeze({reads:true,livingUpload:r.livingUpload,memoryUpload:r.memoryUpload,save:r.save});
   }catch{return none;}
   finally{entry.pending=false;entry.until=now()+10000;}
  })();
  cache.set(key,entry);
  // Avoid unbounded retention of album-specific capabilities.
  if(cache.size>24){for(const [k,e] of cache){if(k!==key&&!e.pending){e.controller.abort();cache.delete(k);break;}}}
  return entry.promise;
 }
 async function authorize(path,context){
  if(path==='publish'){
   const c=await capability(context?.destination==='memory'?context.albumId:null);
   return context?.destination==='living'?c.livingUpload:context?.destination==='memory'&&c.memoryUpload;
  }
  if(path==='save')return (await capability()).save;
  // Keep album reads on the same authenticated capability as the album mount.
  const [action,query='']=path.split('?');
  const params=new URLSearchParams(query);
  const albumId=action==='album'?params.get('albumId'):
   ['media','metadata'].includes(action)&&params.get('scope')==='album'?params.get('scopeId'):null;
  return (await capability(albumId)).reads;
 }
 return Object.freeze({capability,authorize,invalidate});
}
// Only eligible existing-album JPEG batches choose V2 before an attempt.
// Mixed/HEIC/video, new albums, stories and large batches retain legacy upload.
// Once V2 holds an ambiguous publication, always retry its original route.
export function shouldUseProductionMemoryV2({locked=false,capability,albumId,drafts}={}){
 if(locked===true)return true;
 return capability?.memoryUpload===true&&id(albumId)&&Array.isArray(drafts)&&drafts.length>=1&&drafts.length<=9&&drafts.every(d=>
  d?.file instanceof Blob&&d.file.size>0&&d.file.size<=25*1024*1024&&(d.file.type==='image/jpeg'||!d.file.type&&/\.jpe?g$/i.test(d.file.name||''))&&
  typeof d.caption==='string'&&d.caption.length<=300&&typeof d.story==='string'&&!d.story.trim());
}
export function installProductionPhotoV2UI(){
 if(globalThis.location?.origin!==ORIGIN||!globalThis.window)return null;
 const gate=createPhotoV2CapabilityGate();
 const runtime={mode:'production',enabled:true,identity:photoV2Identity,capability:gate.capability,
  client:()=>createProductionPhotoGalleryClient({identity:photoV2Identity,authorize:gate.authorize}),
  createQueue:options=>createV2DraftQueue({...options,allowMetadataReview:true}),
  createPublication:()=>createV2Publication({client:runtime.client()}),
  shouldUseMemory:shouldUseProductionMemoryV2,
  moderationWarning:moderationWarningText,
  error:(input,t=(en,my)=>en)=>{
   const errObj=input&&typeof input==='object'?input:null;
   const code=typeof input==='string'?input:(errObj?.serverCode||errObj?.code||'');
   const httpStatus=Number.isInteger(errObj?.httpStatus)?errObj.httpStatus:null;
   const photoIndex=Number.isInteger(errObj?.photoIndex)&&errObj.photoIndex>=0?errObj.photoIndex:null;
   const prefix=photoIndex!==null?t(`Photo ${photoIndex+1}: `,`ပုံ ${photoIndex+1} — `):'';
   const suffix=(()=>{
    const parts=[];
    if(httpStatus)parts.push('HTTP '+httpStatus);
    if(code&&/^[a-z][a-z0-9_-]{0,79}$/.test(code))parts.push(code);
    return parts.length?' ['+parts.join(' · ')+']':'';
   })();
   if(code==='photo-owner-review-pending')return prefix+t(
    'This photo is awaiting Owner Review. Keep your draft and retry after approval.',
    'ဤဓာတ်ပုံသည် မိသားစုပိုင်ရှင်၏ စစ်ဆေးမှုကို စောင့်ဆိုင်းနေပါသည်။ မူကြမ်းကို မဖျက်ဘဲ ခွင့်ပြုချက်ရရှိပါက ပြန်လည်တင်ပါ။'
   );
   if(code==='photo-moderation-rejected')return prefix+moderationWarningText('uncertain-content',t);
   if(code==='photo-owner-review-unavailable')return prefix+t('Owner Review is currently unavailable. This photo was not posted.','မိသားစုပိုင်ရှင်၏ စစ်ဆေးမှုကို လောလောဆယ် မရရှိနိုင်ပါ။ ဤဓာတ်ပုံကို မတင်ထားပါ။');
   if(code==='photo-moderation-unavailable')return prefix+moderationWarningText('moderation-unavailable',t);
   if(code==='photo-v2-jpeg-only'||code==='local-jpeg-only')return prefix+t('This file is not a valid JPEG photo.','ဤဖိုင်သည် မှန်ကန်သော JPEG ဓာတ်ပုံ မဟုတ်ပါ။');
   if(code==='photo-v2-primary-only')return t('Choose Family only for these photos.','ဤပုံများအတွက် မိသားစုဝင်များသာ ရွေးပါ။');
   if(code==='photo-v2-not-ready')return t('Photo uploads are temporarily unavailable. Your draft is kept — retry shortly.','ဓာတ်ပုံတင်ခြင်း ခေတ္တမရရှိနိုင်ပါ။ မူကြမ်းကို ထိန်းထားပါသည် — ခဏနေ ပြန်ကြိုးစားပါ။')+suffix;
   if(code==='photo-v2-network-error')return prefix+t('Network connection dropped or timed out. Your draft is kept — tap again to retry.','အင်တာနက်လိုင်း ပြတ်တောက်သွားပါသည် သို့မဟုတ် အချိန်ကုန်သွားပါသည်။ မူကြမ်းကို ထိန်းထားပါသည် — ပြန်နှိပ်၍ ကြိုးစားပါ။');
   if(code==='photo-v2-batch-limit'||code==='wire-byte-limit'||code==='batch-byte-limit'||httpStatus===413)return t('Selected photos exceed the 32 MB upload batch limit. Upload fewer photos at once.','ရွေးထားသော ပုံများသည် တစ်ကြိမ်တင်နိုင်သည့် 32 MB ကန့်သတ်ချက် ကျော်နေပါသည်။ ပုံအရေအတွက် လျှော့၍ တင်ပါ။')+suffix;
   if(code==='source-size')return prefix+t('This photo exceeds the 25 MB file size limit.','ဤဓာတ်ပုံသည် 25 MB ဖိုင်အရွယ်အစား ကန့်သတ်ချက် ကျော်နေပါသည်။');
   if(code==='pixel-limit')return prefix+t('This photo resolution is larger than supported.','ဤဓာတ်ပုံ၏ Resolution သည် ခွင့်ပြုထားသည်ထက် ကြီးနေပါသည်။');
   if(code==='archive-size-review-required')return prefix+t('This photo could not be compressed under the 2 MB archive limit. Try uploading a smaller copy.','ဤဓာတ်ပုံကို 2 MB အောက် ချုံ့၍ မရနိုင်ပါ။ အရွယ်သေးသော ပုံဖြင့် ပြန်စမ်းပါ။');
   if(code==='heif-device-validation-required')return prefix+t('HEIC photos cannot be prepared directly here. Convert to JPEG or select fewer photos.','HEIC ပုံကို ဤနေရာတွင် တိုက်ရိုက် ပြင်ဆင်၍မရပါ။ JPEG သို့ပြောင်း၍ တင်ပါ။');
   if(code==='reservation-busy')return t('The previous upload attempt is still finishing. Wait a few seconds and retry the same draft.','ယခင်တင်နေမှု ဆာဗာဘက်တွင် ပြီးဆုံးရန် လုပ်နေဆဲပါ။ စက္ကန့်အနည်းငယ်စောင့်ပြီး မူလမူကြမ်းအတိုင်း ပြန်နှိပ်ပါ။')+suffix;
   if(code==='drive_reconnect_required'||code==='drive_unavailable')return t('Google Drive storage is temporarily unavailable. Check connection and retry.','Google Drive သိုလှောင်မှု ခေတ္တမရရှိနိုင်ပါ။ ချိတ်ဆက်မှုစစ်ပြီး ပြန်ကြိုးစားပါ။')+suffix;
   if(code==='drive-routing-changed'||code==='save-album-unavailable')return t('Album or Google Drive folder changed. Reload and retry.','အယ်လ်ဘမ် သို့မဟုတ် Google Drive folder ပြောင်းနေပါသည်။ ပြန်ဖွင့်ပြီး စမ်းပါ။')+suffix;
   if(code==='duplicate-archive-in-batch')return t('The same photo appears more than once in this selection. Remove duplicates and retry.','ရွေးထားသော ပုံများထဲတွင် တူညီသောပုံ နှစ်ခါပါနေပါသည်။ ဖယ်ပြီး ပြန်တင်ပါ။');
   if(code==='private-supplement-unverified'||code==='private-supplement-size-mismatch'||code==='source-trailing-review-required')return prefix+t('Original photo metadata could not be verified safely. Remove this photo or try another copy.','ပုံ၏ မူရင်း metadata ကို စစ်ဆေး၍မရပါ။ ဤပုံကို ဖယ်ပြီး အခြားပုံဖြင့် စမ်းပါ။')+suffix;
   if(['decoded-dimensions-mismatch','decode-orientation-or-size-unverified','render-color-opacity-or-size-unverified','non-srgb-canvas','native-image-decoder-unavailable','display-encode-failed','jpeg-encode-failed','transparency-policy-required','archive-required','local-processing-failed'].includes(code))return prefix+t('This browser could not process or encode the photo safely. Try uploading fewer photos or removing this photo.','ဤဘရောက်ဇာတွင် ပုံကို ပြင်ဆင်၍ မရပါ။ ပုံအရေအတွက် လျှော့၍ သို့မဟုတ် ဤပုံကို ဖယ်၍ စမ်းပါ။')+suffix;
   if(httpStatus===401)return t('Your session expired. Please sign in again.','လော့ဂ်အင် သက်တမ်းကုန်သွားပါသည်။ ပြန်ဝင်ပြီး တင်ပါ။')+suffix;
   if(httpStatus===403)return t('You do not have permission to upload to this album.','ဤအယ်လ်ဘမ်သို့ ပုံတင်ခွင့် မရှိပါ။')+suffix;
   if(httpStatus===409)return t('Upload conflict on the server. Tap again to retry safely.','ဆာဗာတွင် တင်မှု conflict ဖြစ်နေပါသည်။ မူကြမ်းမပျက်ပါ — ပြန်နှိပ်၍ စမ်းပါ။')+suffix;
   if(httpStatus>=500)return t('Server or Google Drive was temporarily busy. Your draft is kept — tap again to retry.','ဆာဗာ သို့မဟုတ် Google Drive ခေတ္တအလုပ်များနေပါသည်။ မူကြမ်းကို ထိန်းထားပါသည် — ပြန်နှိပ်၍ ကြိုးစားပါ။')+suffix;
   if(code==='photo-v2-request-failed')return t('Upload request failed. Your draft is kept — tap again to retry.','ပုံတင်သည့် request မအောင်မြင်ပါ။ မူကြမ်းကို ထိန်းထားပါသည် — ပြန်နှိပ်၍ ကြိုးစားပါ။')+suffix;
   const baseMsg=photoV2Error(code,t);
   return prefix+baseMsg+(baseMsg===photoV2Error('__unknown__',t)?suffix:'');
  }};
 runtime.memory=createV2MemoryUpload({clientFactory:()=>runtime.client(),allowMetadataReview:true});
 let who=photoV2Identity();
 for(const event of ['jn-session-change','jn-session-expired','pagehide'])window.addEventListener(event,()=>{
  const next=photoV2Identity();if(event!=='jn-session-change'||who!==next){runtime.memory.reset();gate.invalidate();}who=next;
 });
 return Object.freeze(runtime);
}
