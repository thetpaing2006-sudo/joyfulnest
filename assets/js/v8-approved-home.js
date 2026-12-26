/* Direct archived Home integration; separate stylesheet document preserves the
 * original cascade. Parent retains all authentication, APIs and route handlers. */
(()=>{
"use strict";
const here=new URL(location.href),local=["localhost","127.0.0.1","[::1]"].includes(here.hostname);
const production=here.origin==="https://joyfulnest.life";
const homeVersion=here.searchParams.get("jnv8");
if(!(production||local)||homeVersion==="1"||homeVersion==="0")return;
const $=id=>document.getElementById(id),q=s=>document.querySelector(s),dashboard=$("dashboard"),home=$("familyHomeContent");
if(!dashboard||!home)return;
const mq=matchMedia("(min-width:1200px)"),user=()=>window.currentJoyfulnestUser;
const identity=(u=user())=>u?.id&&u?.familyId&&u.role!=="guest"?JSON.stringify([u.id,u.familyId,u.role]):"";
const eligible=()=>!!identity()&&!dashboard.hidden&&!home.hidden&&!$("familyHomePrivate").hidden&&$("familySettingsPage").hidden&&$("loginPage").hidden&&$("publicContent").hidden;
let frame=null,frameIdentity="",knownIdentity="",frameVisible=false,data={},scheduled=false,weekRequest=0,postRequest=0,wbRequest=0,wbInFlight=false,lastRoomAllAt=0,weatherRequest=0,weatherFetchedAt=0,postSignature="",pendingWeek="",frameRequest=0,frameRefreshTimer;
const oldBodyOverflow={};
function resetData(){knownIdentity=identity();data={validated:false,featured:null,memoryFrame:null,activity:[],posts:[],postsStatus:"loading",notes:[],notesStatus:"loading",whiteboard:[],whiteboardStatus:"loading",weather:null,weatherStatus:"idle",weatherKey:"",weatherLocation:null,events:[],mealNames:[],mealStatus:"loading",calendarLoaded:false,calendarRanges:[],failedCalendarRanges:[],calendarStatus:'loading',personalTasks:[],personalLoaded:false,calendarMembers:[]};weekRequest++;postRequest++;wbRequest++;wbInFlight=false;lastRoomAllAt=0;weatherRequest++;weatherFetchedAt=0;frameRequest++;clearTimeout(frameRefreshTimer);postSignature="";pendingWeek=""}
function checkIdentity(){if(knownIdentity!==identity())resetData()}
function park(){
 clearTimeout(frameRefreshTimer);
 if(!frame){if(document.body.style.overflow==="hidden")document.body.style.overflow="";return;}
 if(frameIdentity!==identity()||!identity()||user()?.role==="guest"){dispose();return;}
 frameVisible=false;
 frame.style.opacity="0";
 frame.style.pointerEvents="none";
 frame.style.visibility="hidden";
 document.body.style.overflow="";
}
function dispose(){
 if(frame){frame.remove();frame=null;}
 frameVisible=false;
 frameIdentity="";
 document.body.style.overflow="";
 document.documentElement.removeAttribute("data-jn-home-ready");
}
function safeURL(raw){try{const u=new URL(raw,location.origin);return u.origin===location.origin&&(u.pathname.startsWith("/api/")||u.pathname.startsWith("/media/family/"+encodeURIComponent(user()?.familyId)+"/"))?u.pathname+u.search:null}catch{return null}}
function text(el){return el?.textContent?.trim()||""}
function photo(img){const url=safeURL(img?.src);return url?{url,crop:window.JoyfulnestCrop?.fromUrl(img.src)||null}:null}
function capture(){
 checkIdentity();
 const u=user(),members=[...home.querySelectorAll("#familyHomeMembers .family-home-member")].map(row=>({id:row.dataset.memberId||"",name:text(row.querySelector(":scope>span:not(.family-home-avatar)"))||row.querySelector(".jn-member-avatar-trigger")?.getAttribute("aria-label")||text(row.querySelector("strong")),relationship:text(row.querySelector(":scope>small")),photo:photo(row.querySelector("img")),online:row.dataset.active==="true"}));
 const activePosts=data.posts?.length?data.posts:(data.activity||[]).filter(e=>e.kind==="post").slice(0,3).map(e=>({id:e.id,name:e.contributorName||"",text:e.text||"",time:e.createdAt?new Date(e.createdAt).toLocaleDateString():""}));
 const finance=$("familyHomeFinance");
 let savedTheme="system";
 try{savedTheme=localStorage.getItem("joyfulnest-theme")||"system";}catch{}
 const syncedTheme=savedTheme==="dark"?"dark":savedTheme==="light"?"light":"system";
 return {identity:identity(),userId:u?.id||"",role:u?.role,familyId:u?.familyId,name:text($("dashboardMemberName"))||u?.displayName||"",familyName:text($("familyName"))||u?.familyName||"",avatar:photo($("dashboardMemberAvatar")?.querySelector("img")),language:document.documentElement.lang,theme:syncedTheme,unread:!!q(".jn-notification-launch")?.dataset.unread,finance:!!finance&&!finance.hidden,members,featured:data.featured,memoryFrame:data.memoryFrame,memoryActivity:(data.activity||[]).filter(e=>e.kind==="memory"&&data.featured?.id&&e.albumId===data.featured.id&&[data.featured.coverId,...(data.featured.coverPhotoIds||[])].includes(e.id)).map(e=>({id:e.id,albumId:e.albumId,contributorId:e.contributorId,contributorName:e.contributorName,createdAt:e.createdAt})),coverURL:safeURL($("familyHomeFeatureArt")?.querySelector("img:not(.jn-cover-slide)")?.src),roomPhotos:[...home.querySelectorAll("#familyHomeRooms .family-space-room-art")].map(e=>photo(e.querySelector("img"))),events:data.events||[],calendarLoaded:!!data.calendarLoaded,calendarRanges:data.calendarRanges||[],failedCalendarRanges:data.failedCalendarRanges||[],calendarStatus:data.calendarStatus||'loading',personalTasks:data.personalTasks||[],personalLoaded:!!data.personalLoaded,calendarMembers:data.calendarMembers||[],mealNames:data.mealNames||[],mealStatus:data.mealStatus||"loading",posts:activePosts,postsStatus:data.postsStatus||"loading",notes:data.notes||[],notesStatus:data.notesStatus||"loading",whiteboard:data.whiteboard||[],whiteboardStatus:data.whiteboardStatus||"loading",weather:data.weather||null,weatherStatus:data.weatherStatus||"idle",weatherLocation:data.weatherLocation||null};
}
function sync(){
 scheduled=false;checkIdentity();
 const curIdentity=identity();
 if(!curIdentity||user()?.role==="guest"){
  dispose();
  if(user()?.role==="guest")document.documentElement.dataset.jnRole="guest";
  window.JNReleaseHomeStartup?.();
  return;
 }
 document.documentElement.setAttribute("data-jn-approved-home","1");
 document.documentElement.setAttribute("data-jn-v8-active","");
 document.documentElement.dataset.jnRole=user()?.role||"";
 if(!eligible()||!data.validated){
  if(frame&&frameIdentity===curIdentity&&data.validated&&user()?.role!=="guest")park();
  else dispose();
  document.body.style.overflow="";
  return;
 }
 if(frame&&frameIdentity!==curIdentity)dispose();
 if(!frame){
  document.documentElement.removeAttribute("data-jn-home-ready");
  frameIdentity=curIdentity;
  if(document.body.style.overflow!=="hidden")oldBodyOverflow.value=document.body.style.overflow;
  frame=document.createElement("iframe");frame.id="jn-approved-home";frame.title="Joyfulnest approved Family Home";
  frame.src="./assets/v8/approved/home.html?v=jn-v8-prod-7";
  frame.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:40;background:transparent;visibility:hidden;opacity:0;pointer-events:none;transition:opacity 180ms cubic-bezier(.22,1,.36,1)";
  // Same-origin owned UI; all authenticated data/actions come from this parent.
  document.body.append(frame);
 }
 try{
  if(frame.contentWindow.JoyfulnestApprovedRender){
   const wasParked=!frameVisible&&frameIdentity===curIdentity&&frame.dataset.jnHydrated==="1";
   frame.contentWindow.JoyfulnestApprovedRender(capture());
   frame.dataset.jnHydrated="1";
   if(wasParked){
    frameVisible=true;
    frame.style.transition="none";
    frame.style.visibility="visible";
    frame.style.pointerEvents="auto";
    frame.style.opacity="1";
   }else if(!frameVisible){
    frameVisible=true;
    frame.style.visibility="visible";
    frame.style.pointerEvents="auto";
    requestAnimationFrame(()=>{if(frame&&frameVisible)frame.style.opacity="1";});
   }else{
    frame.style.visibility="visible";
    frame.style.pointerEvents="auto";
    frame.style.opacity="1";
   }
   document.body.style.overflow="hidden";
   document.documentElement.setAttribute("data-jn-home-ready","1");
   window.JNReleaseHomeStartup?.();
  }
 }catch(e){console.error("Approved Home rendering",e);dispose()}
}
function enqueue(){if(!scheduled){scheduled=true;queueMicrotask(sync)}}
function allowed(win){return eligible()&&data.validated&&frame&&win===frame.contentWindow&&frameIdentity===identity()}
function click(s){const el=q(s);if(el&&!el.hidden&&!el.disabled){el.click();return true}return false}
function requestPosts(){
 if(!eligible()||!window.JoyfulnestAPI?.listFamilyHubPosts)return;
 const ids="posts:"+(data.activity||[]).filter(e=>e.kind==="post").map(e=>e.id+"@"+e.createdAt+"@"+(e.text||"")).join(",");
 if(ids===postSignature)return;
 postSignature=ids;data.posts=[];data.postsStatus="loading";data.notes=[];data.notesStatus="loading";const seq=++postRequest,key=identity();
 window.JoyfulnestAPI.listFamilyHubPosts(undefined,AbortSignal.timeout(15000)).then(posts=>{
  if(seq!==postRequest||key!==identity()||!eligible())return;
  data.notes=posts.filter(p=>!p.memoryId&&!p.memoryType&&!(p.photos||[]).length&&String(p.body||"").trim()).slice(0,12).map(p=>({id:p.id,name:p.authorName,text:p.body,time:p.createdAt?new Date(p.createdAt).toLocaleDateString():""}));data.notesStatus="ready";
  data.posts=posts.slice(0,3).map(p=>{
   const photo=p.photos?.[0],photoId=photo?.id||photo?.photoId;
   const photoUrl=photo?.version===2&&photoId
    ?"/api/family/photo-v2/media?scope=post&scopeId="+encodeURIComponent(p.id)+"&photoId="+encodeURIComponent(photoId)+"&kind=thumbnail"
    :(p.memoryType==="image"||photoId
     ?"/api/family/hub/post-media?postId="+encodeURIComponent(p.id)+(photoId?"&photoId="+encodeURIComponent(photoId):"")
     :null);
   return {id:p.id,name:p.authorName,text:p.body,time:p.createdAt?new Date(p.createdAt).toLocaleDateString():"",photo:photoUrl};
  });data.postsStatus="ready";enqueue();
 }).catch(()=>{if(seq===postRequest&&key===identity()){data.notesStatus="unavailable";data.postsStatus="unavailable";enqueue()}});
}
function requestWeather(loc,force=false){
 if(!eligible()||!window.JoyfulnestAPI?.request)return;
 const lat=Number(loc?.lat),lon=Number(loc?.lng);
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return;
 const lat2=Math.round(lat*100)/100,lon2=Math.round(lon*100)/100;
 const tz=typeof loc?.zone==="string"&&/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(loc.zone)?loc.zone:"auto";
 const wKey=lat2.toFixed(2)+","+lon2.toFixed(2)+","+tz;
 const label=typeof loc?.label==="string"?loc.label.trim().slice(0,80):"";
 if(!force&&data.weatherKey===wKey&&(data.weatherStatus==="loading"||((data.weatherStatus==="ready"||data.weatherStatus==="stale")&&Date.now()-weatherFetchedAt<15*60*1000)))return;
 const seq=++weatherRequest,key=identity();
 data.weatherKey=wKey;data.weatherLocation=label||data.weatherLocation;
 if(!data.weather)data.weatherStatus="loading";
 enqueue();
 window.JoyfulnestAPI.request("/family/weather?lat="+encodeURIComponent(lat2.toFixed(2))+"&lon="+encodeURIComponent(lon2.toFixed(2))+"&tz="+encodeURIComponent(tz)).then(result=>{
  if(seq!==weatherRequest||key!==identity()||!eligible())return;
  if(result?.ok===true&&result?.current&&Number.isFinite(result.current.temperatureC)){
   data.weather=result;
   data.weatherStatus=result.stale===true?"stale":"ready";
   data.weatherLocation=label||result.timezone||"Local area";
   weatherFetchedAt=Date.now();
  }else{
   data.weatherStatus="unavailable";
  }
  enqueue();
 }).catch(()=>{
  if(seq!==weatherRequest||key!==identity())return;
  data.weatherStatus=data.weather?"stale":"unavailable";
  enqueue();
 });
}
function sortWhiteboard(items){
 return [...items].sort((a,b)=>(Number(!!b.pinned)-Number(!!a.pinned))||String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
}
function requestWhiteboard(force=false){
 if(!eligible()||!window.JoyfulnestAPI?.request)return;
 if(wbInFlight)return;
 if(!force&&data.whiteboardStatus==="ready")return;
 const seq=++wbRequest,key=identity();
 wbInFlight=true;
 if(data.whiteboardStatus!=="ready")data.whiteboardStatus="loading";
 window.JoyfulnestAPI.request("/family/whiteboard").then(result=>{
  if(seq!==wbRequest||key!==identity()||!eligible())return;
  data.whiteboard=sortWhiteboard(Array.isArray(result?.items)?result.items:[]);
  data.whiteboardStatus="ready";
  enqueue();
 }).catch(err=>{
  if(seq!==wbRequest||key!==identity())return;
  data.whiteboardStatus=err?.payload?.code==="WHITEBOARD_MIGRATION_REQUIRED"?"migration_required":"unavailable";
  enqueue();
 }).finally(()=>{if(seq===wbRequest)wbInFlight=false;});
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
 ready(win){if(allowed(win)){enqueue();requestPosts();requestWhiteboard(false)}},
 receiveHome(u,value){if(identity(u)!==identity()||!identity())return;checkIdentity();data.validated=true;frameRequest++;clearTimeout(frameRefreshTimer);data.featured=value?.featured||null;data.memoryFrame=normalizeMemoryFrame(value?.memoryFrame);data.activity=value?.activity||[];enqueue();requestPosts();requestWhiteboard()},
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
   case "notifications":{
    const ok=click("#jnHomeHeaderGroup .jn-notification-launch");
    const panel=q("body>.jn-notification-inbox:not([hidden])");
    if(panel){
     const mobile=matchMedia("(max-width:1199px)").matches;
     panel.classList.toggle("jn-inbox-docked",mobile);
     if(mobile){
      panel.style.transform="";
      const list=panel.querySelector("div");
      if(list){
       const updateNotifFade=()=>{
        const overflow=list.scrollHeight>list.clientHeight+2;
        const atTop=list.scrollTop<=2;
        const atBottom=list.scrollTop+list.clientHeight>=list.scrollHeight-2;
        list.classList.toggle("jn-notif-fade-top",overflow&&!atTop);
        list.classList.toggle("jn-notif-fade-bottom",overflow&&!atBottom);
       };
       if(!list.dataset.jnFadeBound){
        list.dataset.jnFadeBound="1";
        list.addEventListener("scroll",updateNotifFade,{passive:true});
        new MutationObserver(()=>requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;updateNotifFade();})).observe(list,{childList:true});
       }
       requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;updateNotifFade();});
      }
     }else{panel.style.left="auto";panel.style.right="34px";panel.style.top="80px"}
    }
    return ok;
   }
   case "dismiss-notifications":{const bell=q("#jnHomeHeaderGroup .jn-notification-launch");if(bell?.getAttribute("aria-expanded")==="true")bell.click();return true}
   case "profile":return click("#openMyProfile");
   case "settings":return click("#openFamilySettings");
   case "logout":return click("#logoutButton");
   case "feature":return click("#familyHomeFeatureOpen");
   case "frame-album":{const slide=data.memoryFrame?.slides.find(p=>p.id===arg);if(!slide)return false;if(window.JNMemoriesApp?.openAlbum){window.JNMemoriesApp.openAlbum(slide.albumId);return true}if(typeof window.showMemories!=="function")return false;window.showMemories({albumId:slide.albumId});return true}
   case "memory-refresh":refreshMemoryFrame();return true;
   case "memories":if(window.JNMemoriesApp?.open){window.JNMemoriesApp.open({tab:"library"});return true}return click("#familyHomeRooms [data-open-memories]");
   case "add-memory":{
    if(typeof window.JoyfulnestOpenAddMemory==="function"){
     window.JoyfulnestOpenAddMemory({origin:"home"});
     return true;
    }
    if(typeof window.JoyfulnestOpenCreateAlbum==="function"){
     window.JoyfulnestOpenCreateAlbum({origin:"home"});
     return true;
    }
    if(typeof window.showMemories==="function")window.showMemories();
    else click("#familyHomeRooms [data-open-memories]");
    return true;
   }
   case "hub":return click("#familyHomeRooms [data-open-family-hub]");
   case "note-create":return click("#homeAddNote");
   case "whiteboard-refresh":requestWhiteboard(true);return true;
   case "weather-fetch":requestWeather(arg,arg?.force===true);return true;
   case "whiteboard-create":{
    if(!window.JoyfulnestAPI?.request)return Promise.resolve({ok:false,error:"Unavailable"});
    const kind=arg?.kind||"note";
    const bodyText=String(arg?.body||"").trim();
    const dueDate=kind==="todo"&&validDay(arg?.dueDate)?arg.dueDate:null;
    const dueTime=kind==="todo"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(arg?.dueTime||"")?arg.dueTime:null;
    const color=arg?.color||"cream";
    const pinned=arg?.pinned===true;
    return (async()=>{
     let linkedEventId=null;
     if(kind==="todo"&&dueDate){
      try{
       const ev=await window.JoyfulnestAPI.request("/family/rooms/calendar",{
        method:"POST",
        body:{
         title:bodyText.slice(0,200),
         type:"task",
         date:dueDate,
         time:dueTime||"",
         visibility:"family",
         timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC",
         notes:"From Family Whiteboard"
        }
       });
       if(ev?.id)linkedEventId=ev.id;
      }catch(err){
       return {ok:false,error:err?.message||"Could not schedule task in Things to do."};
      }
     }
     try{
      const res=await window.JoyfulnestAPI.request("/family/whiteboard",{
       method:"POST",
       body:{body:bodyText,kind,color,pinned,dueDate,dueTime,linkedEventId}
      });
      if(res?.item){data.whiteboard=sortWhiteboard([res.item,...(data.whiteboard||[]).filter(x=>x.id!==res.item.id)]);data.whiteboardStatus="ready";enqueue();}
      if(linkedEventId)window.JoyfulnestRooms?.loadHub?.();
      return {ok:true,item:res?.item||null,linkedEventId};
     }catch(err){
      return {ok:false,error:err?.message||"Could not save note."};
     }
    })();
   }
   case "whiteboard-update":{
    const id=typeof arg?.id==="string"?arg.id:"";
    if(!id||!window.JoyfulnestAPI?.request)return Promise.resolve({ok:false,error:"Unavailable"});
    const body={};
    for(const k of ["body","kind","color","pinned","completed"])if(k in (arg||{}))body[k]=arg[k];
    return window.JoyfulnestAPI.request("/family/whiteboard/"+encodeURIComponent(id),{method:"PATCH",body}).then(res=>{
     if(res?.item){data.whiteboard=sortWhiteboard((data.whiteboard||[]).map(x=>x.id===id?res.item:x));data.whiteboardStatus="ready";enqueue();}
     return {ok:true,item:res?.item||null};
    }).catch(err=>({ok:false,error:err?.message||"Could not update note."}));
   }
   case "whiteboard-delete":{
    const id=typeof arg?.id==="string"?arg.id:"";
    if(!id||!window.JoyfulnestAPI?.request)return Promise.resolve({ok:false,error:"Unavailable"});
    const existing=(data.whiteboard||[]).find(x=>x.id===id);
    return window.JoyfulnestAPI.request("/family/whiteboard/"+encodeURIComponent(id),{method:"DELETE"}).then(async()=>{
     if(existing?.linkedEventId){
      try{await window.JoyfulnestAPI.request("/family/rooms/calendar/"+encodeURIComponent(existing.linkedEventId),{method:"DELETE"});}catch{}
      window.JoyfulnestRooms?.loadHub?.();
     }
     data.whiteboard=(data.whiteboard||[]).filter(x=>x.id!==id);data.whiteboardStatus="ready";enqueue();
     return {ok:true};
    }).catch(err=>({ok:false,error:err?.message||"Could not remove note."}));
   }
   case "shopping":if(!window.JoyfulnestRooms?.open)return false;window.JoyfulnestRooms.open("kitchen",{section:"grocery"});return true;
   case "family-tasks":if(!window.JoyfulnestRooms?.open)return false;window.JoyfulnestRooms.open("calendar",{filter:"task"});return true;
   case "complete-personal-task":{
    const id=typeof arg?.id==="string"?arg.id:"";
    const completed=arg?.completed===true;
    if(!id||!data.personalTasks?.some(t=>t.id===id)||!window.JoyfulnestAPI?.request)return false;
    return window.JoyfulnestAPI.request("/family/rooms/personal/"+encodeURIComponent(id),{method:"PATCH",body:{completed}}).then(()=>{
     if(completed)data.personalTasks=data.personalTasks.filter(t=>t.id!==id);
     enqueue();
     window.JoyfulnestRooms?.loadHub?.();
     return true;
    }).catch(()=>false);
   }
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
window.addEventListener("jn-live-room",e=>{
 if(e.detail==="memories")invalidateMemoryFrame();
 else if(e.detail==="whiteboard")requestWhiteboard(true);
 else if(e.detail==="all"){
  const now=Date.now();
  if(now-lastRoomAllAt<30000)return;
  lastRoomAllAt=now;
  invalidateMemoryFrame();
  requestWhiteboard(true);
 }
});
window.addEventListener("pagehide",()=>{clearTimeout(frameRefreshTimer);frameRequest++;dispose()});
enqueue();
})();
