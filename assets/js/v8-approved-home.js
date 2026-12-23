/* Direct archived Home integration; separate stylesheet document preserves the
 * original cascade. Parent retains all authentication, APIs and route handlers. */
(()=>{
"use strict";
const here=new URL(location.href),local=["localhost","127.0.0.1","[::1]"].includes(here.hostname);
const production=here.origin==="https://joyfulnest.life";
const homeVersion=here.searchParams.get("jnv8");
if(!(production&&(homeVersion===null||homeVersion==="2"))&&
   !(local&&homeVersion==="2"))return;
const $=id=>document.getElementById(id),q=s=>document.querySelector(s),dashboard=$("dashboard"),home=$("familyHomeContent");
if(!dashboard||!home)return;
const mq=matchMedia("(min-width:1200px)"),user=()=>window.currentJoyfulnestUser;
const identity=(u=user())=>u?.id&&u?.familyId&&u.role!=="guest"?JSON.stringify([u.id,u.familyId,u.role]):"";
const eligible=()=>mq.matches&&!!identity()&&!dashboard.hidden&&!home.hidden&&!$("familyHomePrivate").hidden&&$("familySettingsPage").hidden&&$("loginPage").hidden&&$("publicContent").hidden;
let frame=null,frameIdentity="",knownIdentity="",data={},scheduled=false,weekRequest=0,postRequest=0,postSignature="",pendingWeek="",frameRequest=0,frameRefreshTimer;
const oldBodyOverflow={};
function resetData(){knownIdentity=identity();data={validated:false,featured:null,memoryFrame:null,activity:[],posts:[],notes:[],notesStatus:"loading",events:[],mealNames:[],mealStatus:"loading",calendarLoaded:false,calendarRanges:[],failedCalendarRanges:[],calendarStatus:'loading',personalTasks:[],personalLoaded:false,calendarMembers:[]};weekRequest++;postRequest++;frameRequest++;clearTimeout(frameRefreshTimer);postSignature="";pendingWeek=""}
function checkIdentity(){if(knownIdentity!==identity())resetData()}
function dispose(){if(frame){frame.remove();frame=null;document.body.style.overflow=oldBodyOverflow.value||"";}frameIdentity=""}
function safeURL(raw){try{const u=new URL(raw,location.origin);return u.origin===location.origin&&(u.pathname.startsWith("/api/")||u.pathname.startsWith("/media/family/"+encodeURIComponent(user()?.familyId)+"/"))?u.pathname+u.search:null}catch{return null}}
function text(el){return el?.textContent?.trim()||""}
function photo(img){const url=safeURL(img?.src);return url?{url,crop:window.JoyfulnestCrop?.fromUrl(img.src)||null}:null}
function capture(){
 checkIdentity();
 const u=user(),members=[...home.querySelectorAll("#familyHomeMembers .family-home-member")].map(row=>({id:row.dataset.memberId||"",name:text(row.querySelector(":scope>span:not(.family-home-avatar)"))||row.querySelector(".jn-member-avatar-trigger")?.getAttribute("aria-label")||text(row.querySelector("strong")),relationship:text(row.querySelector(":scope>small")),photo:photo(row.querySelector("img")),online:row.dataset.active==="true"}));
 const activePosts=data.posts?.length?data.posts:(data.activity||[]).filter(e=>e.kind==="post").slice(0,3).map(e=>({id:e.id,name:e.contributorName||"",text:e.text||"",time:e.createdAt?new Date(e.createdAt).toLocaleDateString():""}));
 const finance=$("familyHomeFinance");
 return {identity:identity(),role:u?.role,familyId:u?.familyId,name:text($("dashboardMemberName"))||u?.displayName||"",familyName:text($("familyName"))||u?.familyName||"",avatar:photo($("dashboardMemberAvatar")?.querySelector("img")),language:document.documentElement.lang,theme:localStorage.getItem("joyfulnest-theme")||"system",unread:!!q(".jn-notification-launch")?.dataset.unread,finance:!!finance&&!finance.hidden,members,featured:data.featured,memoryFrame:data.memoryFrame,memoryActivity:(data.activity||[]).filter(e=>e.kind==="memory"&&data.featured?.id&&e.albumId===data.featured.id&&[data.featured.coverId,...(data.featured.coverPhotoIds||[])].includes(e.id)).map(e=>({id:e.id,albumId:e.albumId,contributorId:e.contributorId,contributorName:e.contributorName,createdAt:e.createdAt})),coverURL:safeURL($("familyHomeFeatureArt")?.querySelector("img:not(.jn-cover-slide)")?.src),roomPhotos:[...home.querySelectorAll("#familyHomeRooms .family-space-room-art")].map(e=>photo(e.querySelector("img"))),events:data.events||[],calendarLoaded:!!data.calendarLoaded,calendarRanges:data.calendarRanges||[],failedCalendarRanges:data.failedCalendarRanges||[],calendarStatus:data.calendarStatus||'loading',personalTasks:data.personalTasks||[],personalLoaded:!!data.personalLoaded,calendarMembers:data.calendarMembers||[],mealNames:data.mealNames||[],mealStatus:data.mealStatus||"loading",posts:activePosts,notes:data.notes||[],notesStatus:data.notesStatus||"loading"};
}
function sync(){
 scheduled=false;checkIdentity();
 if(user()?.role==="guest")window.JNReleaseHomeStartup?.();
 if(!eligible()||!data.validated){dispose();return}
 if(frame&&frameIdentity!==identity())dispose();
 if(!frame){
  frameIdentity=identity();oldBodyOverflow.value=document.body.style.overflow;
  frame=document.createElement("iframe");frame.id="jn-approved-home";frame.title="Joyfulnest approved Family Home";
  frame.src="./assets/v8/approved/home.html?v=jn-v8-007-local1";
  frame.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:40;background:transparent;visibility:hidden";
  // Same-origin owned UI; all authenticated data/actions come from this parent.
  document.body.append(frame);
 }
 try{if(frame.contentWindow.JoyfulnestApprovedRender){frame.contentWindow.JoyfulnestApprovedRender(capture());frame.style.visibility="visible";document.body.style.overflow="hidden";window.JNReleaseHomeStartup?.()}}catch(e){console.error("Approved Home rendering",e);dispose()}
}
function enqueue(){if(!scheduled){scheduled=true;queueMicrotask(sync)}}
function allowed(win){return eligible()&&data.validated&&frame&&win===frame.contentWindow&&frameIdentity===identity()}
function click(s){const el=q(s);if(el&&!el.hidden&&!el.disabled){el.click();return true}return false}
function requestPosts(){
 if(!eligible()||!window.JoyfulnestAPI?.listFamilyHubPosts)return;
 const ids="posts:"+(data.activity||[]).filter(e=>e.kind==="post").map(e=>e.id+"@"+e.createdAt+"@"+(e.text||"")).join(",");
 if(ids===postSignature)return;
 postSignature=ids;data.posts=[];data.notes=[];data.notesStatus="loading";const seq=++postRequest,key=identity();
 window.JoyfulnestAPI.listFamilyHubPosts(undefined,AbortSignal.timeout(15000)).then(posts=>{
  if(seq!==postRequest||key!==identity()||!eligible())return;
  // Native Write a note creates a text-only Living Room post.
  data.notes=posts.filter(p=>!p.memoryId&&!p.memoryType&&!(p.photos||[]).length&&String(p.body||"").trim()).slice(0,2).map(p=>({id:p.id,name:p.authorName,text:p.body,time:p.createdAt?new Date(p.createdAt).toLocaleDateString():""}));data.notesStatus="ready";
  data.posts=posts.slice(0,3).map(p=>{
   const photo=p.photos?.[0],photoId=photo?.id||photo?.photoId,base="/api/family/hub/post-media?postId="+encodeURIComponent(p.id);
   return {id:p.id,name:p.authorName,text:p.body,time:p.createdAt?new Date(p.createdAt).toLocaleDateString():"",photo:p.memoryType==="image"||photoId?base+(photoId?"&photoId="+encodeURIComponent(photoId):""):null};
  });enqueue();
 }).catch(()=>{if(seq===postRequest&&key===identity()){data.notesStatus="unavailable";enqueue()}});
}
const calendarDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
function validDay(date){if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;const d=new Date(date+"T12:00:00");return Number.isFinite(d.getTime())&&calendarDay(d)===date}
const visibleEvent=(e,u=user())=>e?.visibility==="family"||e?.visibility==="private"&&e.createdBy===u?.id;
function weekBounds(date){const d=new Date(date+"T12:00:00");d.setDate(d.getDate()-(d.getDay()+6)%7);const from=calendarDay(d);d.setDate(d.getDate()+6);return [from,calendarDay(d)]}
function coveredWeek([from,to]){const d=new Date(from+"T12:00:00");for(let i=0;i<7;i++){const day=calendarDay(d);if(!(data.calendarRanges||[]).some(([a,b])=>day>=a&&day<=b))return false;d.setDate(d.getDate()+1)}return true}
async function week(date,retry=false){
 if(!validDay(date)||!eligible())return;
 const bounds=weekBounds(date),[from,to]=bounds,keyRange=from+":"+to;
 if(coveredWeek(bounds)||pendingWeek===keyRange||(!retry&&(data.failedCalendarRanges||[]).some(([a,b])=>a===from&&b===to)))return;
 pendingWeek=keyRange;const seq=++weekRequest,key=identity();
 try{
  const result=await window.JoyfulnestAPI.request("/family/rooms/calendar?from="+from+"&to="+to);
  if(seq!==weekRequest||key!==identity()||!eligible())return;
  if(!Array.isArray(result?.events))throw new Error("Calendar response unavailable");
  const map=new Map((data.events||[]).filter(e=>e.date<from||e.date>to).map(e=>[e.id,e]));
  for(const e of result.events)if(visibleEvent(e)&&validDay(e.date)&&e.date>=from&&e.date<=to)map.set(e.id,e);
  data.events=[...map.values()];data.calendarRanges=[...(data.calendarRanges||[]),bounds];
  data.failedCalendarRanges=(data.failedCalendarRanges||[]).filter(([a,b])=>a!==from||b!==to);
  if(Array.isArray(result.members))data.calendarMembers=result.members;
  enqueue();
 }catch{
  if(seq!==weekRequest||key!==identity()||!eligible())return;
  data.failedCalendarRanges=[...(data.failedCalendarRanges||[]).filter(([a,b])=>a!==from||b!==to),bounds];enqueue();
 }finally{if(seq===weekRequest)pendingWeek=""}
}
function normalizeMemoryFrame(raw){
 if(!raw||raw.version!==2||!validDay(raw.day)||!Array.isArray(raw.slides))return null;
 const slides=[...new Map(raw.slides.filter(p=>p&&typeof p.id==="string"&&p.id.length>0&&p.id.length<=160&&typeof p.albumId==="string"&&p.albumId.length>0&&p.albumId.length<=160).map(p=>[p.id,p])).values()].slice(0,8);
 return {version:2,day:raw.day,slides};
}
async function refreshMemoryFrame(){
 if(!eligible()||!data.validated||!window.JoyfulnestAPI?.getMemoryFrame)return;
 const seq=++frameRequest,key=identity(),day=calendarDay(new Date()),hadFrame=data.memoryFrame?.version===2;
 try{
  const result=await window.JoyfulnestAPI.getMemoryFrame(day);
  if(seq!==frameRequest||key!==identity()||!eligible())return;
  data.memoryFrame=normalizeMemoryFrame(result?.memoryFrame)||(hadFrame?{version:2,day,slides:[]}:null);enqueue();
 }catch{if(seq===frameRequest&&key===identity()&&hadFrame){data.memoryFrame={version:2,day,slides:[]};enqueue()}}
}
function invalidateMemoryFrame(){
 if(!eligible()||!data.validated||data.memoryFrame?.version!==2)return;
 // An existing photo might have been removed or moderated; do not keep
 // displaying its previously decoded image while the authorized slate refreshes.
 frameRequest++;data.memoryFrame={version:2,day:calendarDay(new Date()),slides:[]};enqueue();
 clearTimeout(frameRefreshTimer);frameRefreshTimer=setTimeout(refreshMemoryFrame,450);
}
window.JoyfulnestApprovedHome={
 ready(win){if(allowed(win)){enqueue();requestPosts()}},
 receiveHome(u,value){if(identity(u)!==identity()||!identity())return;checkIdentity();data.validated=true;frameRequest++;clearTimeout(frameRefreshTimer);data.featured=value?.featured||null;data.memoryFrame=normalizeMemoryFrame(value?.memoryFrame);data.activity=value?.activity||[];enqueue();requestPosts()},
 receiveActivity(u,activity){if(identity(u)!==identity()||!identity())return;checkIdentity();data.activity=activity||[];enqueue();requestPosts()},
 receiveRooms(u,events,kitchen,personal,calendarRange,members){
  if(identity(u)!==identity()||!identity())return;checkIdentity();
  // A fresh native snapshot invalidates any earlier async week request or cache.
  ++weekRequest;pendingWeek="";
  data.events=(events||[]).filter(e=>visibleEvent(e,u));data.calendarLoaded=Array.isArray(events);
  data.calendarStatus=data.calendarLoaded?"ready":"unavailable";
  data.calendarRanges=data.calendarLoaded&&Array.isArray(calendarRange)&&calendarRange.length===2&&calendarRange.every(validDay)?[calendarRange]:[];
  data.failedCalendarRanges=[];
  data.calendarMembers=Array.isArray(members)?members:[];
  data.personalLoaded=Array.isArray(personal);
  data.personalTasks=(personal||[]).filter(e=>e.room==="personal"&&e.createdBy===u.id&&e.kind==="task"&&!e.completed&&validDay(e.dueDate)).map(({id,title,dueDate})=>({id,title,dueDate}));
  const today=calendarDay(new Date());data.mealStatus=Array.isArray(kitchen)?"ready":"unavailable";data.mealNames=(kitchen||[]).filter(e=>e.kind==="meal"&&e.dueDate===today).map(e=>e.title);enqueue();
 },
 action(win,name,arg){
  if(!allowed(win))return false;
  switch(name){
   case "language":return ["my","en"].includes(arg)&&click('#jnHomeHeaderGroup [data-language="'+arg+'"]');
   case "theme":if(["light","system","dark"].includes(arg)){window.JoyfulnestGuestTheme?.(arg);enqueue();return true}return false;
   case "family-selector":return click("#jnHomeHeaderGroup .jn-family-switcher");
   case "notifications":{const ok=click("#jnHomeHeaderGroup .jn-notification-launch");const panel=q("body>.jn-notification-inbox:not([hidden])");if(panel){panel.style.left="auto";panel.style.right="34px";panel.style.top="80px"}return ok}
   case "dismiss-notifications":{const bell=q("#jnHomeHeaderGroup .jn-notification-launch");if(bell?.getAttribute("aria-expanded")==="true")bell.click();return true}
   case "profile":return click("#openMyProfile");
   case "settings":return click("#openFamilySettings");
   case "logout":return click("#logoutButton");
   case "feature":return click("#familyHomeFeatureOpen");
   case "frame-album":{const slide=data.memoryFrame?.slides.find(p=>p.id===arg);if(!slide||typeof window.showMemories!=="function")return false;window.showMemories({albumId:slide.albumId});return true}
   case "memory-refresh":refreshMemoryFrame();return true;
   case "memories":return click("#familyHomeRooms [data-open-memories]");
   case "hub":return click("#familyHomeRooms [data-open-family-hub]");
   case "note-create":return click("#homeAddNote");
   case "shopping":if(!window.JoyfulnestRooms?.open)return false;window.JoyfulnestRooms.open("kitchen",{section:"grocery"});return true;
   case "family-tasks":if(!window.JoyfulnestRooms?.open)return false;window.JoyfulnestRooms.open("calendar",{filter:"task"});return true;
   case "hub-post":if(data.posts?.some(p=>p.id===arg)||data.notes?.some(p=>p.id===arg)||data.activity?.some(p=>p.kind==="post"&&p.id===arg)){if(typeof window.showFamilyHub==="function"){window.showFamilyHub(arg);return true}return click("#familyHomeRooms [data-open-family-hub]")}return false;
   case "finance":return !$("familyHomeFinance").hidden&&click("#familyHomeFinance");
   case "family":return click("#familyHomeRooms [data-my-family]");
   case "calendar":case "personal":case "kitchen":return click('#familyHomeRooms [data-room-open="'+name+'"]');
   case "calendar-date":case "add-plan":
    if(!validDay(arg)||!window.JoyfulnestRooms?.open)return false;
    window.JoyfulnestRooms.open("calendar",{date:arg,expand:true,create:name==="add-plan"});return true;
   case "calendar-week":if(!validDay(arg))return false;week(arg);return true;
   case "calendar-week-retry":if(!validDay(arg))return false;week(arg,true);return true;
   case "calendar-refresh":window.JoyfulnestRooms?.loadHub();return true;
   default:return false;
  }
 }
};
const obs=new MutationObserver(()=>{
 enqueue();
});
for(const el of [dashboard,home,$("familyHomePrivate"),$("familySettingsPage"),$("loginPage"),$("publicContent")])if(el)obs.observe(el,{attributes:true,attributeFilter:["hidden"]});
const dataObs=new MutationObserver(enqueue);
for(const el of [$("familyHomeMembers"),$("familyHomeFeatureArt"),$("familyHomeRooms"),$("familyName"),$("dashboardMemberName"),$("dashboardMemberAvatar"),$("familyHomeFinance")])if(el)dataObs.observe(el,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["hidden","data-active","src"]});
obs.observe(document.documentElement,{attributes:true,attributeFilter:["lang","data-theme"]});
const header=$("jnHomeHeaderGroup");if(header)dataObs.observe(header,{childList:true,subtree:true,attributes:true,attributeFilter:["data-unread"]});
mq.addEventListener("change",enqueue);
window.addEventListener("jn-session-change",()=>{dispose();resetData();enqueue()});
window.addEventListener("jn-session-expired",()=>{dispose();resetData();enqueue()});
window.addEventListener("jn-live-room",e=>{if(e.detail==="memories"||e.detail==="all")invalidateMemoryFrame()});
window.addEventListener("pagehide",()=>{clearTimeout(frameRefreshTimer);frameRequest++;dispose()});
enqueue();
})();
