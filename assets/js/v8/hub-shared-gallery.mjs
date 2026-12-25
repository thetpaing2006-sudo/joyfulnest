// 07B — read-only shared-stage gallery. Never pretend a ledger photo is a
// legacy family_media row: legacy edit, delete, book and cover actions stay separate.
const photoV2UiEnabled=()=>location.origin==='https://photo-v2.fixture.test'&&window.JN_PHOTO_V2_UI_FIXTURE===true||location.origin==='https://joyfulnest.life'&&window.JNPhotoV2UI?.mode==='production';
const primaryRole=r=>['owner','family_admin','parent','child'].includes(r);
const base='/api/family/hub/device';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const identity=()=>{const u=window.currentJoyfulnestUser;return u?.id&&(u.familyId||u.family_id)?JSON.stringify([u.id,u.familyId||u.family_id,u.role]):null;};
const T=(en,my)=>['my','mm'].includes(document.documentElement.lang)?my:en;
const E=(tag,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;return el;};
const words={
 v2Title:['Photos','ဓာတ်ပုံများ'],
 title:['Photos from Living Room','မိသားစုဆုံစည်းရာမှ ဓာတ်ပုံများ'],
 more:['Load more','ထပ်မံကြည့်ရန်'],retry:['Retry','ပြန်ကြိုးစားရန်'],
 failure:['Shared photos could not be loaded.','မျှဝေထားသော ပုံများ ရယူ၍မရပါ။'],
 close:['Close','ပိတ်ရန်'],photo:['View photo','ဓာတ်ပုံကြည့်ရန်'],
 unavailable:['Photo unavailable','ဓာတ်ပုံ မရနိုင်ပါ'],
 loading:['Loading photos…','ဓာတ်ပုံများ ရယူနေပါသည်…'],
};
const copy=(el,key,attr='textContent')=>{el[attr]=T(...words[key]);el.dataset.jnSharedText=key;el.dataset.jnSharedAttr=attr;};
const button=(key,fn)=>{const el=E('button','auth-secondary');el.type='button';copy(el,key);el.onclick=fn;return el;};
const localize=root=>{for(const el of root.querySelectorAll('[data-jn-shared-text]'))copy(el,el.dataset.jnSharedText,el.dataset.jnSharedAttr);};
const params=(albumId)=>'albumId='+encodeURIComponent(albumId);
let current=null;
export const sharedGalleryOptedIn=()=>new URLSearchParams(location.search).get('jngallery')==='1';
export function unmountSharedAlbumGallery(){current?.dispose();}
export function mountSharedAlbumGallery({anchor,albumId,isActive,guest=false,v2Client=null}){
 if(v2Client&&(!photoV2UiEnabled()||guest||!primaryRole(window.currentJoyfulnestUser?.role))||!v2Client&&!sharedGalleryOptedIn()||!id(albumId)||!anchor?.isConnected||typeof isActive!=='function'||!isActive()){v2Client?.dispose();return;}
 const who=identity();if(!who){v2Client?.dispose();return;}
 if(current?.anchor===anchor&&current.albumId===albumId&&current.who===who&&current.v2===!!v2Client){v2Client?.dispose();return;}
 unmountSharedAlbumGallery();
 const controller=new AbortController(),signal=controller.signal,urls=new Set(),photos=new Set(),hiddenEmpty=new Set();
 let offset=0,busy=false,viewer=null,disposed=false,viewerUrl=null,viewSequence=0;
 const integratedCards=new Set();
 const root=E('section','jn-shared-album-gallery');root.hidden=true;
 const heading=E('h3');copy(heading,v2Client?'v2Title':'title');
 const grid=E('div',guest?'jn-guest-album-photo-grid':'memory-album-photo-grid');
 const status=E('p');status.setAttribute('role','status');
 const more=button('more',()=>load());more.hidden=true;
 if(v2Client){
  root.append(status,more);
 }else{
  root.append(heading,grid,status,more);
 }
 anchor.after(root);
 const valid=()=>!disposed&&anchor.isConnected&&!anchor.closest('[hidden]')&&who===identity()&&isActive();
 const check=()=>{if(valid())return true;dispose();return false;};
 function syncEmpty(){if(!photos.size)return;for(const el of anchor.querySelectorAll('.memory-empty-state,.jn-shared-legacy-empty'))if(!el.hidden){el.hidden=true;hiddenEmpty.add(el);}}
 const observer=new MutationObserver(()=>{
  if(!check())return;
  if(v2Client){
   for(const card of integratedCards){
    if(card.parentNode!==anchor)anchor.append(card);
   }
  }
  syncEmpty();
 });
 for(let el=anchor;el;el=el.parentElement)observer.observe(el,{attributes:true,attributeFilter:['hidden'],childList:true});
 const langObserver=new MutationObserver(()=>{localize(root);if(viewer)localize(viewer);});
 langObserver.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 const lazy=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){lazy.unobserve(e.target);e.target._loadSharedPhoto?.();}
 },{rootMargin:'150px'}):null;
 function closeViewer(){++viewSequence;if(viewerUrl){URL.revokeObjectURL(viewerUrl);viewerUrl=null;}if(viewer){viewer.close();viewer.remove();viewer=null;}}
 function dispose(){
  if(disposed)return;disposed=true;controller.abort();v2Client?.dispose();observer.disconnect();langObserver.disconnect();lazy?.disconnect();
  closeViewer();
  for(const card of integratedCards){for(const im of card.querySelectorAll('img')){im.onload=null;im.onerror=null;im.removeAttribute('src');}card.remove();}
  integratedCards.clear();
  if(v2Client)window.dispatchEvent(new Event("jn-v2-gallery-disposed"));
  root.remove();for(const el of hiddenEmpty)if(el.isConnected)el.hidden=false;hiddenEmpty.clear();for(const url of urls)URL.revokeObjectURL(url);urls.clear();
  for(const name of ['jn-session-change','jn-session-expired','pagehide'])window.removeEventListener(name,dispose);
  if(current?.anchor===anchor)current=null;
 }
 current={anchor,albumId,who,dispose,v2:!!v2Client};
 for(const name of ['jn-session-change','jn-session-expired','pagehide'])window.addEventListener(name,dispose);
 function openPhoto(url,caption,owned=false){
  if(!check()){if(owned)URL.revokeObjectURL(url);return;}closeViewer();if(owned)viewerUrl=url;const d=E('dialog','jn-guest-album-viewer'),im=E('img'),close=button('close',()=>closeViewer());
  im.src=url;im.alt=caption||T(...words.photo);d.append(close,im);
  if(caption){const p=E('p');p.textContent=caption;d.append(p);}
  viewer=d;document.body.append(d);d.addEventListener('close',()=>{d.remove();if(viewer===d){viewer=null;if(viewerUrl){URL.revokeObjectURL(viewerUrl);viewerUrl=null;}}},{once:true});d.showModal();
 }

 function openV2Photo(url,caption){
  if(!check()){URL.revokeObjectURL(url);return;}
  closeViewer();
  viewerUrl=url;

  const d=E('dialog','memory-lightbox jn-v2-readonly-viewer');
  d.setAttribute('aria-label',T('Family photo viewer','မိသားစုဓာတ်ပုံကြည့်ရန်'));

  const content=E('div','memory-lightbox-content');
  const media=E('div','memory-lightbox-media');
  const meta=E('div','memory-lightbox-meta');
  const im=E('img','memory-viewer-frame');

  im.src=url;
  im.alt=caption||T(...words.photo);
  media.append(im);

  const title=E('span','memory-lightbox-caption');
  title.textContent=caption||'';
  title.hidden=!caption;

  const close=button('close',()=>closeViewer());
  close.className='memory-lightbox-close';
  close.textContent='×';
  close.removeAttribute('data-jn-shared-text');
  copy(close,'close','ariaLabel');

  const nav=E('div','memory-editorial-nav');
  const bottom=button('close',()=>closeViewer());
  bottom.className='jn-viewer-bottom-close';
  nav.append(bottom);

  meta.append(title);
  content.append(close,media,meta);
  d.append(content,nav);

  const mobile=matchMedia('(max-width:760px), (pointer:coarse) and (max-width:900px)');
  d.classList.toggle('jn-viewer-mobile-controls',mobile.matches);

  viewer=d;
  document.body.append(d);

  d.addEventListener('cancel',event=>{
   event.preventDefault();
   closeViewer();
  });

  d.addEventListener('close',()=>{
   d.remove();
   if(viewer===d){
    viewer=null;
    ++viewSequence;
    if(viewerUrl){
     URL.revokeObjectURL(viewerUrl);
     viewerUrl=null;
    }
   }
  },{once:true});

  d.showModal();
 }
 function addPhoto(p){
  if(photos.has(p.photoId))return;photos.add(p.photoId);
  const card=E('article',guest?'family-setting-card':'memory-photo-card');
  const preview=E('div','memory-media-preview'),open=E('button','auth-secondary');open.type='button';open.disabled=true;open.style.padding='0';open.style.width='100%';
  const im=E('img');im.alt=p.caption||'';im.decoding='async';im.hidden=true;
  const wait=E('span');copy(wait,'loading');open.replaceChildren(im,wait);if(p.caption)open.setAttribute('aria-label',p.caption);else copy(open,'photo','ariaLabel');
  preview.append(open);card.append(preview);if(p.caption){const caption=E('p');caption.textContent=p.caption;card.append(caption);}
  if(v2Client){
   card.dataset.jnV2Card="1";
   card._jnV2Caption=p.caption;
   card._jnV2ViewerActive=()=>valid()&&card.parentNode===anchor;
   card._jnV2ViewerMedia=async()=>{if(!card._jnV2ViewerActive())throw Error('Inactive gallery');const blob=await v2Client.media('album',albumId,p.photoId,'viewer');if(!card._jnV2ViewerActive())throw Error('Inactive gallery');return blob;};
   card._jnV2ViewerMetadata=async()=>{if(!card._jnV2ViewerActive())throw Error('Inactive gallery');const m=await v2Client.metadata('album',albumId,p.photoId);if(!card._jnV2ViewerActive())throw Error('Inactive gallery');return m;};
   card._jnV2ViewerEdit=async edit=>{if(!card._jnV2ViewerActive())throw Error('Inactive gallery');const r=await v2Client.editMetadata('album',albumId,p.photoId,edit);if(!card._jnV2ViewerActive())throw Error('Inactive gallery');return r;};
   integratedCards.add(card);
   anchor.append(card);
  }else{
   grid.append(card);
  }
  let started=false;
  card._loadSharedPhoto=async()=>{
   if(started||!check())return;started=true;
   try{
    let blob;if(v2Client){blob=await v2Client.media('album',albumId,p.photoId,'thumbnail');}else{
     const r=await fetch(base+'/album-media?'+params(albumId)+'&photoId='+encodeURIComponent(p.photoId),{credentials:'same-origin',cache:'no-store',signal});
     if([401,403,404].includes(r.status)){dispose();return;}
     if(!r.ok||r.headers.get('content-type')?.split(';')[0]!=='image/webp')throw Error('Photo unavailable');
     blob=await r.blob();
    }
    if(!check())return;if(!blob.size||blob.size>250000)throw Error('Invalid photo');
    const url=URL.createObjectURL(blob);urls.add(url);im.src=url;im.hidden=false;wait.hidden=true;open.disabled=false;open.onclick=async()=>{
     if(!v2Client){openPhoto(url,p.caption);return;}
     if(anchor.closest("#memoryAlbumDetailGallery"))return;
     const seq=++viewSequence;open.disabled=true;
     try{const full=await v2Client.media('album',albumId,p.photoId,'viewer');if(check()&&seq===viewSequence)openV2Photo(URL.createObjectURL(full),p.caption);}
     catch{if(check()){wait.hidden=false;copy(wait,'unavailable');}}finally{open.disabled=false;}
    };
   }catch{if(check()){copy(wait,'unavailable');open.disabled=false;open.onclick=()=>{started=false;open.disabled=true;copy(wait,'loading');card._loadSharedPhoto();};}}
  };
  // Production thumbnails use the same authenticated image endpoint as Safari.
  // Native image loading avoids observer and streamed Blob decoding dependencies.
  if(v2Client&&location.origin==='https://joyfulnest.life'){
   const src='/api/family/photo-v2/media?'+new URLSearchParams({scope:'album',scopeId:albumId,photoId:p.photoId,kind:'thumbnail'});
   const loadNative=()=>{
    if(!check())return;
    copy(wait,'loading');wait.hidden=false;open.disabled=true;
    im.hidden=false;im.loading='lazy';
    im.onload=()=>{if(!check())return;wait.hidden=true;open.disabled=false;open.onclick=async()=>{
     if(anchor.closest('#memoryAlbumDetailGallery'))return;
     const seq=++viewSequence;
     try{const full=await v2Client.media('album',albumId,p.photoId,'viewer');if(check()&&seq===viewSequence)openV2Photo(URL.createObjectURL(full),p.caption);}
     catch{if(check()){wait.hidden=false;copy(wait,'unavailable');}}
    };};
    im.onerror=()=>{if(!check())return;im.hidden=true;copy(wait,'unavailable');open.disabled=false;open.onclick=()=>{im.removeAttribute('src');loadNative();};};
    im.src=src;
   };
   loadNative();
  }else if(lazy)lazy.observe(card);else card._loadSharedPhoto();
 }
 async function load(){
  if(busy||!check())return;busy=true;more.disabled=true;delete status.dataset.jnSharedText;status.textContent='';
  try{
   let data;if(v2Client){data=await v2Client.listAlbum(albumId,offset);}else{
    const r=await fetch(base+'/album?'+params(albumId)+'&offset='+offset,{credentials:'same-origin',cache:'no-store',signal});
    if(!check())return;
    if([401,403,404].includes(r.status)){dispose();return;}
    if(!r.ok)throw Error('Gallery unavailable');
    data=await r.json();
   }if(!check())return;
   if(!Array.isArray(data.photos)||data.photos.length>50||typeof data.hasMore!=='boolean'||data.hasMore&&!data.photos.length||data.photos.some(p=>!id(p?.photoId)||typeof p.caption!=='string'||p.caption.length>300))throw Error('Invalid gallery');
   if(!offset&&!data.photos.length){if(v2Client){root.hidden=false;copy(status,'failure');copy(more,'retry');more.hidden=false;return;}dispose();return;}
   root.hidden=false;for(const p of data.photos)addPhoto(p);syncEmpty();offset+=data.photos.length;
   delete status.dataset.jnSharedText;status.textContent='';more.hidden=!data.hasMore||offset>5000;copy(more,'more');
  }catch{if(check()){root.hidden=false;copy(status,'failure');copy(more,'retry');more.hidden=false;}}
  finally{busy=false;more.disabled=false;}
 }
 void load();
}
