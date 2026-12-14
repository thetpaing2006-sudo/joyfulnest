/* Dynamic album cover previews. No additional metadata API calls. */
(()=>{
 "use strict";
 const MAX=5,INTERVAL=6000,FADE=1200;
 const reduced=matchMedia("(prefers-reduced-motion: reduce)");
 const connection=navigator.connection;
 const states=new Map();
 let observer, hero, mutation, queued=false, archiveIds=[],archiveIdentity="";
 const identity=()=>{const u=window.currentJoyfulnestUser;return u?u.familyId+":"+u.id:""};
 const allowed=()=>!document.hidden&&!reduced.matches&&!connection?.saveData;
 const shuffle=ids=>{for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}return ids};
 const eligible=s=>allowed()&&s.visible&&s.cover.isConnected&&s.identity===identity()&&s.base.parentNode===s.cover&&(s.cover.dataset.coverKey||s.base.dataset.photoKey)===s.key;
 function reset(s){
  clearTimeout(s.timer);clearTimeout(s.fadeTimer);s.timer=s.fadeTimer=null;s.version++;
  if(s.pending){s.pending.onload=s.pending.onerror=null;s.pending.removeAttribute("src");s.pending.remove();s.pending=null}
  for(const img of s.cover.querySelectorAll(".jn-cover-slide"))img.remove();
  s.base.classList.remove("jn-cover-base-hidden");s.cover.classList.remove("jn-archive-slideshow-active");s.current=s.base;s.index=0;
 }
 function schedule(s,delay=INTERVAL){
  if(!eligible(s)||s.ids.length<2||s.timer!==null||s.fadeTimer!==null||s.pending)return;
  s.timer=setTimeout(()=>{s.timer=null;advance(s)},delay);
 }
 function advance(s){
  if(!eligible(s))return;
  if(s.base.tagName==="IMG"&&(!s.base.complete||!s.base.naturalWidth)){schedule(s);return}
  const nextIndex=(s.index+1)%s.ids.length,version=s.version;
  const old=s.current;
  if(nextIndex===0){
   s.cover.classList.remove("jn-archive-slideshow-active");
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
    img.classList.add("jn-cover-shown");if(s.cover===hero)s.cover.classList.add("jn-archive-slideshow-active");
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
  if(!observer)init();if(!cover||!base||!observer||!(cover.id==="familyHomeFeatureArt"||cover===hero))return;
  const key=cover.dataset.coverKey||base.dataset.photoKey;if(!key)return;
  const unique=[...new Set(ids.filter(id=>typeof id==="string"&&id))];
  const fingerprint=JSON.stringify([first,unique.slice().sort()]);
  const old=states.get(cover);if(old?.fingerprint===fingerprint&&old.base===base)return;if(old)dispose(old);
  if(!first||!unique.includes(first)||unique.length<2)return;
  const state={cover,base,key,fingerprint,identity:identity(),ids:[first,...shuffle(unique.filter(id=>id!==first)).slice(0,MAX-1)],visible:false,index:0,current:base,pending:null,timer:null,fadeTimer:null,version:0};
  states.set(cover,state);observer.observe(cover);
 }
 function registerArchive(ids){
  archiveIds=[...new Set(ids.filter(id=>typeof id==="string"&&id))];archiveIdentity=identity();if(!observer)init();enqueue();
 }
 window.JoyfulnestDynamicCovers={register,registerArchive};
 function reconcile(){
  queued=false;
  for(const s of [...states.values()])if(!s.cover.isConnected||s.identity!==identity()||s.base.parentNode!==s.cover||(s.cover.dataset.coverKey||s.base.dataset.photoKey)!==s.key)dispose(s);
  if(!hero)return;if(archiveIdentity!==identity()||!archiveIds.length){const old=states.get(hero);if(old)dispose(old);return;}
  const base=hero.querySelector(".memory-hero-photo");
  if(!base)return; // Preserve the default artwork when a custom cover has not been set.
  const first=base.dataset.mediaId||"__custom_cover__";
  base.dataset.photoKey=JSON.stringify([first,base.src]);
  register(hero,base,first,[first,...archiveIds.filter(id=>id!==first)]);
 }
 function enqueue(){if(!queued){queued=true;queueMicrotask(reconcile)}}
 function preferenceChanged(){for(const s of states.values()){if(!allowed())reset(s);else schedule(s,INTERVAL+Math.random()*2400)}}
 function init(){
  if(observer)return;
  hero=document.querySelector("#memoryAlbumsHeading .mnf-hero");
  if(!("IntersectionObserver" in window))return;
  observer=new IntersectionObserver(entries=>{for(const entry of entries){const s=states.get(entry.target);if(!s)continue;s.visible=entry.isIntersecting&&entry.intersectionRatio>0;if(!s.visible)reset(s);else schedule(s,2600+Math.random()*1800)}},{threshold:[0,.01,.25]});
  mutation=new MutationObserver(records=>{if(records.some(r=>r.type==="attributes"||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.classList.contains("jn-cover-slide"))))enqueue()});
  if(hero)mutation.observe(hero,{childList:true,subtree:true});
  document.addEventListener("visibilitychange",preferenceChanged);reduced.addEventListener?.("change",preferenceChanged);connection?.addEventListener?.("change",preferenceChanged);
  const home=document.getElementById("familyHomeFeatureArt");if(home)mutation.observe(home,{childList:true,subtree:true});
  enqueue();
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
