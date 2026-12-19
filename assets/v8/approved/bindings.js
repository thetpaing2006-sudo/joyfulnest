/* Direct binding of approved source to the authenticated parent. No sample records,
 * local mock family writes, duplicated API credentials, or backend changes. */
"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const state={themeMode:"auto",simulatedMinutes:0,language:"en"};
let jnAstronomicalTheme=null;
let model=null,selected=null,memoryIndex=0,memoryKey="",clockTimer,slideTimer,ready=false;
let photoRequest=0,activeLayer=-1,displayedURL="",pendingURL="",fadeTimer;
const layers=[];
const bridge=()=>{try{return parent!==window&&parent.JoyfulnestApprovedHome||null}catch{return null}};
const action=(name,arg)=>bridge()?.action(window,name,arg);
const text=(en,my)=>state.language==="my"?my:en;
// Approved language switching localizes the indicated elements, not the entire
// English design. Annotate real strings individually so :lang(my) never replaces
// Marcellus/Manrope on unchanged English content.
const contentLang=value=>/[\u1000-\u109f\uaa60-\uaa7f\ua9e0-\ua9ff]/u.test(String(value??""))?"my":"en";
const put=(node,value)=>{if(node){node.textContent=value??"";node.lang=contentLang(value)}};
const n=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!=null)put(e,value);return e};
function themeForTime(minutes){return minutes<300||minutes>=1140?"night":minutes<660?"morning":minutes<960?"daylight":"twilight"}
function formatTime(minutes){return String(Math.floor(minutes/60)%24).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0")}
function jnStoreIfChanged(){/* The host owns settings; the extracted live clock never writes simulation state. */}
function applyTheme(){document.documentElement.dataset.theme=state.themeMode==="dark"?"night":state.themeMode==="light"?"daylight":jnAstronomicalTheme||themeForTime(state.simulatedMinutes)}
function renderLivingGreeting(){if(model)JNGreetingEngine.render({role:["family_admin","parent"].includes(model.role)?"adult":model.role,language:state.language,name:model.name,minutes:state.simulatedMinutes})}
function tick(){if(!model||document.hidden)return;try{updateCelestial();applyTheme()}catch(e){console.error("Approved clock",e)}}
function localDate(key,opts){return new Intl.DateTimeFormat(state.language==="my"?"my-MM":"en-US",opts).format(JNCalendarEngine.civilDate(key))}
function dateKey(){return JNCalendarEngine.today()}
const safeURL=value=>{try{const u=new URL(typeof value==="object"?value?.url:value,location.origin);return u.origin===location.origin&&(u.pathname.startsWith("/api/")||u.pathname.startsWith("/media/family/"+encodeURIComponent(model?.familyId)+"/"))?u.href:null}catch{return null}};
function cropSettings(crop,ratio){if(!crop||!Number.isFinite(crop.zoom)||!Number.isFinite(crop.x)||!Number.isFinite(crop.y)||!Number.isFinite(crop.ratio))return {position:"center",size:"cover"};const zoom=Math.max(1,Math.min(8,crop.zoom))*100,clamp=v=>Math.max(0,Math.min(100,v));return {position:clamp(crop.x)+"% "+clamp(crop.y)+"%",size:ratio<crop.ratio?"auto "+zoom+"%":zoom+"% auto"}}
function avatar(value,photo,cls="avatar avatar-small jn-bound-avatar"){const el=n("span",cls,String(value||"?").trim().charAt(0));const url=safeURL(photo);if(url){const img=n("img");img.alt="";img.src=url;const crop=photo?.crop;if(crop){const {position}=cropSettings(crop,1);img.style.objectPosition=position;img.style.transformOrigin=position;img.style.transform="scale("+Math.max(1,Math.min(8,Number(crop.zoom)||1))+")"}img.onerror=()=>{img.remove();el.textContent=String(value||"?").trim().charAt(0)};el.replaceChildren(img)}return el}
function renderHeader(){
 const name=$(".profile-name");put(name,model.name);
 const profile=$(".profile-button .avatar");if(profile){profile.replaceWith(avatar(model.name,model.avatar))}
 const selector=$(".space-selector");if(selector){const label=[...selector.children].find(x=>!x.classList.contains("space-dot")&&!x.classList.contains("chevron"));put(label,model.familyName||text("Family space","မိသားစုအိမ်"))}
 $("#jn-language-toggle").dataset.current=state.language;$("#jn-language-toggle").setAttribute("aria-checked",String(state.language==="my"));
 $("#jn-theme-toggle").dataset.current=state.themeMode;
 const bell=$('.icon-button[data-popover="notification-popover"] [data-icon="bell"]');if(bell&&!bell.firstChild)bell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
 const unread=$(".notification-dot");if(unread)unread.hidden=!model.unread;
}
const tiles=[["living","hub"],["memories","memories"],["finance","finance"],["calendar","calendar"],["kitchen","kitchen"],["private","personal"],["family","family"],["goals","calendar"]];
function renderRooms(){for(const [i,[key,route]] of tiles.entries()){
 const tile=$(".jn-v702-"+key);if(!tile)continue;tile.dataset.route=route;tile.hidden=key==="finance"&&!model.finance;tile.tabIndex=tile.hidden?-1:0;tile.setAttribute("role","button");tile.setAttribute("aria-label",tile.querySelector("strong")?.textContent||key);
 const image=safeURL(model.roomPhotos?.[i]);if(image){tile.style.setProperty("--jn-room-artwork",'url("'+image+'")');const crop=cropSettings(model.roomPhotos?.[i]?.crop,tile.clientWidth/Math.max(1,tile.clientHeight));tile.style.setProperty("--jn-bound-art-size",crop.size);tile.style.setProperty("--jn-bound-art-position",crop.position)}else{tile.style.removeProperty("--jn-room-artwork");tile.style.removeProperty("--jn-bound-art-size");tile.style.removeProperty("--jn-bound-art-position")}
 }}
function renderMemory(){
 const f=model.featured,ids=f?[...new Set([f.coverId,...(f.coverPhotoIds||[])].filter(Boolean))]:[];
 const key=JSON.stringify([f?.id,ids,f?.coverCrop]);if(key!==memoryKey){memoryKey=key;memoryIndex=0}
 const reason={on_this_day:"ON THIS DAY",birthday:"HAPPY BIRTHDAY",anniversary:"HAPPY ANNIVERSARY",new_album:"NEW ALBUM",new_photos:"NEW MEMORIES",rediscover:"FROM OUR MEMORIES"};
 put($("#memory-reason"),f?(reason[f.featuredLabel]||"FAMILY MEMORY"):"FAMILY MEMORY");
 put($("#memory-title"),f?.name||text("Our family memories","မိသားစုအမှတ်တရများ"));
 put($(".memory-meta"),f?[f.momentDate,f.aboutNotes].filter(Boolean).join(" · "):text("Your family archive","မိသားစု အမှတ်တရများ"));
 const photo=ids[memoryIndex],art=$("#memory-image");
 const url=photo?(memoryIndex===0&&model.coverURL?safeURL(model.coverURL):"/api/memories/"+encodeURIComponent(photo)+"/thumbnail"):null;
 showMemoryPhoto(url||"../rooms/memories.webp",memoryIndex===0?f?.coverCrop:null);
 const controls=$(".slideshow-controls");controls.hidden=ids.length<2;
 const dots=$("#memory-indicators");dots.replaceChildren(...ids.map((_,i)=>{const b=n("button",i===memoryIndex?"is-active":"");b.type="button";b.setAttribute("aria-label","Memory "+(i+1));b.dataset.slide=String(i);return b}));
 const credit=$(".memory-credit");put(credit,f?.count?text(f.count+" memories",f.count+" အမှတ်တရများ"):"");
 $(".memory-topline button").dataset.approvedAction="feature";
 for(const b of $$('[data-action="memory-prev"],[data-action="memory-next"]')){b.disabled=ids.length<2;if(!b.textContent.trim())b.textContent=b.dataset.action==="memory-prev"?"‹":"›"}
}
// Approved two-layer crossfade. Only the photo source changes from local mock
// files to authorized production thumbnails; keep the original 1200ms fade.
async function showMemoryPhoto(url,crop){
 if(url===pendingURL||url===displayedURL)return;
 const version=++photoRequest;pendingURL=url;
 const image=new Image();image.src=url;
 try{await image.decode()}catch{if(version===photoRequest){pendingURL="";if(activeLayer<0&&url!=="../rooms/memories.webp")showMemoryPhoto("../rooms/memories.webp",null)}return}
 if(version!==photoRequest||!model)return;
 clearTimeout(fadeTimer);const first=activeLayer<0,next=first?0:1-activeLayer,incoming=layers[next],outgoing=layers[activeLayer];
 incoming.style.transition="none";incoming.style.opacity=first?"1":"0";incoming.style.zIndex="0";incoming.style.backgroundImage='url("'+url+'")';
 const settings=cropSettings(crop,incoming.clientWidth/Math.max(1,incoming.clientHeight));incoming.style.backgroundPosition=settings.position;incoming.style.backgroundSize=settings.size;
 if(outgoing){outgoing.style.transition="none";outgoing.style.opacity="1";outgoing.style.zIndex="-1"}
 incoming.getBoundingClientRect();incoming.style.transition="";incoming.style.opacity="1";
 if(outgoing)fadeTimer=setTimeout(()=>{outgoing.style.transition="none";outgoing.style.opacity="0"},1250);
 activeLayer=next;displayedURL=url;pendingURL="";
}
function nextSlide(dir){const ids=[...new Set([model.featured?.coverId,...(model.featured?.coverPhotoIds||[])].filter(Boolean))];if(ids.length>1){memoryIndex=(memoryIndex+dir+ids.length)%ids.length;renderMemory()}}
function renderCalendar(){
 const engine=JNCalendarEngine,today=dateKey();selected=selected||today;
 const week=engine.weekFor(selected);put($("#calendar-title"),localDate(selected,{month:"long",year:"numeric"}));
 const strip=$("#week-row");strip.replaceChildren(...week.map(key=>{const b=n("button","week-day"+(key===selected?" is-selected":""));b.type="button";b.dataset.day=key;b.setAttribute("aria-selected",String(key===selected));b.append(n("span","jn-v714-weekday",localDate(key,{weekday:"short"})),n("strong","jn-v714-number",localDate(key,{day:"numeric"})));try{const lunar=JNMyanmarCalendar.convert(key);b.append(n("span","jn-v714-lunar",lunar.phaseText+" "+(lunar.numberMM||"")))}catch{}const dots=n("span","jn-v714-dots");if((model.events||[]).some(e=>e.date===key))dots.append(n("i",""));b.append(dots);return b}));
 put($("#agenda-title"),localDate(selected,{weekday:"long",month:"long",day:"numeric"}));
 let lunar=$("#jn-bound-lunar");if(!lunar){lunar=n("p","jn-v6-meta");lunar.id="jn-bound-lunar";$("#agenda-title").after(lunar)}try{put(lunar,JNMyanmarCalendar.convert(selected).fullDate)}catch{}
 const list=$("#agenda-list");const dayEvents=(model.events||[]).filter(e=>e.date===selected);list.replaceChildren(...dayEvents.map(e=>{const b=n("button","agenda-row");b.type="button";b.dataset.approvedAction="calendar";b.append(n("span","agenda-time",e.time||text("All day","တစ်နေ့လုံး")),n("span","agenda-title",e.title));return b}));
 if(!dayEvents.length)list.append(n("p","jn-preview-empty",model.calendarLoaded?text("No plans for this day.","အစီအစဉ်မရှိပါ။"):text("Loading calendar…","ပြက္ခဒိန် ဖတ်နေသည်…")));
 put($("#upcoming-title"),text("Upcoming plans","ရှေ့လာမည့် အစီအစဉ်များ"));put($(".jn-upcoming-summary"),text("Next seven days","လာမည့် ၇ ရက်"));
 const upcoming=$(".upcoming-list");upcoming.replaceChildren(...(model.events||[]).filter(e=>e.visibility!=="private"&&e.date>today&&e.date<=engine.addDays(today,6)).slice(0,6).map(e=>{const b=n("button","upcoming-row");b.type="button";b.dataset.approvedAction="calendar";b.append(n("span","upcoming-date",localDate(e.date,{day:"numeric",month:"short"})),n("span","",e.title));return b}));if(!upcoming.children.length)upcoming.append(n("p","jn-preview-empty",text("No upcoming shared plans.","အစီအစဉ် မရှိသေးပါ။")));
 // Browsing a different week uses the existing authorized calendar endpoint.
}
function renderMembers(){
 const list=$(".member-list"),members=model.members||[],online=members.filter(m=>m.online).length;
 const title=$("#family-title");title.replaceChildren(n("span","",String(members.length)+", "),n("em","",text("together","အတူတကွ")));put($(".jn-family-link-meta"),text(members.length+" members",members.length+" ဦး"));
 const presence=$(".jn-presence-summary");presence.replaceChildren(n("span","jn-presence-dot"),n("span","",text(online+" members online",online+" ဦး အသုံးပြုနေသည်")));
 list.replaceChildren(...members.map(m=>{const row=n("button","member-row");row.type="button";row.dataset.approvedAction="family";row.append(avatar(m.name,m.photo),n("span",""));row.lastChild.append(n("strong","",m.name),n("small","",m.relationship));if(m.online)row.lastChild.lastChild.append(n("i","online"));row.append(n("span","jn-member-chevron"));return row}));
 if(!members.length)list.append(n("p","jn-preview-empty",text("Loading family…","မိသားစုဝင်များ ဖတ်နေသည်…")));
}
function renderRail(){
 const meal=$("#meal-title");put(meal,model.mealNames?.join(" · ")||text("No meal planned","ညစာအစီအစဉ် မရှိသေးပါ"));
 const orbit=$(".meal-orbit");orbit.replaceChildren(n("span","",text("TONIGHT","ယနေ့ည")));
 const noteCard=$(".jn-v6-feature-stack .jn-v6-card:not(.jn-v717-tasks)");noteCard.querySelector("h3").replaceChildren(n("span","",text("Family ","မိသားစု ")),n("em","",text("Notes","မှတ်စုများ")));noteCard.querySelectorAll(".jn-v6-note,.jn-bound-empty").forEach(e=>e.remove());
 for(const p of (model.posts||[]).slice(0,2)){const v=n("div","jn-v6-note");v.append(n("p","jn-bound-note",p.text),n("p","jn-v6-meta",p.name));noteCard.querySelector(".jn-v6-action").before(v)}
 if(!(model.posts||[]).length)noteCard.querySelector(".jn-v6-action").before(n("p","jn-bound-empty",text("No shared notes yet.","မှတ်စု မရှိသေးပါ။")));
 const tasks=$(".jn-v717-tasks");tasks.querySelector("h3").replaceChildren(n("span","",text("Family ","မိသားစု ")),n("em","",text("Plans","အစီအစဉ်များ")));tasks.querySelectorAll(".jn-task-row,.jn-bound-empty").forEach(e=>e.remove());
 const plans=(model.events||[]).filter(e=>e.visibility==="family"&&e.date>=dateKey()).slice(0,3);
 for(const e of plans){const row=n("div","jn-task-row");row.append(n("span","jn-task-label",e.title));tasks.querySelector(".jn-v6-action").before(row)}
 if(!plans.length)tasks.querySelector(".jn-v6-action").before(n("p","jn-bound-empty",text("No shared plans yet.","အစီအစဉ် မရှိသေးပါ။")));
 put(tasks.querySelector(".jn-v6-action span"),text("View family calendar","ပြက္ခဒိန်ကြည့်ရန်"));
}
function renderFeed(){
 const grid=$(".jn-preview-grid"),posts=(model.posts||[]).slice(0,3);grid.style.setProperty("--jn-post-count",posts.length||1);
 grid.replaceChildren(...posts.map(p=>{const card=n("article","jn-preview-post");card.dataset.post=p.id;card.tabIndex=0;card.setAttribute("role","button");if(p.photo&&safeURL(p.photo)){const img=n("img","jn-preview-photo");img.alt="";img.loading="lazy";img.src=safeURL(p.photo);card.append(img)}else{const note=n("div","jn-preview-note");note.append(n("p","",p.text));card.append(note)}
 const meta=n("div","jn-preview-author");meta.append(avatar(p.name,p.avatar,"jn-preview-avatar"),n("span",""));meta.lastChild.append(n("strong","",p.name),n("small","",p.time));card.append(meta);if(p.photo)card.append(n("p","",p.text));return card}));
 if(!posts.length)grid.append(n("p","jn-preview-empty",text("No family posts yet.","မျှဝေမှု မရှိသေးပါ။")));
}
function render(snapshot){if(!snapshot||!snapshot.identity)return;const same=model?.identity===snapshot.identity;model=snapshot;if(!same){selected=dateKey();memoryKey=""}
 state.language=snapshot.language==="my"?"my":"en";state.themeMode=snapshot.theme==="dark"?"dark":snapshot.theme==="light"?"light":"auto";
 document.documentElement.lang=state.language;document.body.lang="en";renderHeader();renderLivingGreeting();renderRooms();renderMemory();renderCalendar();renderMembers();renderRail();renderFeed();applyTheme();
 if(!ready){ready=true;tick();document.body.removeAttribute("data-awaiting-session");clockTimer=setInterval(tick,30000);if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&!navigator.connection?.saveData)slideTimer=setInterval(()=>{if(!document.hidden)nextSlide(1)},8000)}
}
function route(e){const el=e.target.closest("button,[data-route],.jn-v6-action,[data-post],.brand");if(!el)return;
 const tile=el.closest("[data-route]");if(tile){e.preventDefault();action(tile.dataset.route);return}
 if(el.closest(".brand")){e.preventDefault();scrollTo({top:0,behavior:"smooth"});return}
 if(el.dataset.post){action("hub-post",el.dataset.post);return}
 if(el.dataset.day){selected=el.dataset.day;renderCalendar();return}
 if(el.dataset.slide!==undefined){memoryIndex=Number(el.dataset.slide);renderMemory();return}
 if(el.id==="jn-language-toggle"){action("language",state.language==="en"?"my":"en");return}
 if(el.id==="jn-theme-toggle"){action("theme",state.themeMode==="light"?"system":state.themeMode==="auto"?"dark":"light");return}
 if(el.matches(".space-selector")){action("family-selector");return}
 if(el.matches(".profile-button")){$("#profile-popover").hidden=!$("#profile-popover").hidden;return}
 if(el.dataset.approvedAction){if(el.closest("#profile-popover"))$("#profile-popover").hidden=true;action(el.dataset.approvedAction);return}
 const what=el.dataset.action;if(what==="memory-prev"||what==="memory-next"){nextSlide(what==="memory-prev"?-1:1);return}
 if(what==="month-prev"||what==="month-next"){selected=JNCalendarEngine.addDays(selected,what==="month-prev"?-7:7);renderCalendar();action("calendar-week",selected);return}
 if(what==="today"){selected=dateKey();renderCalendar();action("calendar-week",selected);return}
 if(what==="toggle-plan"){action("add-plan");return}
 if(el.dataset.popover==="notification-popover"){action("notifications");return}
 if(el.closest(".family-card")){action("family");return}
 if(el.closest(".meal-card")){action("kitchen");return}
 if(el.closest(".jn-preview-footer")){action("hub");return}
 if(el.closest(".upcoming-panel")){action("calendar");return}
 if(el.closest(".jn-v717-tasks")){action("calendar");return}
 if(el.closest(".jn-v6-feature-stack")){action("hub");return}
}
function init(){
 const art=$("#memory-image");for(let i=0;i<2;i++){const layer=n("div","jn-memory-layer");art.after(layer);layers.push(layer)}
 const menu=$("#profile-popover");menu.classList.add("jn-bound-profile-menu");for(const [a,label] of [["profile","My profile"],["settings","Family settings"],["logout","Sign out"]]){const b=n("button","popover-link",label);b.type="button";b.dataset.approvedAction=a;menu.append(b)}
 document.addEventListener("click",route);
 document.addEventListener("pointerdown",e=>{if(!e.target.closest('[data-popover="notification-popover"]'))action("dismiss-notifications")});
 document.addEventListener("click",e=>{if(!e.target.closest(".profile-button,#profile-popover"))menu.hidden=true});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"){menu.hidden=true;action("dismiss-notifications")}if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-route],[data-post]")){e.preventDefault();e.target.click()}});
 window.addEventListener("pagehide",()=>{clearInterval(clockTimer);clearInterval(slideTimer);clearTimeout(fadeTimer);photoRequest++});
 window.JoyfulnestApprovedRender=render;bridge()?.ready(window);
}
init();
