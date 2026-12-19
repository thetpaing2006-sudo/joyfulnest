import {createHubPhotoQueue} from './hub-photo-queue.mjs';
const base='/api/family/hub/device';
const E=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const T=(en,my)=>document.documentElement.lang==='my'||document.documentElement.lang==='mm'?my:en;
const identity=()=>{const u=window.currentJoyfulnestUser;return u&&JSON.stringify([u.id,u.familyId||u.family_id,u.role]);};
const fetchJson=async(url,options={})=>{const response=await fetch(url,{credentials:'same-origin',...options});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||T('Request failed. Please retry.','လုပ်ဆောင်၍မရပါ။ ပြန်ကြိုးစားပါ။'));return data;};
function icon(path){const n=document.createElementNS('http://www.w3.org/2000/svg','svg');n.setAttribute('viewBox','0 0 24 24');n.setAttribute('fill','none');n.setAttribute('stroke','currentColor');n.setAttribute('stroke-width','1.7');n.setAttribute('stroke-linecap','round');n.setAttribute('stroke-linejoin','round');n.setAttribute('aria-hidden','true');const p=document.createElementNS(n.namespaceURI,'path');p.setAttribute('d',path);n.append(p);return n;}
function action(label,path,fn){const b=E('button','jn8-photo-icon');b.type='button';b.setAttribute('aria-label',label);b.title=label;b.append(icon(path));b.addEventListener('click',fn);return b;}
const glyph={prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',close:'M6 6l12 12M18 6L6 18',retry:'M20 10a8 8 0 1 0-2 8M20 4v6h-6',photo:'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M15 9h.01'};
let queue=null,host=null,pick=null,list=null,notice=null,owner=null,busy=false,requestId=null,locked=false,enabled=false,signature='';
const update=()=>window.updateHubPostButton?.();
function ensure(){if(host)return true;const editor=document.querySelector('#hubComposeEditor');if(!editor||typeof window.JN726Compress!=='function')return false;
 host=E('section','jn8-photo-composer');host.hidden=true;const top=E('div','jn8-photo-top'),add=action(T('Add photos','ပုံထည့်ရန်'),glyph.photo,()=>pick.click()),label=E('span','',T('Add photos','ပုံထည့်ရန်'));
 pick=E('input');pick.type='file';pick.multiple=true;pick.accept='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';pick.hidden=true;
 notice=E('small','jn8-photo-notice');notice.setAttribute('role','status');list=E('div','jn8-photo-list');top.append(add,label,notice);host.append(top,pick,list);
 editor.querySelector('#hubPostDraft')?.after(host);
 queue=createHubPhotoQueue({compress:f=>window.JN726Compress(f,'living'),onChange:draw});
 pick.addEventListener('change',()=>{if(!busy&&!locked&&identity()===owner){const r=queue.add(pick.files);if(r.rejected)notice.textContent=T('Some files were not accepted. Maximum nine supported photos.','ပုံ ၉ ပုံအထိသာ ထည့်နိုင်ပါသည်။');}pick.value='';});
 return true;}
function draw(items=queue?.snapshot()||[]){if(!host)return;const key=JSON.stringify(items.map(({id,state,url})=>[id,state,url]))+String(busy)+String(locked);
 notice.textContent=items.length?items.length+' / 9 · '+Math.round(items.reduce((n,p)=>n+p.bytes,0)/1000)+' KB':'';
 host.querySelector('button').disabled=busy||locked||items.length>=9;
 if(key!==signature){signature=key;list.replaceChildren();items.forEach((p,i)=>{
  const card=E('div','jn8-photo-draft'),thumb=E('div','jn8-photo-thumb');if(p.url){const im=E('img');im.src=p.url;im.alt='';thumb.append(im);}else thumb.append(E('small','',p.state==='failed'?T('Retry','ပြန်ကြိုးစားပါ'):T('Preparing…','ပြင်ဆင်နေသည်…')));
  const controls=E('div','jn8-photo-draft-actions');const prev=action(T('Move earlier','ရှေ့သို့ရွှေ့ရန်'),glyph.prev,()=>queue.move(p.id,i-1)),next=action(T('Move later','နောက်သို့ရွှေ့ရန်'),glyph.next,()=>queue.move(p.id,i+1)),remove=action(T('Remove photo','ပုံဖယ်ရန်'),glyph.close,()=>queue.remove(p.id));
  prev.disabled=busy||locked||i===0;next.disabled=busy||locked||i===items.length-1;remove.disabled=busy||locked;controls.append(prev,next,remove);
  if(p.state==='failed'){const retry=action(T('Retry photo','ပြန်ကြိုးစားရန်'),glyph.retry,()=>queue.retry(p.id));retry.disabled=busy||locked;controls.append(retry);}
  const caption=E('input','jn8-photo-caption');caption.maxLength=300;caption.placeholder=T('Photo caption','ဓာတ်ပုံစာသား');caption.setAttribute('aria-label',caption.placeholder+' '+(i+1));caption.value=p.caption;caption.disabled=busy||locked;caption.oninput=()=>queue.caption(p.id,caption.value);
  card.append(thumb,caption,controls);list.append(card);
 });}update();}
function reset(){if(!queue)return;busy=false;locked=false;requestId=null;queue.clear();signature='';draw();}
async function refresh(){if(!ensure())return;const who=identity();if(owner!==who){reset();owner=who;}enabled=false;host.hidden=true;
 if(!who||window.currentJoyfulnestUser?.role==='guest')return;
 try{const cap=await fetchJson(base+'/capability');if(who!==identity())return;enabled=cap.enabled===true;host.hidden=!enabled;draw();}catch{}}
function has(){return owner===identity()&&!!queue?.snapshot().length;}
function ready(){return enabled&&has()&&!busy&&queue.snapshot().every(p=>p.state==='ready');}
async function publish(body,audience){
 const who=identity();if(!ready()||who!==owner)throw Error(T('Photos are not ready.','ပုံများ အဆင်သင့် မဖြစ်သေးပါ။'));
 busy=true;locked=true;requestId||=crypto.randomUUID();draw();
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
 const who=identity(),grid=E('div','jn8-photo-mosaic'),urls=new Map(),pending=new Map();let disposed=false,dialog=null;
 grid.dataset.count=String(Math.min(4,photos.length));let seed=0;for(const c of String(post.id))seed=(seed*31+c.charCodeAt(0))>>>0;grid.dataset.variant=String(seed%3);
 const fetchPhoto=async i=>{if(disposed||who!==identity())throw Error('Family changed');if(urls.has(i))return urls.get(i);if(pending.has(i))return pending.get(i);const job=(async()=>{const r=await fetch(mediaUrl(post,photos[i]),{credentials:'same-origin'});if(!r.ok)throw Error('Photo unavailable');const blob=await r.blob();if(disposed||who!==identity())throw Error('Photo unavailable');const url=URL.createObjectURL(blob);urls.set(i,url);return url;})().finally(()=>pending.delete(i));pending.set(i,job);return job;};
 const cleanup=()=>{disposed=true;if(dialog?.open)dialog.close();for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();liveCards.delete(record);};
 const record={grid,cleanup,who};liveCards.add(record);if(!observer){observer=new MutationObserver(()=>{for(const r of liveCards)if(r.attached&&!r.grid.isConnected||r.who!==identity()){r.cleanup();}else if(r.grid.isConnected)r.attached=true;});observer.observe(document.body,{childList:true,subtree:true});}
 photos.slice(0,4).forEach((p,i)=>{const tile=E('button','jn8-photo-tile');tile.type='button';tile.setAttribute('aria-label',T('View photo','ဓာတ်ပုံကြည့်ရန်')+' '+(i+1));const im=E('img');im.alt=p.caption||'';im.loading='lazy';tile.append(im);
  if(i===3&&photos.length>4)tile.append(E('span','jn8-photo-more','+'+(photos.length-4)));
  tile.onclick=()=>open(i);grid.append(tile);fetchPhoto(i).then(u=>im.src=u).catch(()=>tile.classList.add('jn8-photo-unavailable'));});
 function open(start){
  if(who!==identity()||disposed)return;
  dialog=E('dialog','jn8-photo-gallery');const stage=E('div','jn8-photo-stage'),im=E('img'),details=E('div','jn8-photo-details'),counter=E('span','jn8-photo-counter'),caption=E('p','jn8-photo-view-caption'),text=E('p','jn8-photo-view-text',post.body||'');im.draggable=false;stage.append(im);details.append(caption,text);
  let index=start,scale=1,x=0,y=0,version=0;const points=new Map();let origin=null,pinch=null,lastTap=0;
  const drawZoom=()=>{im.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';};
  const resetZoom=()=>{scale=1;x=y=0;drawZoom();};
  const show=i=>{index=Math.max(0,Math.min(photos.length-1,i));resetZoom();counter.textContent=(index+1)+' / '+photos.length;caption.textContent=photos[index].caption||'';caption.hidden=!caption.textContent;text.hidden=!text.textContent;prev.disabled=index===0;next.disabled=index===photos.length-1;im.removeAttribute('src');const v=++version;fetchPhoto(index).then(u=>{if(v===version&&dialog?.open)im.src=u;}).catch(()=>{caption.hidden=false;caption.textContent=T('Photo unavailable','ဓာတ်ပုံ မရနိုင်ပါ။');});};
  const prev=action(T('Previous photo','ယခင်ပုံ'),glyph.prev,()=>show(index-1)),next=action(T('Next photo','နောက်ပုံ'),glyph.next,()=>show(index+1)),close=action(T('Close gallery','ပိတ်ရန်'),glyph.close,()=>dialog.close());prev.classList.add('jn8-gallery-prev');next.classList.add('jn8-gallery-next');close.classList.add('jn8-gallery-close');dialog.append(stage,details,counter,prev,next,close);
  dialog.onkeydown=e=>{if(e.key==='ArrowLeft')show(index-1);if(e.key==='ArrowRight')show(index+1);};
  const distance=()=>{const [a,b]=[...points.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
  stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size===1)origin={x:e.clientX,y:e.clientY,px:x,py:y};if(points.size===2){pinch={scale,d:distance()};origin=null;}};
  stage.onpointermove=e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch&&points.size===2){scale=Math.max(1,Math.min(4,pinch.scale*distance()/Math.max(1,pinch.d)));if(scale===1)x=y=0;drawZoom();}else if(origin&&scale>1){x=origin.px+e.clientX-origin.x;y=origin.py+e.clientY-origin.y;drawZoom();}};
  stage.onpointerup=e=>{points.delete(e.pointerId);if(origin&&!points.size){const dx=e.clientX-origin.x,dy=e.clientY-origin.y;if(scale===1&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))show(index+(dx<0?1:-1));else if(Math.hypot(dx,dy)<10){const now=Date.now();if(now-lastTap<300){if(scale>1)resetZoom();else{scale=2;drawZoom();}lastTap=0;}else lastTap=now;}}origin=pinch=null;};stage.onpointercancel=()=>{points.clear();origin=pinch=null;};
  document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();dialog=null;},{once:true});dialog.showModal();show(start);close.focus();
 }
 return grid;
}
window.JNHubPhotos={refresh,has,ready,publish,reset,render};
if(document.querySelector('#hubComposeEditor')&&!document.querySelector('#hubComposeEditor').hidden)refresh();
