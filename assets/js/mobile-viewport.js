/* Keep the horizontal scroll position from leaking across SPA page switches.
   Respect explicit accessibility zoom and photo viewer gestures. */
(function(){
 const ids=["publicContent","loginPage","dashboard","familyHubPage","familyFinancePage","familyRoomPage","memoriesPage","familySettingsPage"];
 const mobile=()=>matchMedia("(max-width: 760px), (pointer: coarse) and (max-width: 900px)").matches;
 function init(){
  const pages=ids.map(id=>document.getElementById(id)).filter(Boolean);
  let last=pages.filter(p=>!p.hidden).map(p=>p.id).join("|");
  let frame=0;
  function update(){
   const next=pages.filter(p=>!p.hidden).map(p=>p.id).join("|");
   if(next===last)return;
   last=next;
   if(!mobile())return;
   const active=document.activeElement;
   if(active instanceof HTMLElement && active.closest("[hidden]"))active.blur();
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    if(window.visualViewport && Math.abs(window.visualViewport.scale-1)>.05)return;
    const root=document.scrollingElement;
    if(root&&root.scrollLeft)root.scrollLeft=0;
    for(const el of [document.body,document.querySelector(".page-shell"),...pages])if(el&&el.scrollLeft)el.scrollLeft=0;
   });
  }
  // Recenter accidental layout overflow after resize or keyboard dismissal, but never undo user zoom.
  const center=()=>{if(!mobile()||Math.abs((window.visualViewport?.scale||1)-1)>.05||document.querySelector(".memory-lightbox:not([hidden])"))return;for(const el of [document.scrollingElement,document.body,document.querySelector(".page-shell"),document.getElementById("memoriesPage"),document.getElementById("memoriesContent")])if(el&&el.scrollLeft)el.scrollLeft=0;};
  window.addEventListener("resize",center,{passive:true});window.visualViewport?.addEventListener("resize",center,{passive:true});document.addEventListener("focusout",()=>requestAnimationFrame(center));
  const observer=new MutationObserver(update);
  pages.forEach(p=>observer.observe(p,{attributes:true,attributeFilter:["hidden"]}));
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
/* Mobile navigation motion and per-user, per-route scroll restoration. */
(()=>{const mq=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");const ids=["dashboard","familyHubPage","familyFinancePage","familyRoomPage","memoriesPage","familySettingsPage"];let route=location.hash,owner="",last="",pending=0,saveTimer=0;const key=(r)=>"jn-scroll-v1:"+owner+":"+r;const page=()=>{const settings=document.getElementById("familySettingsPage"),dashboard=document.getElementById("dashboard");if(settings&&!settings.hidden&&dashboard&&!dashboard.hidden)return settings;return ids.filter(id=>id!=="familySettingsPage").map(id=>document.getElementById(id)).find(el=>el&&!el.hidden)};function save(){if(!mq.matches||!owner||document.body.classList.contains("jn-keyboard-open"))return;try{sessionStorage.setItem(key(route),String(window.scrollY))}catch{}}function sync(){if(!mq.matches)return;const u=window.currentJoyfulnestUser;const p=page();if(!u||!p)return;const nextOwner=u.id+":"+(u.familyId||u.family_id||"");const next=location.hash;const signature=nextOwner+":"+next+":"+p.id;if(signature===last)return;const initial=!last;last=signature;owner=nextOwner;route=next;cancelAnimationFrame(pending);pending=requestAnimationFrame(()=>{if(!matchMedia("(prefers-reduced-motion:reduce)").matches)p.animate([{opacity:.25,transform:"translateY(5px)"},{opacity:1,transform:"none"}],{duration:240,easing:"ease-out"});let y=0;try{y=Number(sessionStorage.getItem(key(next)))||0}catch{}if(initial||y){let attempts=0;const restore=()=>{if(last!==signature||document.activeElement?.matches("textarea,input,[contenteditable=true]")||document.body.classList.contains("jn-keyboard-open"))return;window.scrollTo(0,y);if(window.scrollY+2<y&&++attempts<20)setTimeout(restore,100)};restore();}})}const push=history.pushState;history.pushState=function(...args){save();const result=push.apply(this,args);queueMicrotask(sync);return result};addEventListener("popstate",()=>{clearTimeout(saveTimer);queueMicrotask(sync)});addEventListener("scroll",()=>{clearTimeout(saveTimer);saveTimer=setTimeout(save,120)},{passive:true});addEventListener("pagehide",save);const observer=new MutationObserver(sync);ids.forEach(id=>{const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:["hidden"]})});sync()})();

/* Mobile-only controls delegate to the existing authorized memory workflow. */
(()=>{const bar=document.querySelector(".jn-mobile-memory-bar");if(!bar)return;
 const buttons=[...bar.querySelectorAll("[data-jn-mobile-memory-tab]")],original=[...document.querySelectorAll("[data-memory-tab]")];
 const sync=()=>{const selected=original.find(b=>b.getAttribute("aria-selected")==="true")?.dataset.memoryTab||"albums";for(const b of buttons)b.setAttribute("aria-selected",String(b.dataset.jnMobileMemoryTab===selected))};
 for(const b of buttons)b.addEventListener("click",()=>{const target=original.find(x=>x.dataset.memoryTab===b.dataset.jnMobileMemoryTab);if(target&&!target.disabled)target.click();sync()});
 document.getElementById("jnMobileAddMemory")?.addEventListener("click",()=>document.getElementById("openMemoryUpload")?.click());
 const observer=new MutationObserver(sync);for(const b of original)observer.observe(b,{attributes:true,attributeFilter:["aria-selected"]});sync();
})();

/* Keep the focused editor above the mobile keyboard without resetting reading position. */
(()=>{
 const mq=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");
 const vv=window.visualViewport;
 if(!vv)return;
 let baseline=vv.height,frame=0,focused=null;
 const editor=()=>{const el=document.activeElement;return el?.matches("textarea,input:not([type=button]):not([type=checkbox]):not([type=radio]),[contenteditable=true]")?el:null};
 function sync(){
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
   const el=editor(),normal=mq.matches&&Math.abs(vv.scale-1)<.05;
   if(!normal){document.body.classList.remove("jn-keyboard-open");return}
   if(!el)baseline=Math.max(baseline,vv.height);
   const open=!!el&&baseline-vv.height>100;
   document.body.classList.toggle("jn-keyboard-open",open);
   if(!open||!el)return;
   // Settings uses document scrolling; let the native keyboard focus adjustment settle.
   if(el.closest('#familySettingsPage[data-settings-tab="invitations"]'))return;
   const rect=el.getBoundingClientRect(),bottom=vv.offsetTop+vv.height-16;
   if(rect.bottom>bottom||rect.top<vv.offsetTop+8)el.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  });
 }
 document.addEventListener("focusin",()=>{const el=editor();if(el&&!focused)baseline=Math.max(vv.height,window.innerHeight);focused=el;sync()});
 document.addEventListener("focusout",()=>{focused=null;sync()});
 vv.addEventListener("resize",sync,{passive:true});
 window.addEventListener("orientationchange",()=>{baseline=vv.height;sync()});
})();
