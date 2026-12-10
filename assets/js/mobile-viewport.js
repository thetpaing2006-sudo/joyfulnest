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
  const observer=new MutationObserver(update);
  pages.forEach(p=>observer.observe(p,{attributes:true,attributeFilter:["hidden"]}));
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();