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
  error:(code,t=(en,my)=>en)=>code==='photo-owner-review-pending'?t(
   'This photo is awaiting Owner Review. Keep your draft and retry after approval.',
   'ဤဓာတ်ပုံသည် မိသားစုပိုင်ရှင်၏ စစ်ဆေးမှုကို စောင့်ဆိုင်းနေပါသည်။ မူကြမ်းကို မဖျက်ဘဲ ခွင့်ပြုချက်ရရှိပါက ပြန်လည်တင်ပါ။'
  ):
  code==='photo-moderation-rejected'?moderationWarningText('uncertain-content',t):
   code==='photo-owner-review-unavailable'?t('Owner Review is currently unavailable. This photo was not posted.','မိသားစုပိုင်ရှင်၏ စစ်ဆေးမှုကို လောလောဆယ် မရရှိနိုင်ပါ။ ဤဓာတ်ပုံကို မတင်ထားပါ။'):
   code==='photo-moderation-unavailable'?moderationWarningText('moderation-unavailable',t):
   code==='photo-v2-jpeg-only'?t('Choose JPEG photos for this uploader.','ဤနေရာတွင် JPEG ပုံများသာ ရွေးပါ။'):
   code==='photo-v2-primary-only'?t('Choose Family only for these photos.','ဤပုံများအတွက် မိသားစုဝင်များသာ ရွေးပါ။'):
   code==='photo-v2-not-ready'?t('Photo uploads are paused. Your draft is kept.','ဓာတ်ပုံတင်ခြင်း ခေတ္တပိတ်ထားပါသည်။ မူကြမ်းကို ထိန်းထားပါသည်။'):
   code==='photo-v2-batch-limit'?t('Selected photos exceed the 32 MB upload batch limit. Upload fewer photos at once.','ရွေးထားသော ပုံများသည် တစ်ကြိမ်တင်နိုင်သည့် 32 MB ကန့်သတ်ချက် ကျော်နေပါသည်။ ပုံအရေအတွက် လျှော့၍ တင်ပါ။'):
   code==='source-size'?t('This photo exceeds the 25 MB file size limit.','ဤဓာတ်ပုံသည် 25 MB ဖိုင်အရွယ်အစား ကန့်သတ်ချက် ကျော်နေပါသည်။'):
   code==='pixel-limit'?t('This photo resolution is larger than supported.','ဤဓာတ်ပုံ၏ Resolution သည် ခွင့်ပြုထားသည်ထက် ကြီးနေပါသည်။'):
   code==='archive-size-review-required'?t('This photo could not be compressed under the 2 MB archive limit.','ဤဓာတ်ပုံကို 2 MB အောက် ချုံ့၍ မရနိုင်ပါ။'):
   code==='local-jpeg-only'?t('This file is not a valid JPEG photo.','ဤဖိုင်သည် မှန်ကန်သော JPEG ဓာတ်ပုံ မဟုတ်ပါ။'):
 photoV2Error(code,t)};
 runtime.memory=createV2MemoryUpload({clientFactory:()=>runtime.client(),allowMetadataReview:true});
 let who=photoV2Identity();
 for(const event of ['jn-session-change','jn-session-expired','pagehide'])window.addEventListener(event,()=>{
  const next=photoV2Identity();if(event!=='jn-session-change'||who!==next){runtime.memory.reset();gate.invalidate();}who=next;
 });
 return Object.freeze(runtime);
}
