// 08D local-only UI orchestration; exact reserved fixture origin + explicit opt-in.
// Production and legacy media paths never instantiate this runtime.
import {prepareLocalPhoto} from './photo-local-pipeline.mjs';
import {buildPhotoTransportV2} from './photo-transport-v2.mjs';
import {createLocalPhotoGalleryClient} from './photo-gallery-v2-client.local.mjs';
const ORIGIN='https://photo-v2.fixture.test',MAX=32*1024*1024,COUNT=9;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const validFile=f=>f instanceof Blob&&f.size>0&&f.size<=25*1024*1024&&(f.type==='image/jpeg'||!f.type&&/\.jpe?g$/i.test(f.name||''));
const bytesOf=r=>r.privateAssets.archive.size+(r.privateAssets.supplement?.size||0)+r.cacheCandidates.viewer.size+r.cacheCandidates.thumbnail.size;
export const photoV2UiEnabled=({origin=globalThis.location?.origin,enabled=globalThis.window?.JN_PHOTO_V2_UI_FIXTURE}={})=>origin===ORIGIN&&enabled===true;
export const photoV2Identity=()=>{const u=globalThis.window?.currentJoyfulnestUser;return u?.id&&(u.familyId||u.family_id)?JSON.stringify([u.id,u.familyId||u.family_id,u.role]):null;};
export const primaryRole=r=>['owner','family_admin','parent','child'].includes(r);
export const photoV2Error=(code,t=(en,my)=>en)=>({
 'photo-v2-jpeg-only':t('Choose JPEG photos for this local test. HEIC and video are not enabled here.','ဤအစမ်းအတွက် JPEG ပုံများသာ ရွေးပါ။ HEIC နှင့် ဗီဒီယို မဖွင့်ရသေးပါ။'),
 'photo-v2-memory-limit':t('Choose up to nine JPEG photos in one upload.','တစ်ကြိမ်တွင် JPEG ပုံ ကိုးပုံအထိ ရွေးပါ။'),
 'photo-v2-unsupported-metadata':t('Stories and captions over 300 characters are not supported by this test. Your draft is kept.','ဤအစမ်းတွင် အမှတ်တရစာနှင့် စာလုံး ၃၀၀ ကျော် ပုံစာများ မရသေးပါ။ မူကြမ်းကို ထိန်းထားပါသည်။'),
 'photo-v2-existing-album':t('Select an existing album.','ရှိပြီးသား အယ်လ်ဘမ်ကို ရွေးပါ။'),
 'duplicate-local':t('Duplicate photo. Remove it before publishing.','ပုံတူဖြစ်နေပါသည်။ မတင်မီ ဖယ်ရှားပါ။'),
 'photo-v2-body-changed':t('Retry with the original caption, audience and post text.','မူလပုံစာ၊ မြင်နိုင်သူနှင့် ပို့စ်စာသားအတိုင်း ပြန်ကြိုးစားပါ။'),
 'photo-v2-draft-changed':t('A previous upload may have been saved. Restore the original draft to retry safely.','ယခင်တင်ထားမှု သိမ်းပြီးဖြစ်နိုင်ပါသည်။ မူလမူကြမ်းအတိုင်း ပြန်ကြိုးစားပါ။'),
 'photo-v2-cancelled':t('Preparation cancelled. Draft kept.','ပြင်ဆင်မှု ပယ်ဖျက်ပြီးပါပြီ။ မူကြမ်းကို ထိန်းထားပါသည်။'),
 'photo-v2-session-changed':t('Family or session changed.','မိသားစု သို့မဟုတ် အကောင့် ပြောင်းသွားပါသည်။')
}[code]||t('Photo operation failed. Check your draft and retry.','ဓာတ်ပုံလုပ်ဆောင်မှု မအောင်မြင်ပါ။ မူကြမ်းကို စစ်ပြီး ပြန်ကြိုးစားပါ။'));

export function createV2DraftQueue({prepare=prepareLocalPhoto,identity=photoV2Identity,onChange=()=>{},createURL=b=>URL.createObjectURL(b),revokeURL=u=>URL.revokeObjectURL(u),newId=()=>crypto.randomUUID(),allowMetadataReview=false,allowJpegFallback=true}={}){
 const who=identity();check(who,'photo-v2-session-changed');
 let entries=[],running=false,closed=false;const waiters=new Set();
 const snapshot=()=>entries.map(e=>({id:e.id,state:e.state,caption:e.caption,url:e.url,bytes:e.result?bytesOf(e.result):0,error:e.error,stage:e.stage}));
 const active=()=>!closed&&who===identity();
 function notify(){try{onChange(snapshot());}catch{}}
 function clearEntry(e){e.controller?.abort();if(e.url)revokeURL(e.url);e.url=null;e.file=null;e.result=null;}
 function settle(){if(!running&&!entries.some(e=>e.state==='queued')){for(const w of waiters)w(snapshot());waiters.clear();}}
 async function pump(){
  if(running||!active()){settle();return;}
  const e=entries.find(x=>x.state==='queued');if(!e){settle();return;}
  running=true;e.state='working';e.controller=new AbortController();notify();
  const alive=()=>active()&&entries.includes(e)&&!e.controller.signal.aborted;
  try{
   const result=await prepare(e.file,{signal:e.controller.signal,allowMetadataReview,allowJpegFallback,onProgress:v=>{if(alive()){e.stage=v.stage;notify();}}});
   if(!alive())return;
   const src=result?.privateAssets?.sourceHash;
   check(typeof src==='string'&&src.length===64,'photo-v2-invalid-source');
   check(!entries.some(x=>x!==e&&x.result?.privateAssets?.sourceHash===src),'duplicate-local');
   const n=bytesOf(result);check(n>0&&entries.reduce((sum,x)=>sum+(x.result?bytesOf(x.result):0),0)+n<=MAX,'photo-v2-batch-limit');
   // Only display derivatives enter the preview URL; archive/supplement never do.
   e.url=createURL(result.cacheCandidates.viewer);e.result=result;e.file=null;e.state='ready';e.error=null;e.stage='ready';
  }catch(err){if(alive()){e.state='failed';e.error=err?.code||'photo-v2-prepare-failed';}}
  finally{running=false;notify();void pump();settle();}
 }
 return {
  add(files){check(active(),'photo-v2-session-changed');let accepted=0,rejected=0;for(const file of files){if(entries.length>=COUNT||!validFile(file)){rejected++;continue;}entries.push({id:newId(),file,caption:'',state:'queued',url:null,result:null,error:null});accepted++;}notify();void pump();return {accepted,rejected};},
  snapshot,
  caption(k,value){const e=entries.find(x=>x.id===k);if(!active()||!e||typeof value!=='string'||value.length>300)return false;e.caption=value;notify();return true;},
  move(k,to){const from=entries.findIndex(e=>e.id===k);if(!active()||from<0||!Number.isInteger(to)||to<0||to>=entries.length)return false;const [e]=entries.splice(from,1);entries.splice(to,0,e);notify();return true;},
  remove(k){const e=entries.find(x=>x.id===k);if(!e||!active())return false;entries=entries.filter(x=>x!==e);clearEntry(e);notify();void pump();return true;},
  retry(k){const e=entries.find(x=>x.id===k);if(!e||e.state!=='failed'||!e.file||!active())return false;e.state='queued';e.error=null;notify();void pump();return true;},
  ready(){check(active()&&!running&&entries.length>0&&entries.every(e=>e.state==='ready'),'photo-v2-prepare-failed');return entries.map(({id,caption,result})=>({id,caption,result}));},
  whenIdle(){return !running&&!entries.some(e=>e.state==='queued')?Promise.resolve(snapshot()):new Promise(r=>waiters.add(r));},
  clear(){for(const e of entries)clearEntry(e);entries=[];notify();settle();},
  dispose(){closed=true;for(const e of entries)clearEntry(e);entries=[];notify();settle();}
 };
}

// One exact request ID, immutable payload after the first publication attempt.
// Retry ambiguity never produces a second ID or falls back to the legacy route.
export function createV2Publication({client,identity=photoV2Identity,newId=()=>crypto.randomUUID()}={}){
 const who=identity();check(who&&client,'photo-v2-session-changed');let pinned=null,busy=false,disposed=false;
 return {
  get locked(){return !!pinned;},
  async publish({destination,albumId=null,audience='family',items,body=''}){
   check(!disposed&&who===identity()&&!busy,'photo-v2-session-changed');
   const fingerprint=JSON.stringify([destination,albumId,audience,body,items.map(p=>[p.id,p.caption,p.result.privateAssets.sourceHash])]);
   if(pinned)check(pinned.fingerprint===fingerprint,'photo-v2-body-changed');
   else pinned={fingerprint,body,input:buildPhotoTransportV2({destination,albumId,audience,requestId:newId(),items})};
   busy=true;
   try{const out=await client.publish(pinned.input,pinned.body);check(!disposed&&who===identity(),'photo-v2-session-changed');return out;}
   catch(error){
    // 7M.67D: only a confirmed retired request may be unpinned.
    if(!disposed&&who===identity()&&
       error?.draftUnlockAllowed===true&&
       !error.ownerReviewRequestId&&
       (
        (['photo-moderation-rejected','photo-owner-review-unavailable','photo-moderation-unavailable'].includes(error.code)&&
         Number.isInteger(error.photoIndex)&&
         error.photoIndex>=0&&
         error.photoIndex<pinned.input.photos.length)
        ||
        (error.code==='duplicate-publication-archive'&&
         Array.isArray(error.duplicateIndices)&&
         error.duplicateIndices.length>0&&
         error.duplicateIndices.every(i=>
          Number.isInteger(i)&&i>=0&&
          i<pinned.input.photos.length))
       )){
     pinned=null;
    }
    throw error;
   }

   finally{busy=false;}
  },
  dispose(){disposed=true;client.dispose();pinned=null;}
 };
}
export function createV2MemoryUpload({identity=photoV2Identity,prepare=prepareLocalPhoto,clientFactory=()=>createLocalPhotoGalleryClient({enabled:true,identity}),newId=()=>crypto.randomUUID(),allowMetadataReview=false,allowJpegFallback=true}={}){
 let pending=null,controller=null,busy=false,epoch=0;
 return {
  get locked(){return !!pending;},get busy(){return busy;},
  cancel(){if(controller&&!pending)controller.abort();},
  reset(){++epoch;controller?.abort();pending?.publication.dispose();pending=null;},
  async upload({albumId,drafts,onProgress=()=>{}}){
   check(!busy,'photo-v2-busy');
   const who=identity(),current=epoch;check(who&&id(albumId),'photo-v2-existing-album');
   check(Array.isArray(drafts)&&drafts.length>=1&&drafts.length<=COUNT,'photo-v2-memory-limit');
   check(drafts.every(d=>validFile(d.file)),'photo-v2-jpeg-only');
   check(drafts.every(d=>typeof d.caption==='string'&&d.caption.length<=300&&typeof d.story==='string'&&!d.story.trim()),'photo-v2-unsupported-metadata');
   const snapshot=drafts.map(d=>({file:d.file,caption:d.caption.trim(),story:d.story}));
   const same=()=>pending&&pending.who===who&&pending.albumId===albumId&&pending.snapshot.length===snapshot.length&&pending.snapshot.every((d,i)=>d.file===snapshot[i].file&&d.caption===snapshot[i].caption&&d.story===snapshot[i].story);
   if(pending)check(same(),'photo-v2-draft-changed');
   busy=true;controller=new AbortController();
   const guard=()=>check(who===identity()&&current===epoch&&!controller.signal.aborted,'photo-v2-session-changed');
   const report=p=>{try{onProgress(p);}catch{}};
   try{
    if(!pending){
     const items=[],seen=new Set();let size=0;
     for(let i=0;i<snapshot.length;i++){
      guard();const d=snapshot[i];report({phase:'preparing',completed:i,total:snapshot.length});
      let result;
      try{
       result=await prepare(d.file,{signal:controller.signal,allowMetadataReview,allowJpegFallback,onProgress:e=>report({phase:'preparing',completed:i,total:snapshot.length,stage:e.stage})});
       guard();const hash=result.privateAssets.sourceHash;check(!seen.has(hash),'duplicate-local');seen.add(hash);size+=bytesOf(result);check(size<=MAX,'photo-v2-batch-limit');
      }catch(prepErr){
       if(prepErr&&typeof prepErr==='object'&&!Number.isInteger(prepErr.photoIndex))try{prepErr.photoIndex=i;}catch{}
       throw prepErr;
      }
      items.push({id:newId(),caption:d.caption,result});
     }
     guard();pending={who,albumId,snapshot,items,publication:createV2Publication({client:clientFactory(),identity,newId})};
    }
    report({phase:'publishing',completed:snapshot.length,total:snapshot.length});
    const out=await pending.publication.publish({destination:'memory',albumId,items:pending.items});
    guard();check(out.postId===null&&out.photoIds.length===snapshot.length&&new Set(out.photoIds).size===snapshot.length,'photo-v2-invalid-publication');pending.publication.dispose();pending=null;report({phase:'complete',completed:snapshot.length,total:snapshot.length});return out;
   }catch(e){
    if(current===epoch&&who===identity()&&pending&&['photo-moderation-rejected','photo-owner-review-unavailable','photo-moderation-unavailable','duplicate-publication-archive'].includes(e?.code)&&e?.draftUnlockAllowed===true&&!e.ownerReviewRequestId&&!pending.publication.locked){pending.publication.dispose();pending=null;}
    if(controller.signal.aborted&&current===epoch)throw Object.assign(Error('photo-v2-cancelled'),{code:'photo-v2-cancelled'});throw e;
   }
   finally{busy=false;controller=null;}
  }
 };
}

// One runtime per page/identity; no credentials held; only the exact UI
// fixture origin can install. Production remains on the existing controller.
export function installLocalPhotoV2UI(){
 if(!photoV2UiEnabled())return null;
 const memory=createV2MemoryUpload({allowMetadataReview:window.JN_PHOTO_V2_METADATA_REVIEW===true});
 const runtime={enabled:true,memory,identity:photoV2Identity,client:()=>createLocalPhotoGalleryClient({enabled:true,identity:photoV2Identity}),createQueue:options=>createV2DraftQueue({...options,allowMetadataReview:window.JN_PHOTO_V2_METADATA_REVIEW===true}),createPublication:()=>createV2Publication({client:runtime.client()}),error:photoV2Error};
 let who=photoV2Identity();
 for(const event of ['jn-session-change','jn-session-expired','pagehide'])window.addEventListener(event,()=>{const next=photoV2Identity();if(event!=='jn-session-change'||who!==next)memory.reset();who=next;});
 return Object.freeze(runtime);
}
