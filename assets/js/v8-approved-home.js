/* Direct archived Home integration; separate stylesheet document preserves the
 * original cascade. Parent retains all authentication, APIs and route handlers. */
(()=>{
"use strict";
const here=new URL(location.href),local=["localhost","127.0.0.1","[::1]"].includes(here.hostname);
if((!local&&here.hostname!=="joyfulnest.life")||here.searchParams.get("jnv8")!=="2")return;
const $=id=>document.getElementById(id),q=s=>document.querySelector(s),dashboard=$("dashboard"),home=$("familyHomeContent");
if(!dashboard||!home)return;
const mq=matchMedia("(min-width:1200px)"),user=()=>window.currentJoyfulnestUser;
const identity=(u=user())=>u?.id&&u?.familyId&&u.role!=="guest"?JSON.stringify([u.id,u.familyId,u.role]):"";
const eligible=()=>mq.matches&&!!identity()&&!dashboard.hidden&&!home.hidden&&!$("familyHomePrivate").hidden&&$("familySettingsPage").hidden&&$("loginPage").hidden&&$("publicContent").hidden;
let frame=null,frameIdentity="",knownIdentity="",data={},scheduled=false,weekRequest=0,postRequest=0,postSignature="";
const oldBodyOverflow={};
function resetData(){knownIdentity=identity();data={validated:false,featured:null,activity:[],posts:[],events:[],mealNames:[],calendarLoaded:false};weekRequest++;postRequest++;postSignature=""}
function checkIdentity(){if(knownIdentity!==identity())resetData()}
function dispose(){if(frame){frame.remove();frame=null;document.body.style.overflow=oldBodyOverflow.value||"";}frameIdentity=""}
function safeURL(raw){try{const u=new URL(raw,location.origin);return u.origin===location.origin&&(u.pathname.startsWith("/api/")||u.pathname.startsWith("/media/family/"+encodeURIComponent(user()?.familyId)+"/"))?u.pathname+u.search:null}catch{return null}}
function text(el){return el?.textContent?.trim()||""}
function photo(img){const url=safeURL(img?.src);return url?{url,crop:window.JoyfulnestCrop?.fromUrl(img.src)||null}:null}
function capture(){
 checkIdentity();
 const u=user(),members=[...home.querySelectorAll("#familyHomeMembers .family-home-member")].map(row=>({name:text(row.querySelector(":scope>span:not(.family-home-avatar)"))||row.querySelector(".jn-member-avatar-trigger")?.getAttribute("aria-label")||text(row.querySelector("strong")),relationship:text(row.querySelector(":scope>small")),photo:photo(row.querySelector("img")),online:row.dataset.active==="true"}));
 const activePosts=data.posts?.length?data.posts:(data.activity||[]).filter(e=>e.kind==="post").slice(0,3).map(e=>({id:e.id,name:e.contributorName||"",text:e.text||"",time:e.createdAt?new Date(e.createdAt).toLocaleDateString():""}));
 const finance=$("familyHomeFinance");
 return {identity:identity(),role:u?.role,familyId:u?.familyId,name:text($("dashboardMemberName"))||u?.displayName||"",familyName:text($("familyName"))||u?.familyName||"",avatar:photo($("dashboardMemberAvatar")?.querySelector("img")),language:document.documentElement.lang,theme:localStorage.getItem("joyfulnest-theme")||"system",unread:!!q(".jn-notification-launch")?.dataset.unread,finance:!!finance&&!finance.hidden,members,featured:data.featured,coverURL:safeURL($("familyHomeFeatureArt")?.querySelector("img:not(.jn-cover-slide)")?.src),roomPhotos:[...home.querySelectorAll("#familyHomeRooms .family-space-room-art")].map(e=>photo(e.querySelector("img"))),events:data.events||[],calendarLoaded:!!data.calendarLoaded,mealNames:data.mealNames||[],posts:activePosts};
}
function sync(){
 scheduled=false;checkIdentity();
 if(!eligible()||!data.validated){dispose();return}
 if(frame&&frameIdentity!==identity())dispose();
 if(!frame){
  frameIdentity=identity();oldBodyOverflow.value=document.body.style.overflow;
  frame=document.createElement("iframe");frame.id="jn-approved-home";frame.title="Joyfulnest approved Family Home";
  frame.src="./assets/v8/approved/home.html?v=jn-v8-006-direct1";
  frame.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:40;background:transparent;visibility:hidden";
  // Same-origin owned UI; all authenticated data/actions come from this parent.
  document.body.append(frame);
 }
 try{if(frame.contentWindow.JoyfulnestApprovedRender){frame.contentWindow.JoyfulnestApprovedRender(capture());frame.style.visibility="visible";document.body.style.overflow="hidden"}}catch(e){console.error("Approved Home rendering",e);dispose()}
}
function enqueue(){if(!scheduled){scheduled=true;queueMicrotask(sync)}}
function allowed(win){return eligible()&&data.validated&&frame&&win===frame.contentWindow&&frameIdentity===identity()}
function click(s){const el=q(s);if(el&&!el.hidden&&!el.disabled){el.click();return true}return false}
function requestPosts(){
 if(!eligible()||!window.JoyfulnestAPI?.listFamilyHubPosts)return;
 const ids="posts:"+(data.activity||[]).filter(e=>e.kind==="post").map(e=>e.id+"@"+e.createdAt+"@"+(e.text||"")).join(",");
 if(ids===postSignature)return;
 postSignature=ids;data.posts=[];const seq=++postRequest,key=identity();
 window.JoyfulnestAPI.listFamilyHubPosts(undefined,AbortSignal.timeout(15000)).then(posts=>{
  if(seq!==postRequest||key!==identity()||!eligible())return;
  data.posts=posts.slice(0,3).map(p=>{
   const photo=p.photos?.[0],photoId=photo?.id||photo?.photoId,base="/api/family/hub/post-media?postId="+encodeURIComponent(p.id);
   return {id:p.id,name:p.authorName,text:p.body,time:p.createdAt?new Date(p.createdAt).toLocaleDateString():"",photo:p.memoryType==="image"||photoId?base+(photoId?"&photoId="+encodeURIComponent(photoId):""):null};
  });enqueue();
 }).catch(()=>{});
}
async function week(date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!eligible())return;
 const d=new Date(date+"T12:00:00");if(!Number.isFinite(d.getTime()))return;
 const day=()=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
 d.setDate(d.getDate()-(d.getDay()+6)%7);const from=day();d.setDate(d.getDate()+6);const to=day();
 const seq=++weekRequest,key=identity();
 try{const result=await window.JoyfulnestAPI.request("/family/rooms/calendar?from="+from+"&to="+to);if(seq!==weekRequest||key!==identity()||!eligible())return;const map=new Map((data.events||[]).filter(e=>e.date<from||e.date>to).map(e=>[e.id,e]));for(const e of result.events||[])if(e.visibility==="family"||e.visibility==="private"&&e.createdBy===user()?.id)map.set(e.id,e);data.events=[...map.values()];data.calendarLoaded=true;enqueue()}catch{}
}
window.JoyfulnestApprovedHome={
 ready(win){if(allowed(win)){enqueue();requestPosts()}},
 receiveHome(u,value){if(identity(u)!==identity()||!identity())return;checkIdentity();data.validated=true;data.featured=value?.featured||null;data.activity=value?.activity||[];enqueue();requestPosts()},
 receiveActivity(u,activity){if(identity(u)!==identity()||!identity())return;checkIdentity();data.activity=activity||[];enqueue();requestPosts()},
 receiveRooms(u,events,kitchen){if(identity(u)!==identity()||!identity())return;checkIdentity();data.events=(events||[]).filter(e=>e.visibility==="family"||e.visibility==="private"&&e.createdBy===u.id);data.calendarLoaded=!!events;const today=new Date(),date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");data.mealNames=(kitchen||[]).filter(e=>e.kind==="meal"&&e.dueDate===date).map(e=>e.title);enqueue()},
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
   case "memories":return click("#familyHomeRooms [data-open-memories]");
   case "hub":return click("#familyHomeRooms [data-open-family-hub]");
   case "hub-post":if(data.posts?.some(p=>p.id===arg)||data.activity?.some(p=>p.kind==="post"&&p.id===arg)){if(typeof window.showFamilyHub==="function"){window.showFamilyHub(arg);return true}return click("#familyHomeRooms [data-open-family-hub]")}return false;
   case "finance":return !$("familyHomeFinance").hidden&&click("#familyHomeFinance");
   case "family":return click("#familyHomeRooms [data-my-family]");
   case "calendar":case "personal":case "kitchen":return click('#familyHomeRooms [data-room-open="'+name+'"]');
   case "add-plan":return click('#homeTodayCard [data-room-create="true"]');
   case "calendar-week":week(arg);return true;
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
window.addEventListener("pagehide",dispose);
enqueue();
})();
