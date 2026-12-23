/* JN-V8-008A.2 — exact approved layout source + native Family Hub controls.
 * Local and production opt-in. No API calls, persistence, backend changes or mock posts. */
(()=>{
"use strict";
const url=new URL(location.href);
const production=url.origin==="https://joyfulnest.life";
const local=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
const version=url.searchParams.get("jnv8");
const living=url.searchParams.get("jnliving");
if(!(production&&(version===null||version==="2")&&(living===null||living==="1"))&&
   !(local&&version==="2"&&living==="1"))return;
const page=document.getElementById("familyHubPage");
const layout=page?.querySelector(".hub-layout");
const column=layout?.querySelector(".hub-feed-column");
const back=document.getElementById("backToDashboard");
const feed=document.getElementById("hubFeed");
if(!page||!layout||!column||!feed||!back||!Element.prototype.attachShadow)return;
const root=document.documentElement,mq=matchMedia("(min-width:1200px)");
const ownScript=new URL(document.currentScript.src);
const asset=file=>new URL("../v8/approved/"+file,ownScript).href;
const css=document.createElement("link");
css.rel="stylesheet";css.href=new URL("../css/v8-approved-living-room.css",ownScript).href;
const parentCSSReady=new Promise((resolve,reject)=>{css.onload=resolve;css.onerror=reject});
// Avoid a rejected promise when the local route is never entered.
parentCSSReady.catch(()=>{});document.head.append(css);
const current=()=>window.currentJoyfulnestUser;
const identity=()=>{const u=current();return u?.id&&(u.familyId||u.family_id)&&u.role&&u.role!=="guest"?JSON.stringify([u.id,u.familyId||u.family_id,u.role]):""};
const visible=id=>{const el=document.getElementById(id);return !!el&&!el.hidden};
const eligible=()=>mq.matches&&!!identity()&&!page.hidden&&!visible("loginPage")&&!visible("publicContent")&&!visible("dashboard")&&!visible("memoriesPage")&&!visible("familyFinancePage")&&!visible("familyRoomPage");
let instance=null,queued=false,blocked=false;
function restore(){
 const old=instance;instance=null;
 if(old?.marker?.isConnected)old.marker.replaceWith(column);
 else if(old?.host.contains(column))layout.append(column);
 old?.host.remove();
 page.removeAttribute("data-jn-approved-living");
}
function enqueue(){if(!queued){queued=true;queueMicrotask(sync)}}
function update(view){
 const my=root.lang==="my",t=(en,mm)=>my?mm:en;
 view.host.dataset.theme=root.dataset.theme==="dark"?"dark":"light";
 view.host.lang=my?"my":"en";
 view.shadow.getElementById("feed").lang=my?"my":"en";
 view.shadow.querySelector("#jn-context-back span").textContent=t("Family Home","မိသားစု ပင်မစာမျက်နှာ");
 view.shadow.getElementById("jn-context-back").lang=my?"my":"en";
 view.shadow.getElementById("feed-title").textContent=t("Living Room","ဧည့်ခန်း");
 view.shadow.querySelector(".eyebrow").textContent=t("THE LIVING ROOM","ဧည့်ခန်း");
 // The real feed can include guest-shared posts; each native card retains its audience label.
 view.shadow.querySelector(".privacy-note span:last-child").textContent=t("Family space","မိသားစုနေရာ");
 const context=view.shadow.querySelector(".jn721-context");
 context.setAttribute("aria-label",t("Family context","မိသားစုအကြောင်း"));
 context.querySelector("h3").textContent=t("A place to be together","အတူတူရှိနေတဲ့ နေရာ");
 context.querySelector(".jn721-family").textContent=current()?.familyName||t("Our Family","တို့မိသားစု");
 context.querySelector(".jn721-note").textContent=t("Share everyday moments with your family.","နေ့စဉ်အကြောင်းအရာလေးတွေ မိသားစုနဲ့ မျှဝေပါ။");
}
function create(){
 const host=document.createElement("div");host.id="jn-approved-living-room";host.hidden=true;
 const shadow=host.attachShadow({mode:"open"});
 // Source cascade is isolated; original native feed/composer are slotted, not cloned.
 const files=["styles.css","v720-navigation.css","v721-living-room.css","living-room-bindings.css"];
 const promises=files.map(file=>{
  const link=document.createElement("link");link.rel="stylesheet";link.href=asset(file);
  const loaded=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=reject});
  shadow.append(link);return loaded;
 });
 const shell=document.createElement("div");shell.className="home-shell jn-v7-feed-view";
 // Layout/markup from archived V7.20 contextual back + V7.21 editorial stream.
 shell.innerHTML=`<section id="feed" class="feed-panel" aria-labelledby="feed-title">
 <button id="jn-context-back" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"></path></svg><span></span></button>
 <div class="section-head"><div><p class="eyebrow"></p><h2 id="feed-title"></h2></div><span class="privacy-note"><span class="privacy-dot"></span><span></span></span></div>
 <div class="jn721-layout"><div class="jn721-stream"><slot></slot></div><aside class="jn721-context"><img alt="" loading="lazy"><h3></h3><p class="jn721-family"></p><p class="jn721-note"></p></aside></div>
 </section>`;
 shell.querySelector(".jn721-context img").src=asset("../rooms/living-room.webp");
 shadow.append(shell);
 const view={host,shadow,key:identity(),marker:null,ready:false};
 instance=view;layout.append(host);
 shadow.getElementById("jn-context-back").addEventListener("click",()=>{
  if(instance===view&&view.ready&&eligible()&&view.key===identity())back.click();
 });
 update(view);
 Promise.all([parentCSSReady,...promises]).then(()=>{
  if(instance!==view||!eligible()||view.key!==identity()||blocked){if(instance===view)restore();return}
  const marker=document.createComment("jn-v8-008-native-feed-origin");
  column.before(marker);view.marker=marker;
  host.append(column);view.ready=true;
  page.setAttribute("data-jn-approved-living","");
  host.hidden=false;update(view);
 }).catch(()=>{if(instance===view){restore();blocked=true;console.warn("Approved Living Room stylesheet unavailable; native view retained.");}});
}
function sync(){
 queued=false;
 if(page.hidden){blocked=false;restore();return}
 if(!eligible()||blocked){restore();return}
 if(instance&&instance.key!==identity()){restore();blocked=true;return}
 if(!instance)create();else update(instance);
}
const observer=new MutationObserver(enqueue);
for(const id of ["familyHubPage","publicContent","loginPage","dashboard","memoriesPage","familyFinancePage","familyRoomPage"]){
 const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:["hidden"]});
}
observer.observe(root,{attributes:true,attributeFilter:["lang","data-theme"]});
mq.addEventListener("change",enqueue);
// Do not carry an active approved shell across an identity or session boundary.
// Native app owns feed invalidation; re-enter the room to mount a fresh shell.
for(const event of ["jn-session-change","jn-session-expired"])window.addEventListener(event,()=>{blocked=!page.hidden;restore();enqueue()});
window.addEventListener("pagehide",restore);
window.addEventListener("pageshow",enqueue);
sync();
})();
