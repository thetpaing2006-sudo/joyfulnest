import {cropPosition,faceUnion} from './hub-framing.mjs';
import {createHubPhotoQueue} from './hub-photo-queue.mjs';
import {installLocalPhotoV2UI,photoV2UiEnabled,primaryRole,photoV2Error,createV2DraftQueue} from './photo-ui-v2.local.mjs';
import {installProductionPhotoV2UI} from './photo-ui-v2.production.mjs?v=jn-upload-err-20261226';
if(!window.JNHubPhotos){
const fixtureV2=installLocalPhotoV2UI(),productionV2=installProductionPhotoV2UI(),galleryRuntime=fixtureV2||productionV2;
let v2=fixtureV2,refreshSequence=0;
if(galleryRuntime)window.JNPhotoV2UI=galleryRuntime;
const base='/api/family/hub/device';
const E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const T=(en,my)=>document.documentElement.lang==='my'||document.documentElement.lang==='mm'?my:en;
// Update existing UI nodes in place: never recreate drafts or dialogs on language change.
const pairs=new Map();
function localized(en,my){const value=T(en,my);pairs.set(en,[en,my]);pairs.set(my,[en,my]);return value;}
function syncPhotoLanguage(){
 for(const root of document.querySelectorAll('.jn8-photo-composer,.jn8-story-detail,.jn8-photo-gallery,.jn8-photo-mosaic')){
  for(const el of root.querySelectorAll('button,span,small,h3,textarea,p,select')){
   for(const attr of ['aria-label','title','placeholder']){const v=el.getAttribute(attr);if(!v)continue;const m=v.match(/^(.*?)( \d+)?$/),pair=pairs.get(m[1]);if(pair)el.setAttribute(attr,T(...pair)+(m[2]||''));}
   if(el.matches('.jn8-photo-view-caption,.jn8-photo-view-text,textarea'))continue;
   for(const n of el.childNodes){if(n.nodeType!==3)continue;const m=n.nodeValue.match(/^(.*?)( · \d+ \/ \d+)?$/),pair=pairs.get(m[1]);if(pair)n.nodeValue=T(...pair)+(m[2]||'');}
  }
 }
}
new MutationObserver(syncPhotoLanguage).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
const identity=()=>{const u=window.currentJoyfulnestUser;return u&&JSON.stringify([u.id,u.familyId||u.family_id,u.role]);};
const fetchJson=async(url,options={})=>{const response=await fetch(url,{credentials:'same-origin',...options});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||localized('Request failed. Please retry.','လုပ်ဆောင်၍မရပါ။ ပြန်ကြိုးစားပါ။'));return data;};
function icon(path){const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('fill','none');n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.7');n.setAttribute('stroke-linecap','round');n.setAttribute('stroke-linejoin','round');n.setAttribute('aria-hidden','true');const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',path);n.append(p);return n;}
function action(label,path,fn){const b=E('button','jn8-photo-icon');b.type='button';b.setAttribute('aria-label',label);b.title=label;b.append(icon(path));b.addEventListener('click',fn);return b;}
const glyph={prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18',retry:'M20 10a8 8 0 1 0-2 8M20 4v6h-6',photo:'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M15 9h.01'};
let detail=null,dragId=null,dragPreview=null;
const framing=new Map();
let detector;
function applyFrame(im,p){const f=framing.get(p.id),r=im.getBoundingClientRect();const pos=f?.manual||cropPosition(im.naturalWidth,im.naturalHeight,r.width,r.height,f?.box);im.style.setProperty('object-fit',pos?'cover':'contain','important');im.style.setProperty('object-position',pos?pos.map(n=>n+'%').join(' '):'center','important');}
async function detectFrame(im,p){if(framing.has(p.id)){applyFrame(im,p);return;}const who=owner;const f={};framing.set(p.id,f);try{if(typeof window.FaceDetector==='function'){detector||=new window.FaceDetector({fastMode:true,maxDetectedFaces:20});const faces=await detector.detect(im);if(who!==owner||framing.get(p.id)!==f)return;f.box=faceUnion(faces);}}catch{}if(im.isConnected)applyFrame(im,p);}

function clearDrag(){dragId=null;dragPreview?.remove();dragPreview=null;list?.querySelectorAll('.jn8-drag-source,.jn8-drop-target').forEach(n=>n.classList.remove('jn8-drag-source','jn8-drop-target'));}
function startDrag(e,card,p){clearDrag();if(!p.url||!e.dataTransfer){e.preventDefault();return;}dragId=p.id;const ghost=E('div','jn8-drag-preview'),im=E('img');im.src=p.url;im.alt='';ghost.append(im);document.body.append(ghost);dragPreview=ghost;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',p.id);e.dataTransfer.setDragImage(ghost,48,48);card.classList.add('jn8-drag-source');}

let queue=null,host=null,pick=null,list=null,notice=null,owner=null,busy=false,converting=false,requestId=null,locked=false,enabled=false,signature='',publication=null,epoch=0;
const MULTI_ACCEPT='image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif';
const moderationWarnings=new Map();
const update=()=>window.updateHubPostButton?.();
function ensure(){if(host)return true;const editor=document.querySelector('#hubComposeEditor');if(!editor||!v2&&!productionV2&&typeof window.JN726Compress!=='function')return false;
 host=E('section','jn8-photo-composer');host.hidden=true;const top=E('div','jn8-photo-top'),add=action(localized('Add photos','ပုံထည့်ရန်'),glyph.photo,()=>pick.click()),label=E('span','',localized('Add photos','ပုံထည့်ရန်'));
 pick=E('input');pick.type='file';pick.multiple=true;pick.accept=fixtureV2?'image/jpeg,.jpg,.jpeg':MULTI_ACCEPT;pick.hidden=true;
 notice=E('small','jn8-photo-notice');notice.setAttribute('role','status');list=E('div','jn8-photo-list');add.classList.add('jn8-add-photos');add.append(label);top.append(add,notice);host.append(top,pick,list);
 editor.querySelector('#hubPostDraft')?.after(host);
 if(!v2&&typeof window.JN726Compress==='function')queue=createHubPhotoQueue({compress:f=>window.JN726Compress(f,'living'),onChange:draw});
 pick.addEventListener('change',async()=>{
  const raw=[...(pick.files||[])];pick.value='';
  if(!raw.length||!queue||busy||locked||converting||identity()!==owner)return;
  if(v2===productionV2&&typeof window.JN726ToJpeg==='function'){
   const who=owner,op=epoch,room=Math.max(0,9-queue.snapshot().length);
   if(!room){notice.textContent=localized('Maximum nine photos per post.','တစ်ပို့စ်လျှင် ပုံ ၉ ပုံအထိသာ ထည့်နိုင်ပါသည်။');return;}
   const slice=raw.slice(0,room),overflow=raw.length>room;
   const converted=[];let failed=0;
   converting=true;notice.textContent=localized('Preparing selected photos…','ရွေးထားသောပုံများ ပြင်ဆင်နေသည်…');draw();
   try{
    for(const f of slice){
     if(who!==identity()||op!==epoch||busy||locked)return;
     try{
      if(!f||!f.size||f.size>40*1024*1024)throw Error('size');
      converted.push(await window.JN726ToJpeg(f));
     }catch{failed++;}
    }
   }finally{converting=false;}
   if(who!==identity()||op!==epoch||busy||locked)return;
   const r=converted.length?queue.add(converted):{accepted:0,rejected:0};
   draw();
   if(failed||r.rejected||overflow){
    notice.textContent=failed
     ?localized('Some selected photos could not be opened. Supported: JPG, PNG, WebP, HEIC.','ရွေးထားသော အချို့ပုံများ ဖွင့်၍မရပါ။ JPG, PNG, WebP, HEIC ပုံများ ထည့်နိုင်ပါသည်။')
     :localized('Some files were not accepted. Maximum nine supported photos.','ပုံ ၉ ပုံအထိသာ ထည့်နိုင်ပါသည်။');
   }
   return;
  }
  const r=queue.add(raw);
  if(r.rejected)notice.textContent=v2?v2.error('photo-v2-jpeg-only',localized):localized('Some files were not accepted. Maximum nine supported photos.','ပုံ ၉ ပုံအထိသာ ထည့်နိုင်ပါသည်။');
 });
 return true;}
let pendingReviewLink=null;
function syncPendingReviewLink(show){
 pendingReviewLink?.remove();pendingReviewLink=null;
 if(!show||window.currentJoyfulnestUser?.role!=='owner'||typeof window.openFamilySettings!=='function')return;
 const b=E('button','jn8-owner-review-jump',localized('Open Owner Review','ပိုင်ရှင် စစ်ဆေးရန် ဖွင့်မည်'));
 b.type='button';
 b.onclick=()=>{if(typeof window.JoyfulnestPauseUploadForOwnerReview==='function')window.JoyfulnestPauseUploadForOwnerReview('living');else window.openFamilySettings('owner-review');};
 notice?.after(b);pendingReviewLink=b;
}
function notifyReviewComplete(){
 syncPendingReviewLink(false);
 if(notice)notice.textContent=localized('Owner Review complete. Tap Post to publish your approved photos.','ပိုင်ရှင် စစ်ဆေးမှု ပြီးပါပြီ။ ခွင့်ပြုပြီးသော ဓာတ်ပုံများကို တင်ရန် Post ကို နှိပ်ပါ။');
}
function draw(items=queue?.snapshot()||[]){if(!host)return;
 const activeIds=new Set(items.map(p=>p.id));
 for(const id of moderationWarnings.keys()){
  if(!activeIds.has(id))moderationWarnings.delete(id);
 }const key=JSON.stringify(items.map(({id,state,url})=>[id,state,url]))+String(busy)+String(locked)+
 JSON.stringify([...moderationWarnings])+
 document.documentElement.lang;
 notice.textContent=converting?localized('Preparing selected photos…','ရွေးထားသောပုံများ ပြင်ဆင်နေသည်…'):(items.length?items.length+' / 9 · '+Math.round(items.reduce((n,p)=>n+p.bytes,0)/1000)+' KB':'');
 if(v2&&!converting){const failure=items.find(p=>p.error);if(failure)notice.textContent=v2.error(failure.error,localized);}
 host.querySelector('button').disabled=busy||locked||converting||items.length>=9;
 if(key!==signature){clearDrag();signature=key;list.dataset.count=String(items.length);list.replaceChildren();items.forEach((p,i)=>{
  const card=E('div','jn8-photo-draft'),thumb=E('button','jn8-photo-thumb');thumb.type='button';thumb.setAttribute('aria-label',localized('Edit photo','ပုံပြင်ရန်')+' '+(i+1));thumb.disabled=busy||locked||!p.url;
  if(p.url){const im=E('img');im.src=p.url;im.alt='';im.draggable=false;const orient=()=>{if(im.naturalWidth&&im.naturalHeight){const ratio=im.naturalWidth/im.naturalHeight;card.dataset.orientation=ratio<.85?'portrait':ratio>1.25?'landscape':'square';card.style.setProperty('--photo-ratio',String(Math.min(2.4,Math.max(.42,ratio))));}};const loaded=()=>{orient();detectFrame(im,p);};im.addEventListener('load',loaded,{once:true});thumb.append(im);if(im.complete&&im.naturalWidth)loaded();thumb.onclick=()=>openDetail(p.id);}else thumb.append(E('small','',p.state==='failed'?localized('Retry','ပြန်ကြိုးစားပါ'):localized('Preparing…','ပြင်ဆင်နေသည်…')));
  const badge=E('span','jn8-story-caption-mark','✎');badge.hidden=!p.caption;thumb.append(badge);
  const remove=action(localized('Remove photo','ပုံဖယ်ရန်'),glyph.close,()=>{framing.delete(p.id);queue.remove(p.id);});remove.classList.add('jn8-story-remove');remove.disabled=busy||locked;card.append(thumb,remove);
  if(p.state==='failed'){const retry=action(localized('Retry photo','ပြန်ကြိုးစားရန်'),glyph.retry,()=>queue.retry(p.id));retry.disabled=busy||locked;card.append(retry);}
  card.draggable=!busy&&!locked&&!!p.url;card.ondragstart=e=>startDrag(e,card,p);card.ondragend=clearDrag;card.ondragover=e=>{if(dragId&&!busy&&!locked&&owner===identity()){e.preventDefault();e.dataTransfer.dropEffect='move';list.querySelectorAll('.jn8-drop-target').forEach(n=>n.classList.remove('jn8-drop-target'));if(dragId!==p.id)card.classList.add('jn8-drop-target');}};card.ondragleave=e=>{if(!card.contains(e.relatedTarget))card.classList.remove('jn8-drop-target');};card.ondrop=e=>{e.preventDefault();const id=dragId;clearDrag();if(id&&id!==p.id&&!busy&&!locked&&owner===identity())queue.move(id,i);};
  const warningReason=moderationWarnings.get(p.id);
 if(warningReason&&typeof v2?.moderationWarning==='function'){
  const message=warningReason==='duplicate-publication-archive'
   ?localized('Already saved in your family','မိသားစုထဲတွင် သိမ်းထားပြီးသား')
   :v2.moderationWarning(warningReason,localized);
  const warning=E('small','jn8-photo-moderation-warning',message);
  warning.setAttribute('role','status');
  warning.style.cssText='display:block;color:#b45309;font-size:11px;line-height:1.45;overflow-wrap:anywhere;padding:6px 2px;';
  card.dataset.moderationWarning='true';
  card.append(warning);
 }
 list.append(card);
 });if(items.length&&items.length<9){const add=E('button','jn8-story-add','+');add.type='button';add.setAttribute('aria-label',localized('Add more photos','ပုံထပ်ထည့်ရန်'));add.disabled=busy||locked;add.onclick=()=>pick.click();list.append(add);}}update();}
function openDetail(id){
 if(detail?.open||busy||locked||owner!==identity())return;
 const who=owner,d=E('dialog','jn8-story-detail'),im=E('img'),caption=E('textarea'),title=E('h3'),tools=E('div','jn8-story-tools');detail=d;caption.maxLength=300;caption.placeholder=localized('Optional caption','ပုံစာ (မရေးလည်းရသည်)');caption.setAttribute('aria-label',caption.placeholder);
 let selected=id;
 const current=()=>queue.snapshot().find(p=>p.id===selected);
 const show=()=>{const items=queue.snapshot(),i=items.findIndex(p=>p.id===selected),p=items[i];if(!p||!p.url||who!==identity()){d.close();return;}im.src=p.url;im.alt='';caption.value=p.caption;title.textContent=localized('Photo details','ပုံအသေးစိတ်')+' · '+(i+1)+' / '+items.length;prev.disabled=i===0;next.disabled=i===items.length-1;earlier.disabled=i===0;later.disabled=i===items.length-1;};
 const valid=()=>who===identity()&&!busy&&!locked&&!!current();
 const step=n=>{if(!valid())return;const items=queue.snapshot(),i=items.findIndex(p=>p.id===selected);if(items[i+n]?.url){selected=items[i+n].id;show();}};
 const move=n=>{if(!valid())return;const i=queue.snapshot().findIndex(p=>p.id===selected);queue.move(selected,i+n);show();};
 const prev=action(localized('Previous photo','ယခင်ပုံ'),glyph.prev,()=>step(-1)),next=action(localized('Next photo','နောက်ပုံ'),glyph.next,()=>step(1));
 const earlier=E('button','',localized('Move earlier','ရှေ့ရွှေ့')),later=E('button','',localized('Move later','နောက်ရွှေ့')),done=E('button','jn8-story-done',localized('Done','ပြီးပါပြီ'));for(const b of [earlier,later,done])b.type='button';earlier.onclick=()=>move(-1);later.onclick=()=>move(1);done.onclick=()=>d.close();
 caption.oninput=()=>{if(valid()){queue.caption(selected,caption.value);const i=queue.snapshot().findIndex(p=>p.id===selected);const mark=list.children[i]?.querySelector('.jn8-story-caption-mark');if(mark)mark.hidden=!caption.value;}};
 const focus=E('button','',localized('Set focus','အဓိကနေရာရွေးရန်')),fit=E('button','',localized('Fit photo','ပုံအပြည့်')),auto=E('button','',localized('Auto frame','အလိုအလျောက်'));let choosing=false;
 const redraw=()=>{const i=queue.snapshot().findIndex(p=>p.id===selected),thumb=list.children[i]?.querySelector('img');if(thumb)applyFrame(thumb,current());};
 focus.onclick=()=>{choosing=true;im.style.cursor='crosshair';};fit.onclick=()=>{if(!valid())return;framing.set(selected,{});redraw();};auto.onclick=()=>{if(!valid())return;framing.delete(selected);const i=queue.snapshot().findIndex(p=>p.id===selected),thumb=list.children[i]?.querySelector('img');if(thumb)detectFrame(thumb,current());};
 im.onclick=e=>{if(!choosing||!valid())return;const r=im.getBoundingClientRect(),scale=Math.min(r.width/im.naturalWidth,r.height/im.naturalHeight),w=im.naturalWidth*scale,h=im.naturalHeight*scale;const x=(e.clientX-r.left-(r.width-w)/2)/w,y=(e.clientY-r.top-(r.height-h)/2)/h;if(x<0||x>1||y<0||y>1)return;framing.set(selected,{manual:[x*100,y*100]});choosing=false;im.style.cursor='';redraw();};
 tools.append(prev,next,earlier,later,focus,fit,auto,done);d.append(title,im,caption,tools);document.body.append(d);d.addEventListener('close',()=>{d.remove();if(detail===d)detail=null;},{once:true});d.showModal();show();
}
function reset(force=false){if(v2&&locked&&!force){notice.textContent=localized('Publication may have succeeded. Retry the unchanged draft before closing.','ပို့စ်တင်ပြီး ဖြစ်နိုင်ပါသည်။ မူလမူကြမ်းအတိုင်း ပြန်ကြိုးစားပါ။');return false;}
 ++epoch;moderationWarnings.clear();framing.clear();syncPendingReviewLink(false);if(detail?.open)detail.close();clearDrag();busy=false;locked=false;requestId=null;publication?.dispose();publication=null;queue?.clear();signature='';draw();return true;}
async function refresh(){
 if(!ensure())return;
 const who=identity(),seq=++refreshSequence;
 if(owner!==who){reset(true);queue?.dispose();queue=null;v2=fixtureV2;owner=who;}
 enabled=false;host.hidden=true;
 if(!who||window.currentJoyfulnestUser?.role==='guest')return;
 if(productionV2){
  const cap=await productionV2.capability(null,{refresh:true});
  if(seq!==refreshSequence||who!==identity())return;
  // Do not change a draft's transport after file selection or ambiguous publish.
  if(!has()&&!busy&&!locked){const selected=cap.livingUpload?productionV2:null;if(selected!==v2){queue?.dispose();queue=null;v2=selected;}}
  if(v2===productionV2){
   pick.accept=MULTI_ACCEPT;queue||=v2.createQueue({onChange:draw});
   enabled=cap.livingUpload;host.hidden=!enabled&&!has();draw();
   if(!enabled&&has())notice.textContent=v2.error('photo-v2-not-ready',localized);
   return;
  }
 }
 if(v2){if(!photoV2UiEnabled()||!primaryRole(window.currentJoyfulnestUser.role))return;queue||=v2.createQueue({onChange:draw});enabled=true;host.hidden=false;draw();return;}
 if(typeof window.JN726Compress!=='function')return;
 pick.accept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';
 queue||=createHubPhotoQueue({compress:f=>window.JN726Compress(f,'living'),onChange:draw});
 try{const cap=await fetchJson(base+'/capability');if(seq!==refreshSequence||who!==identity())return;enabled=cap.enabled===true;host.hidden=!enabled&&!has();draw();}catch{if(has()){host.hidden=false;draw();}}
}
function has(){return owner===identity()&&!!queue?.snapshot().length;}
function ready(){return enabled&&has()&&!busy&&queue.snapshot().every(p=>p.state==='ready');}
async function publish(body,audience){
 const who=identity();if(!ready()||who!==owner)throw Error(localized('Photos are not ready.','ပုံများ အဆင်သင့် မဖြစ်သေးပါ။'));
 if(v2===productionV2&&productionV2&&audience!=='family')throw Error(productionV2.error('photo-v2-primary-only',localized));
 const operation=epoch;
 busy=true;locked=true;requestId||=crypto.randomUUID();draw();
 if(v2){
  const runtime=v2;
  let diagnosticStage='initialize';
  let attemptedPhotoIds=[];
  try{
   if(runtime===fixtureV2&&!photoV2UiEnabled())throw Error('Photo fixture disabled');
   diagnosticStage='create-publication';
   publication||=runtime.createPublication();
   diagnosticStage='queue-ready';
   const items=queue.ready();
   attemptedPhotoIds=items.map(p=>p.id);
   moderationWarnings.clear();
   diagnosticStage='publish';
   const receipt=await publication.publish({destination:'living',audience,items,body});
   if(operation!==epoch||who!==identity())throw Error('Family changed');
   diagnosticStage='validate-receipt';
   if(!receipt.postId||receipt.photoIds.length!==items.length||new Set(receipt.photoIds).size!==items.length)throw Error('Invalid publication receipt');
   // The confirmed receipt remains successful even if the follow-up read is unavailable.
   let photos=receipt.photoIds.map((photoId,i)=>({photoId,position:i,caption:items[i].caption,version:2}));
   diagnosticStage='follow-up-reader';
   const reader=runtime.client();
   try{const page=await reader.listPost(receipt.postId);if(!page.hasMore&&page.photos.length===photos.length&&page.photos.every((p,i)=>p.photoId===photos[i].photoId&&p.position===i))photos=page.photos;}catch{}finally{reader.dispose();}
   if(operation!==epoch||who!==identity())throw Error('Family changed');
   const u=window.currentJoyfulnestUser;
   const post={id:receipt.postId,body,audience,authorId:u.id,authorName:u.name||u.displayName||'',createdAt:new Date().toISOString(),photoVersion:2,photos};
   diagnosticStage='reset';
   reset(true);return {post};
  }catch(error){
   if(operation===epoch&&who===identity()&&
      diagnosticStage==='publish'&&
      error?.code==='photo-moderation-rejected'&&
      Number.isInteger(error.photoIndex)&&
      error.photoIndex>=0&&
      error.photoIndex<attemptedPhotoIds.length&&
      typeof runtime.moderationWarning==='function'){
    moderationWarnings.set(
     attemptedPhotoIds[error.photoIndex],
     error.reason
    );
   }
   console.warn('[JN-PHOTO-V2-DIAGNOSTIC]',{
    stage:diagnosticStage,
    name:error instanceof TypeError?'TypeError':'Error',
    code:typeof error?.code==='string'&&/^[a-z0-9-]{1,100}$/.test(error.code)?error.code:'unclassified',
    publicationLocked:!!publication?.locked
   });
   if(operation===epoch){
    locked=!!publication?.locked;
    syncPendingReviewLink(error?.code==='photo-owner-review-pending'||(error?.code==='photo-owner-review-unavailable'&&!!error?.ownerReviewRequestId));

    if(who===identity()&&
       diagnosticStage==='publish'&&
       error?.code==='duplicate-publication-archive'&&
       Array.isArray(error.duplicateIndices)&&
       error.duplicateIndices.length>0&&
       error.duplicateIndices.every(i=>
        Number.isInteger(i)&&i>=0&&
        i<attemptedPhotoIds.length)){
     for(const i of error.duplicateIndices){
      moderationWarnings.set(
       attemptedPhotoIds[i],
       'duplicate-publication-archive'
      );
     }
    }

    // 7M.67D: reset UI request only after confirmed retirement.
    if(who===identity()&&
       diagnosticStage==='publish'&&
       publication&&publication.locked===false&&
       error?.draftUnlockAllowed===true&&
       !error.ownerReviewRequestId&&
       (
        (['photo-moderation-rejected','photo-owner-review-unavailable','photo-moderation-unavailable'].includes(error.code)&&
         Number.isInteger(error.photoIndex)&&
         error.photoIndex>=0&&
         error.photoIndex<attemptedPhotoIds.length)
        ||
        (error.code==='duplicate-publication-archive'&&
         Array.isArray(error.duplicateIndices)&&
         error.duplicateIndices.length>0&&
         error.duplicateIndices.every(i=>
          Number.isInteger(i)&&i>=0&&
          i<attemptedPhotoIds.length))
       )){
     requestId=null;
    }
   }
   if(who===identity()&&operation===epoch&&
     error?.code==='duplicate-publication-archive'){
   const canRetry=error.draftUnlockAllowed===true&&
    publication?.locked===false&&requestId===null;

   throw Error(canRetry
    ?localized(
      'Remove the marked duplicate photos and retry.',
      'အမှတ်အသားပြထားသော ထပ်နေသည့်ပုံများကို ဖယ်ပြီး ပြန်တင်နိုင်ပါသည်။')
    :localized(
      'Duplicate photos detected. Upload recovery is still pending.',
      'ထပ်နေသောပုံများ တွေ့ရှိပါသည်။ တင်ခြင်း ပြန်လည်စစ်ဆေးရန် ကျန်ရှိပါသည်။'));
  }
  throw Error(runtime.error(error,localized));}
  finally{if(operation===epoch){busy=false;draw();}}
 }

 try{
  const photos=queue.ready(),form=new FormData();form.append('requestId',requestId);form.append('captions',JSON.stringify(photos.map(p=>p.caption)));for(const p of photos)form.append('photos',p.blob,p.id+'.webp');
  const staged=await fetchJson(base+'/prepare',{method:'POST',body:form});if(who!==identity())throw Error('Family changed');
  const result=await fetchJson(base+'/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({batchId:staged.batchId,body,audience})});if(who!==identity())throw Error('Family changed');
  reset();return result;
 }finally{busy=false;draw();}
}
function mediaUrl(post,p){return (p.source==='device'?base+'/media':'/api/family/hub/post-media')+'?postId='+encodeURIComponent(post.id)+'&photoId='+encodeURIComponent(p.photoId);}
const liveCards=new Set();let observer;
function render(post){if(!Array.isArray(post.photos)||!post.photos.length)return null;const photos=post.photos.filter(p=>p&&typeof p.photoId==='string');if(!photos.length)return null;
 const who=identity(),grid=E('div','jn8-photo-mosaic'),urls=new Map(),pending=new Map();let disposed=false,dialog=null;const frameObservers=[];
 grid.dataset.count=String(Math.min(4,photos.length));let seed=0;for(const c of String(post.id))seed=(seed*31+c.charCodeAt(0))>>>0;grid.dataset.variant=String(seed%3);
 const client=galleryRuntime&&photos.some(p=>p.version===2)&&(productionV2||photoV2UiEnabled())&&(!productionV2||primaryRole(window.currentJoyfulnestUser?.role))?galleryRuntime.client():null;
 const fetchPhoto=async (i,kind='thumbnail')=>{if(disposed||who!==identity())throw Error('Family changed');const p=photos[i],key=p.version===2?i+':'+kind:i;if(urls.has(key))return urls.get(key);if(pending.has(key))return pending.get(key);const job=(async()=>{let blob;if(p.version===2){if(!client)throw Error('Photo unavailable');blob=await client.media('post',post.id,p.photoId,kind);}else{const r=await fetch(mediaUrl(post,p),{credentials:'same-origin'});if(!r.ok)throw Error('Photo unavailable');blob=await r.blob();}if(disposed||who!==identity())throw Error('Photo unavailable');const url=URL.createObjectURL(blob);urls.set(key,url);return url;})().finally(()=>pending.delete(key));pending.set(key,job);return job;};
 const cleanup=()=>{disposed=true;client?.dispose();if(client){grid.querySelectorAll('img').forEach(im=>im.removeAttribute('src'));grid.remove();}for(const ro of frameObservers)ro.disconnect();if(dialog?.open)dialog.close();for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();liveCards.delete(record);};
 const record={grid,cleanup,who};liveCards.add(record);if(!observer){observer=new MutationObserver(()=>{for(const r of liveCards)if(r.attached&&!r.grid.isConnected||r.who!==identity()){r.cleanup();}else if(r.grid.isConnected)r.attached=true;});observer.observe(document.body,{childList:true,subtree:true});}
 photos.slice(0,4).forEach((p,i)=>{const tile=E('button','jn8-photo-tile');tile.type='button';tile.setAttribute('aria-label',localized('View photo','ဓာတ်ပုံကြည့်ရန်')+' '+(i+1));const im=E('img');im.alt=p.caption||'';im.loading='lazy';tile.append(im);
  if(i===3&&photos.length>4)tile.append(E('span','jn8-photo-more','+'+(photos.length-4)));
  tile.onclick=()=>open(i);grid.append(tile);
  im.addEventListener('load',async()=>{const w=im.naturalWidth,h=im.naturalHeight;if(!w||!h||disposed||who!==identity())return;tile.dataset.orientation=w/h<.85?'portrait':w/h>1.25?'landscape':'square';if(photos.length===1)grid.style.setProperty('--single-ratio',String(Math.min(2.0,Math.max(.75,w/h))));let box=null;try{if(typeof window.FaceDetector==='function'){detector||=new window.FaceDetector({fastMode:true,maxDetectedFaces:20});box=faceUnion(await detector.detect(im));}}catch{}if(disposed||who!==identity())return;const frame=()=>{const r=tile.getBoundingClientRect(),pos=cropPosition(w,h,r.width,r.height,box);im.style.setProperty('object-fit','cover','important');im.style.objectPosition=pos?pos.map(n=>n+'%').join(' '):'center';};frame();if(typeof ResizeObserver==='function'){const ro=new ResizeObserver(frame);ro.observe(tile);frameObservers.push(ro);}}, {once:true});fetchPhoto(i).then(u=>im.src=u).catch(()=>tile.classList.add('jn8-photo-unavailable'));});
 function open(start){
  if(who!==identity()||disposed)return;
  dialog=E('dialog','jn8-photo-gallery');const head=E('header','jn8-gallery-head'),stage=E('div','jn8-photo-stage'),details=E('div','jn8-photo-details'),im=E('img'),counter=E('span','jn8-photo-counter'),caption=E('p','jn8-photo-view-caption'),text=E('p','jn8-photo-view-text',post.body||'');im.draggable=false;stage.append(im);details.append(caption,text);
  let index=start,scale=1,x=0,y=0,version=0;const points=new Map();let origin=null,pinch=null,lastTap=0;
  const drawZoom=()=>{im.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';};
  const resetZoom=()=>{scale=1;x=y=0;drawZoom();};
  const show=i=>{index=Math.max(0,Math.min(photos.length-1,i));resetZoom();counter.textContent=(index+1)+' / '+photos.length;caption.textContent=photos[index].caption||'';caption.hidden=!caption.textContent;text.hidden=!text.textContent;prev.disabled=index===0;next.disabled=index===photos.length-1;prev.hidden=photos.length<=1;next.hidden=photos.length<=1;im.removeAttribute('src');const v=++version;fetchPhoto(index,'viewer').then(u=>{if(v===version&&dialog?.open)im.src=u;}).catch(()=>{if(v!==version||!dialog?.open)return;caption.hidden=false;caption.textContent=localized('Photo unavailable','ဓာတ်ပုံ မရနိုင်ပါ။');});};
  const prev=action(localized('Previous photo','ယခင်ပုံ'),glyph.prev,()=>show(index-1)),next=action(localized('Next photo','နောက်ပုံ'),glyph.next,()=>show(index+1)),close=action(localized('Close gallery','ပိတ်ရန်'),glyph.close,()=>dialog.close());prev.classList.add('jn8-gallery-prev');next.classList.add('jn8-gallery-next');close.classList.add('jn8-gallery-close');head.append(counter,close);stage.append(prev,next);dialog.append(head,stage,details);
  if(client&&primaryRole(window.currentJoyfulnestUser?.role)&&photos.every(p=>p.version===2)){
   const saveRow=E('div','jn8-photo-save-row');
   const save=E('button','jn8-photo-save-btn',localized('Save to Memories','အမှတ်တရများသို့ သိမ်းရန်'));save.type='button';const status=E('small','jn8-photo-save-status');status.setAttribute('role','status');const select=E('select');select.hidden=true;select.setAttribute('aria-label',localized('Select album','အယ်လ်ဘမ် ရွေးရန်'));saveRow.append(select,save);details.append(saveRow,status);
   if(productionV2){save.hidden=true;saveRow.hidden=true;void productionV2.capability().then(cap=>{if(!disposed&&who===identity()&&dialog?.open){save.hidden=!cap.save;saveRow.hidden=!cap.save;}});}
   save.onclick=async()=>{if(disposed||who!==identity())return;save.disabled=true;try{
    if(select.hidden){const r=await window.JoyfulnestAPI.request('/memory-albums');if(disposed||who!==identity()||!dialog?.open)return;select.replaceChildren();for(const a of r.albums||[]){const option=E('option','',a.name);option.value=a.id;select.append(option);}if(!select.options.length)throw Error('No albums');select.hidden=false;save.textContent=localized('Save to selected album','ရွေးထားသော အယ်လ်ဘမ်သို့ သိမ်းရန်');return;}
    const receipt=await client.saveToMemories(post.id,select.value,photos.map(p=>p.photoId));if(!disposed&&who===identity()&&dialog?.open)status.textContent=localized('Saved to Memories','အမှတ်တရများသို့ သိမ်းပြီးပါပြီ');
   }catch{if(!disposed&&dialog?.open)status.textContent=localized('Could not save. Retry.','သိမ်း၍မရပါ။ ပြန်ကြိုးစားပါ။');}finally{save.disabled=false;}};
  }

  dialog.onkeydown=e=>{if(e.key==='ArrowLeft')show(index-1);if(e.key==='ArrowRight')show(index+1);};
  const distance=()=>{const [a,b]=[...points.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
  stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===1)origin={x:e.clientX,y:e.clientY,px:x,py:y};if(points.size===2){pinch={scale,d:distance()};origin=null;}};
  stage.onpointermove=e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&points.size===2){scale=Math.max(1,Math.min(4,pinch.scale*distance()/Math.max(1,pinch.d)));if(scale===1)x=y=0;drawZoom();}else if(origin&&scale>1){x=origin.px+e.clientX-origin.x;y=origin.py+e.clientY-origin.y;drawZoom();}};
  stage.onpointerup=e=>{points.delete(e.pointerId);if(origin&&!points.size){const dx=e.clientX-origin.x,dy=e.clientY-origin.y;if(scale===1&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))show(index+(dx<0?1:-1));else if(Math.hypot(dx,dy)<10){const now=Date.now();if(now-lastTap<300){if(scale>1)resetZoom();else{scale=2;drawZoom();}lastTap=0;}else lastTap=now;}}origin=pinch=null;};stage.onpointercancel=()=>{points.clear();origin=pinch=null;};
  document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();dialog=null;},{once:true});dialog.showModal();show(start);close.focus();
 }
 return grid;
}
window.JNHubPhotos={refresh,has,ready,publish,reset,render,notifyReviewComplete};
if(galleryRuntime){
 for(const event of ['jn-session-change','jn-session-expired','pagehide'])window.addEventListener(event,()=>{if(event!=='jn-session-change'||owner!==identity()){++refreshSequence;reset(true);queue?.dispose();queue=null;v2=fixtureV2;owner=null;enabled=false;if(host)host.hidden=true;for(const r of [...liveCards])r.cleanup();}});
}
if(document.querySelector('#hubComposeEditor')&&!document.querySelector('#hubComposeEditor').hidden)refresh();

}
