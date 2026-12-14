/* Dynamic album cover previews. No additional metadata API calls. */
(()=>{
 "use strict";
 const MAX=5,INTERVAL=6000,FADE=1200;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const connection=navigator.connection;
 const states=new Map();
 let observer, gallery, source, mutation, queued=false;
 const allowed=()=>!document.hidden&&!reduced.matches&&!connection?.saveData;
 const shuffle=ids=>{for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}return ids};
 const eligible=s=>allowed()&&s.visible&&s.cover.isConnected&&s.base.parentNode===s.cover&&(s.cover.dataset.coverKey||s.base.dataset.photoKey)===s.key;
 function reset(s){
  clearTimeout(s.timer);clearTimeout(s.fadeTimer);s.timer=s.fadeTimer=null;s.version++;
  if(s.pending){s.pending.onload=s.pending.onerror=null;s.pending.removeAttribute("src");s.pending.remove();s.pending=null}
  for(const img of s.cover.querySelectorAll(".jn-cover-slide"))img.remove();
  s.base.classList.remove("jn-cover-base-hidden");s.current=s.base;s.index=0;
 }
 function schedule(s,delay=INTERVAL){
  if(!eligible(s)||s.ids.length<2||s.timer!==null||s.fadeTimer!==null||s.pending)return;
  s.timer=setTimeout(()=>{s.timer=null;advance(s)},delay);
 }
 function advance(s){
  if(!eligible(s))return;
  if(!s.base.complete||!s.base.naturalWidth){schedule(s);return}
  const nextIndex=(s.index+1)%s.ids.length,version=s.version;
  const old=s.current;
  if(nextIndex===0){
   s.base.classList.remove("jn-cover-base-hidden");
   if(old!==s.base){
    old.classList.remove("jn-cover-shown");
    s.fadeTimer=setTimeout(()=>{s.fadeTimer=null;if(version===s.version){old.remove();s.current=s.base;s.index=0;schedule(s,INTERVAL-FADE)}},FADE);
   }else schedule(s);
   return;
  }
  const img=new Image();img.alt="";img.setAttribute("aria-hidden","true");img.decoding="async";img.className="jn-cover-slide";s.pending=img;
  img.onload=()=>{
   if(version!==s.version||!eligible(s)){img.remove();if(s.pending===img)s.pending=null;return}
   s.pending=null;s.cover.append(img);
   // Keep the existing cover visible until the new thumbnail is decoded and ready.
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(version!==s.version||!eligible(s)){img.remove();return}
    img.classList.add("jn-cover-shown");
    s.fadeTimer=setTimeout(()=>{
     s.fadeTimer=null;if(version!==s.version||!eligible(s))return;
     if(old===s.base)s.base.classList.add("jn-cover-base-hidden");else old.remove();
     s.current=img;s.index=nextIndex;schedule(s,INTERVAL-FADE);
    },FADE);
   }));
  };
  img.onerror=()=>{if(s.pending===img)s.pending=null;img.remove();if(version!==s.version)return;s.ids.splice(nextIndex,1);if(s.ids.length<2){reset(s);return}schedule(s)};
  img.src="/api/memories/"+encodeURIComponent(s.ids[nextIndex])+"/thumbnail";
 }
 function dispose(s){reset(s);observer.unobserve(s.cover);states.delete(s.cover)}
 function register(cover,base,first,ids){
  if(!observer)init();if(!cover||!base||!observer)return;
  const key=cover.dataset.coverKey||base.dataset.photoKey;if(!key)return;
  const unique=[...new Set(ids.filter(id=>typeof id==="string"&&id))];
  const fingerprint=JSON.stringify([first,unique.slice().sort()]);
  const old=states.get(cover);if(old?.fingerprint===fingerprint&&old.base===base)return;if(old)dispose(old);
  if(!first||!unique.includes(first)||unique.length<2)return;
  const state={cover,base,key,fingerprint,ids:[first,...shuffle(unique.filter(id=>id!==first)).slice(0,MAX-1)],visible:false,index:0,current:base,pending:null,timer:null,fadeTimer:null,version:0};
  states.set(cover,state);observer.observe(cover);
 }
 window.JoyfulnestDynamicCovers={register};
 function reconcile(){
  queued=false;if(!gallery||!source)return;
  for(const s of states.values())if(!s.cover.isConnected||s.base.parentNode!==s.cover||(s.cover.dataset.coverKey||s.base.dataset.photoKey)!==s.key)dispose(s);
  const groups=source._memoryGroups;
  if(!(groups instanceof Map))return
  for(const card of gallery.querySelectorAll(".memory-uploaded-album-card[data-album-id]")){
   const cover=card.querySelector(".manus-album-cover"),base=cover?.querySelector("img:not(.jn-cover-slide)");
   if(!base)continue;
   let first;try{first=JSON.parse(cover.dataset.coverKey||"[]")[0]}catch{continue}
   const items=groups.get(card.dataset.albumId)||[];
   const ids=[...new Set(items.filter(i=>i.mediaType==="image"&&i.id).map(i=>i.id))];
   const fingerprint=JSON.stringify([first,ids.slice().sort()]);
   const old=states.get(cover);if(old?.fingerprint===fingerprint)continue;if(old)dispose(old);
   if(!first||!ids.includes(first)||ids.length<2)continue;
   const s={cover,base,key:cover.dataset.coverKey,fingerprint,ids:[first,...shuffle(ids.filter(id=>id!==first)).slice(0,MAX-1)],visible:false,index:0,current:base,pending:null,timer:null,fadeTimer:null,version:0};
   states.set(cover,s);observer.observe(cover);
  }
 }
 function enqueue(){if(!queued){queued=true;queueMicrotask(reconcile)}}
 function preferenceChanged(){for(const s of states.values()){if(!allowed())reset(s);else schedule(s,INTERVAL+Math.random()*2400)}}
 function init(){
  if(observer)return;
  gallery=document.getElementById("memoryAlbumsGallery");source=document.getElementById("approvedMemoryGallery");
  if(!gallery||!source||!("IntersectionObserver" in window))return;
  observer=new IntersectionObserver(entries=>{for(const entry of entries){const s=states.get(entry.target);if(!s)continue;s.visible=entry.isIntersecting&&entry.intersectionRatio>0;if(!s.visible)reset(s);else schedule(s,2600+Math.random()*1800)}},{threshold:[0,.01,.25]});
  mutation=new MutationObserver(records=>{if(records.some(r=>r.type==="attributes"||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.classList.contains("jn-cover-slide"))))enqueue()});
  mutation.observe(gallery,{childList:true,subtree:true,attributes:true,attributeFilter:["data-cover-key"]});
  document.addEventListener("visibilitychange",preferenceChanged);reduced.addEventListener?.("change",preferenceChanged);connection?.addEventListener?.("change",preferenceChanged);
  const home=document.getElementById("familyHomeFeatureArt");if(home)mutation.observe(home,{childList:true,subtree:true});
  enqueue();
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
