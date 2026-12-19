/* JN-V8-002 — local integration pilot; real production views and handlers, no new data layer. */
(()=>{
"use strict";
const localHost=["localhost","127.0.0.1","[::1]"].includes(location.hostname);
const productionHost=location.hostname==="joyfulnest.life";
if((!localHost&&!productionHost)||new URLSearchParams(location.search).get("jnv8")!=="1")return;
const root=document.documentElement, $=id=>document.getElementById(id);
const dashboard=$("dashboard"),home=$("familyHomeContent"),native=$("familyMobileNav");
if(!dashboard||!home||!native||$("jn-v8-dock"))return;
const mq=matchMedia("(max-width:760px), (pointer:coarse) and (max-width:900px)");
const t=(en,my)=>root.lang==="my"?my:en;
const icons={home:'<path d="M3 10.5 12 3.8l9 6.7M5.3 9.1v7.2c0 2 3.1 3.7 6.7 3.7s6.7-1.7 6.7-3.7V9.1"/><circle cx="9.7" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.3" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><path d="M7.9 15.8c.3-1.2 1.1-1.9 2.1-1.9.9 0 1.6.5 2 1.1.4-.6 1.1-1.1 2-1.1 1 0 1.8.7 2.1 1.9"/>',memories:'<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/><path d="M16.5 9.2c0 1.5.8 2.3 2.3 2.3-1.5 0-2.3.8-2.3 2.3 0-1.5-.8-2.3-2.3-2.3 1.5 0 2.3-.8 2.3-2.3Z" fill="currentColor" stroke="none"/>',rooms:'<path d="M3 20h18M4.4 20V9.4a3.8 3.8 0 0 1 7.6 0V20m0-10.6a3.8 3.8 0 1 1 7.6 0V20"/><circle cx="9.8" cy="14.4" r=".85" fill="currentColor" stroke="none"/><circle cx="17.4" cy="14.4" r=".85" fill="currentColor" stroke="none"/>',notifications:'<path d="M5.3 17.4h13.4l-1.8-2.9V9.9a4.9 4.9 0 0 0-9.8 0v4.6l-1.8 2.9ZM10.1 20.5c.9.7 2.9.7 3.8 0M4.7 5.7a7.8 7.8 0 0 0-1.3 4.2m15.9-4.2a7.8 7.8 0 0 1 1.3 4.2"/><circle cx="12" cy="3.7" r=".75" fill="currentColor" stroke="none"/>',living:'<path d="M5.6 12V9.4A3.4 3.4 0 0 1 9 6h6a3.4 3.4 0 0 1 3.4 3.4V12M3.2 12.5a2 2 0 0 1 4 0v2.3h9.6v-2.3a2 2 0 0 1 4 0v5.2H3.2v-5.2ZM6 17.7v2m12-2v2"/><path d="M10.2 11.3 12 9.5l1.8 1.8L12 13Z" stroke-width="1.1"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',kitchen:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',finance:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18m-6 5h3"/>',private:'<path d="M5 20V9.5a7 7 0 0 1 14 0V20M3 20h18M10 13v-1.5a2 2 0 0 1 4 0V13"/><rect x="9" y="13" width="6" height="4.5" rx="1.2"/><circle cx="12" cy="15.2" r=".6" fill="currentColor" stroke="none"/>'};
icons.addMemo='<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1M16.4 9.5v5m-2.5-2.5h5"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/>';

const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>';
const labels={home:["Home","ပင်မ"],memories:["Memories","အမှတ်တရများ"],rooms:["Rooms","အခန်းများ"],notifications:["Notifications","အသိပေးချက်များ"],add:["New album","အယ်လ်ဘမ်အသစ်"],view:["View memories","အမှတ်တရများကြည့်ရန်"],living:["Living Room","ဧည့်ခန်း"],private:["Private Room","ကိုယ်ပိုင်အခန်း"]};
const visible=id=>!!$(id)&&!$(id).hidden;
const member=()=>!!window.currentJoyfulnestUser&&window.currentJoyfulnestUser.role!=="guest";
const homeVisible=()=>member()&&visible("dashboard")&&visible("familyHomeContent")&&!visible("familySettingsPage")&&!visible("loginPage")&&!visible("publicContent");
const notification=()=>document.querySelector(".dashboard-top-controls .jn-notification-launch");
const nativeButton=k=>native.querySelector('button[data-destination="'+k+'"]');
function currentPage(){
 if(visible("memoriesPage"))return "memories";
 if(visible("familyHubPage")||visible("familyRoomPage"))return "rooms";
 if(visible("dashboard")&&!visible("familySettingsPage"))return "home";
 return ""; // Settings and Finance are accessible from their existing controls, not falsely marked Home.
}
function routeNative(key){const b=nativeButton(key);if(b&&!b.hidden&&!b.disabled){b.click();return true;}return false;}
function canLeaveSettings(){
 if(!visible("familySettingsPage"))return true;
 // Let existing navigation enforce dirty-form confirmation; never bypass it.
 if(!routeNative("home"))return false;
 return !visible("familySettingsPage");
}
const make=(tag,cls)=>{const el=document.createElement(tag);if(cls)el.className=cls;return el;};
const dock=make("nav","jn-v8-dock");dock.id="jn-v8-dock";dock.hidden=true;
const actions=make("div","jn-v8-actions");actions.id="jn-v8-actions";actions.hidden=true;
const bar=make("div","jn-v8-bar");dock.append(actions,bar);document.body.append(dock);
let opened="",moreOpen=false,queued=false,identity="";
function button(key,art,action,text=false){
 const b=make("button");b.type="button";b.dataset.key=key;b.innerHTML=icon(art);
 if(text)b.append(make("span","jn-v8-action-text"));
 b.addEventListener("click",action);return b;
}
const groups={memories:[["add","addMemo",()=>{if(canLeaveSettings())$("homeAddMemory")?.click();}],["view","memories",()=>routeNative("memories")]],rooms:[["living","living",()=>routeNative("family")],["private","private",()=>{if(canLeaveSettings()&&member())window.JoyfulnestRooms?.open("personal");}]]};
function closeGroup(){opened="";actions.hidden=true;actions.replaceChildren();syncDock();}
function toggle(key){
 if(opened===key){closeGroup();return;}
 opened=key;actions.replaceChildren();
 for(const [k,art,fn] of groups[key])actions.append(button(k,art,()=>{closeGroup();if(member())fn();},true));
 actions.hidden=false;syncDock();
}
for(const k of ["home","memories","rooms","notifications"]){
 const b=button(k,k,()=>{if(!member())return;if(groups[k]){toggle(k);return;}closeGroup();if(k==="home")routeNative("home");else notification()?.click();syncDock();});
 if(groups[k])b.setAttribute("aria-controls",actions.id);
 if(k==="notifications")b.addEventListener("pointerdown",e=>{if(notification()?.getAttribute("aria-expanded")==="true")e.stopPropagation();});
 bar.append(b);
}
function syncDock(){
 const bell=notification();
 const isActive=mq.matches&&member()&&!native.hidden&&!!bell;
 root.toggleAttribute("data-jn-v8-mobile",isActive);
 dock.hidden=!isActive;
 if(!isActive){opened="";actions.hidden=true;actions.replaceChildren();return;}
 dock.setAttribute("aria-label",t("Mobile navigation","မိုဘိုင်း လမ်းညွှန်"));
 const selected=opened||(bell.getAttribute("aria-expanded")==="true"?"notifications":currentPage());
 for(const b of bar.children){
  const k=b.dataset.key;const name=t(...labels[k]);b.setAttribute("aria-label",name);b.title=name;
  b.dataset.selected=String(k===selected);
  if(k===currentPage())b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");
  if(groups[k])b.setAttribute("aria-expanded",String(opened===k));
  if(k==="notifications"){b.dataset.unread=String(!!bell.dataset.unread);b.setAttribute("aria-expanded",bell.getAttribute("aria-expanded")||"false");}
 }
 for(const b of actions.children){const name=t(...labels[b.dataset.key]);b.querySelector("span").textContent=name;b.setAttribute("aria-label",name);}
}
document.addEventListener("click",e=>{if(opened&&!dock.contains(e.target))closeGroup();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&opened){const key=opened;closeGroup();bar.querySelector('[data-key="'+key+'"]')?.focus();}});
const clock=make("div","jn-v8-clock");clock.hidden=true;
clock.innerHTML='<div class="jn-v8-clock-scene"><svg viewBox="0 0 320 238" preserveAspectRatio="none" aria-hidden="true"><path class="jn-v8-mountain-far" d="M0 176 L45 142 L67 156 L105 122 L153 169 L190 144 L222 164 L271 126 L320 159 V238 H0Z"/><path class="jn-v8-mountain-middle" d="M0 187 L38 168 L78 183 L127 151 L176 183 L216 163 L257 185 L292 155 L320 177 V238 H0Z"/><path class="jn-v8-mountain-near" d="M0 209 Q55 175 108 203 T213 200 T320 190 V238 H0Z"/></svg><span class="jn-v8-orb" aria-hidden="true"></span><time></time></div><small></small>';
const greeting=dashboard.querySelector(".dashboard-heading");
if(greeting)greeting.append(clock);
function updateClock(){
 if(!homeVisible())return;
 const now=new Date(),hour=now.getHours();clock.dataset.night=String(hour<6||hour>=18);
 const time=clock.querySelector("time");time.dateTime=now.toISOString();
 time.textContent=new Intl.DateTimeFormat(root.lang==="my"?"my-MM":"en-GB",{hour:"numeric",minute:"2-digit",hour12:false}).format(now);
 clock.querySelector("small").textContent=t("Local time","ဒေသစံတော်ချိန်");
}
const timer=setInterval(()=>{if(!document.hidden&&!clock.hidden)updateClock();},30000);
window.addEventListener("pagehide",()=>clearInterval(timer),{once:true});
const toggleMore=make("button","jn-v8-more");toggleMore.type="button";toggleMore.hidden=true;
toggleMore.innerHTML=icon("rooms")+'<span></span><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
toggleMore.setAttribute("aria-controls","familyHomeRooms");home.append(toggleMore);
function syncMore(){
 root.toggleAttribute("data-jn-v8-more",moreOpen);toggleMore.setAttribute("aria-expanded",String(moreOpen));
 toggleMore.querySelector("span").textContent=moreOpen?t("Fewer spaces","နေရာများ ပိတ်ရန်"):t("More spaces","အခြားနေရာများ");
}
toggleMore.addEventListener("click",()=>{moreOpen=!moreOpen;syncMore();if(moreOpen)$("familyHomeRooms")?.scrollIntoView({block:"nearest",behavior:"auto"});});
const meal=$("homeTonightMeal")?.closest(".family-home-panel");
const members=$("familyHomeMembers")?.closest(".family-home-panel");
const upcoming=$("homeUpcomingEvents")?.closest(".family-home-panel");
const feed=$("familyHomeFeed")?.parentElement;
meal?.classList.add("jn-v8-meal");members?.classList.add("jn-v8-members");upcoming?.classList.add("jn-v8-upcoming");feed?.classList.add("jn-v8-feed");
function sync(){
 queued=false;
 const u=window.currentJoyfulnestUser;
 const key=u?u.familyId+":"+u.id+":"+u.role:"";
 if(key!==identity){identity=key;moreOpen=false;opened="";actions.hidden=true;actions.replaceChildren();}
 const active=mq.matches&&homeVisible();
 root.toggleAttribute("data-jn-v8-home",active);
 clock.hidden=!active;toggleMore.hidden=!active;
 if(active){updateClock();syncMore();}else{root.removeAttribute("data-jn-v8-more");}
 syncDock();
}
function enqueue(){if(!queued){queued=true;queueMicrotask(sync);}}
const obs=new MutationObserver(enqueue);
for(const id of ["dashboard","familyHomeContent","familySettingsPage","familyHubPage","familyRoomPage","memoriesPage","familyFinancePage","loginPage","publicContent","familyMobileNav"]){const el=$(id);if(el)obs.observe(el,{attributes:true,attributeFilter:["hidden"]});}
obs.observe(root,{attributes:true,attributeFilter:["lang","data-theme"]});
const host=document.querySelector(".dashboard-top-controls");if(host)obs.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:["data-unread","aria-expanded"]});
window.addEventListener("jn-session-change",enqueue);window.addEventListener("jn-session-expired",enqueue);mq.addEventListener("change",enqueue);
const resize=typeof ResizeObserver==="function"?new ResizeObserver(()=>{if(!dock.hidden)root.style.setProperty("--jn-v8-dock-height",Math.ceil(dock.getBoundingClientRect().height)+"px");}):null;
resize?.observe(dock);
sync();
})();
