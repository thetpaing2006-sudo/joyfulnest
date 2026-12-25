/* Direct binding of approved source to the authenticated parent. No sample records,
 * local mock family writes, duplicated API credentials, or backend changes. */
"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
// Approved device-local preference; never save it as a family setting.
function readMotion(){try{return localStorage.getItem("joyfulnest-motion")==="normal"?"normal":"cinematic"}catch{return "cinematic"}}
const state={themeMode:"auto",simulatedMinutes:new Date().getHours()*60+new Date().getMinutes(),language:"en",motion:readMotion()};
let jnAstronomicalTheme=null;
let model=null,memoryIndex=0,memoryKey="",ready=false,greetingSignature="",clockDay="";
let photoRequest=0,activeLayer=-1,displayedURL="",pendingURL="",fadeTimer,displayedIndex=-1;
let scheduleRotation=()=>{},stopRotation=()=>{};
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
function applyTheme(){
 const root=document.documentElement;
 root.dataset.theme=state.themeMode==="dark"?"night":state.themeMode==="light"?"daylight":jnAstronomicalTheme||themeForTime(state.simulatedMinutes);
 if(root.dataset.motion!==state.motion)root.dataset.motion=state.motion;
 for(const button of $$("button[data-motion]")){
  const selected=button.dataset.motion===state.motion;
  button.classList.toggle("is-active",selected);button.setAttribute("aria-pressed",String(selected));
 }
}
function setMotion(mode){
 if(!["normal","cinematic"].includes(mode)||mode===state.motion)return;
 state.motion=mode;
 try{localStorage.setItem("joyfulnest-motion",mode)}catch{/* Preference is usable for the current view. */}
 applyTheme();if(model&&mode==="cinematic"){renderMemoryTitle(true);animateMemorySubtitle();}jnSyncMemoryMotion();
}
function renderLivingGreeting(){
 if(!model)return;
 const options={role:["family_admin","parent"].includes(model.role)?"adult":model.role,language:state.language,name:model.name,minutes:state.simulatedMinutes};
 const choice=JNGreetingEngine.select(options),signature=JSON.stringify([options.role,options.language,options.name,choice.period,choice.index]);
 if(signature!==greetingSignature){greetingSignature=signature;JNGreetingEngine.render(options)}
}
function tick(){
 if(!model||document.hidden)return;
 try{
  const today=dateKey(),previous=clockDay;clockDay=today;
  updateCelestial();applyTheme();
  if(previous&&today!==previous){JNCalendarRuntime.dayChanged(previous);JNUpcomingEngine.render();action("calendar-refresh");action("memory-refresh")}
 }catch(e){console.error("Approved clock",e)}
}
function dateKey(){return JNCalendarEngine.today()}
const safeURL=value=>{try{const u=new URL(typeof value==="object"?value?.url:value,location.origin);return u.origin===location.origin&&(u.pathname.startsWith("/api/")||u.pathname.startsWith("/media/family/"+encodeURIComponent(model?.familyId)+"/"))?u.href:null}catch{return null}};
function cropSettings(crop,ratio){if(!crop||!Number.isFinite(crop.zoom)||!Number.isFinite(crop.x)||!Number.isFinite(crop.y)||!Number.isFinite(crop.ratio))return {position:"center",size:"cover"};const zoom=Math.max(1,Math.min(8,crop.zoom))*100,clamp=v=>Math.max(0,Math.min(100,v));return {position:clamp(crop.x)+"% "+clamp(crop.y)+"%",size:ratio<crop.ratio?"auto "+zoom+"%":zoom+"% auto"}}
function avatar(value,photo,cls="avatar avatar-small jn-bound-avatar"){const el=n("span",cls,String(value||"?").trim().charAt(0));const url=safeURL(photo);if(url){const img=n("img");img.alt="";img.src=url;const crop=photo?.crop;if(crop){const {position}=cropSettings(crop,1);img.style.objectPosition=position;img.style.transformOrigin=position;img.style.transform="scale("+Math.max(1,Math.min(8,Number(crop.zoom)||1))+")"}img.onerror=()=>{img.remove();el.textContent=String(value||"?").trim().charAt(0)};const mask=n("span","jn-avatar-crop");mask.append(img);el.replaceChildren(mask)}return el}
function syncThemeMenu(){
 const labels={light:"Light",auto:"Auto",dark:"Dark"},icons={light:"☀",auto:"◐",dark:"☾"};
 $("#jn-theme-label").textContent=labels[state.themeMode];$("#jn-theme-icon").textContent=icons[state.themeMode];
 for(const option of $$("[data-theme-choice]"))option.setAttribute("aria-pressed",String(option.dataset.themeChoice===state.themeMode));
}
function renderHeader(){
 const name=$(".profile-name");put(name,model.name);
 const profile=$(".profile-button .avatar");if(profile){profile.replaceWith(avatar(model.name,model.avatar))}
 const selector=$(".space-selector");if(selector){const label=[...selector.children].find(x=>!x.classList.contains("space-dot")&&!x.classList.contains("chevron"));put(label,model.familyName||text("Family space","မိသားစုအိမ်"))}
 $("#jn-language-toggle").dataset.current=state.language;$("#jn-language-toggle").setAttribute("aria-checked",String(state.language==="my"));
 syncThemeMenu();
 const bell=$('.icon-button[data-popover="notification-popover"] [data-icon="bell"]');if(bell&&!bell.firstChild)bell.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>';
 const unread=$(".notification-dot");if(unread)unread.hidden=!model.unread;const dockBell=$('#jn-mobile-dock [data-key="notifications"]');if(dockBell)dockBell.dataset.unread=String(model.unread);
}
const tiles=[["living","hub"],["memories","memories"],["finance","finance"],["calendar","calendar"],["kitchen","kitchen"],["private","personal"],["family","family"],["goals","calendar"]];
function renderRooms(){for(const [i,[key,route]] of tiles.entries()){
 const tile=$(".jn-v702-"+key);if(!tile)continue;tile.dataset.route=route;tile.hidden=key==="finance"&&!model.finance;tile.tabIndex=tile.hidden?-1:0;tile.setAttribute("role","button");tile.setAttribute("aria-label",tile.querySelector("strong")?.textContent||key);
 const image=safeURL(model.roomPhotos?.[i]);if(image){tile.style.setProperty("--jn-room-artwork",'url("'+image+'")');const crop=cropSettings(model.roomPhotos?.[i]?.crop,tile.clientWidth/Math.max(1,tile.clientHeight));tile.style.setProperty("--jn-bound-art-size",crop.size);tile.style.setProperty("--jn-bound-art-position",crop.position)}else{tile.style.removeProperty("--jn-room-artwork");tile.style.removeProperty("--jn-bound-art-size");tile.style.removeProperty("--jn-bound-art-position")}
 }}
// V8-006.4: recover approved Step-04 motion and rotation from archive
// c26de51f2621e8a0d619315367a4f6059e10bc96; sources are still real authorized album photos.
const fallbackMemoryArt="../rooms/memories.webp";
function memorySlides(){
 if(model?.memoryFrame?.version===2)return model.memoryFrame.slides||[];
 const f=model?.featured;return f?[...new Set([f.coverId,...(f.coverPhotoIds||[])].filter(Boolean))].map(id=>({id,albumId:f.id,albumName:f.name,momentDate:f.momentDate,aboutNotes:f.aboutNotes,reason:f.featuredLabel})):[]};
function memoryIds(){return memorySlides().map(p=>p.id)}
function displayedMemory(){return displayedIndex>=0&&displayedURL!==fallbackMemoryArt?memorySlides()[displayedIndex]||null:null}
function openingMemoryIndex(slides,now=Date.now()){return slides.length?Math.floor(now/3600000)%slides.length:0}
function presentedMemory(){return model?.memoryFrame?.version===2?displayedMemory():model?.featured||null}

function renderMemoryIndicators(){
 const dots=$("#memory-indicators"),ids=memoryIds();
 // Keep focused indicator nodes stable on unrelated host updates.
 if(dots.children.length!==ids.length){
  dots.replaceChildren(...ids.map((_,i)=>{const b=n("button","memory-indicator");b.type="button";b.setAttribute("aria-label","Show memory "+(i+1));b.dataset.memoryIndex=String(i);return b}));
 }
 [...dots.children].forEach((b,i)=>{const selected=displayedIndex>=0?displayedIndex:memoryIndex;b.classList.toggle("is-active",i===selected);b.setAttribute("aria-current",String(i===selected))});
}
// Restore the archive's two title lines and gold emphasis without inventing
// a photo caption or replacing the real album name. Split only at word boundaries.
function memoryTitleLines(name){
 const value=String(name||"").trim();
 if(!value)return [text("Our family ","မိသားစု "),text("memories","အမှတ်တရများ")];
 const boundaries=[...value.matchAll(/\s+/gu)].map(m=>m.index+m[0].length).filter(i=>i>0&&i<value.length);
 if(!boundaries.length&&contentLang(value)==="my"&&typeof Intl.Segmenter==="function"){
  for(const item of new Intl.Segmenter("my",{granularity:"word"}).segment(value)){
   if(item.isWordLike&&item.index>0)boundaries.push(item.index);
  }
 }
 if(!boundaries.length)return [value+" ",text("Family album","မိသားစုအယ်လ်ဘမ်")];
 const split=boundaries.reduce((best,i)=>Math.abs(i-value.length/2)<Math.abs(best-value.length/2)?i:best);
 return [value.slice(0,split),value.slice(split)];
}
function renderMemoryTitle(animate=false){
 const title=$("#memory-title"),value=presentedMemory(),lines=memoryTitleLines(value?.albumName||value?.name),signature=JSON.stringify(lines);
 if(!animate&&title.dataset.memoryTitle===signature&&title.querySelector(".jn-memory-lens"))return;
 title.getAnimations({subtree:true}).forEach(a=>a.cancel());
 const rows=lines.map((line,i)=>{
  const lens=n(i===1?"em":"span","jn-memory-lens",line),drift=n("span","jn-memory-drift");
  lens.style.display="inline-block";lens.style.transformOrigin="left center";
  drift.style.display="block";drift.style.transformOrigin="left center";drift.append(lens);
  return {lens,drift};
 });
 title.dataset.memoryTitle=signature;title.lang=contentLang(lines[0]);
 title.replaceChildren(rows[0].drift,rows[1].drift);
 if((animate||!ready)&&state.motion==="cinematic"&&!document.hidden&&!jnMotionPreference.matches){
  rows.forEach(({lens,drift},i)=>{
   const delay=i*1600;
   lens.animate([{filter:'blur(12px)',opacity:0.7},{filter:'blur(5px)',opacity:0.9},{filter:'blur(0px)',opacity:1}],{duration:i===0?2200:2800,delay,easing:i===0?'cubic-bezier(.2,.65,.3,1)':'cubic-bezier(.25,.55,.35,1)',fill:'backwards'});
   drift.animate([{transform:'translateX(0px) scale(1)'},{transform:i===0?'translate(16px, -6px) scale(1.08)':'translate(12px, -3px) scale(1.06)'}],{duration:i===0?10000:14000,delay,easing:i===0?'linear':'cubic-bezier(.3,.2,.7,.8)',fill:'both'});
  });
 }
 queueMicrotask(jnSyncMemoryMotion);
}
function startLayerKenBurns(layer, driftIndex){
  if(!layer||typeof layer.animate!=="function")return;
  layer.getAnimations().forEach(a=>a.cancel());
  if(state.motion!=="cinematic"||jnMotionPreference.matches)return;
  const presets=[
    [{transform:"scale(1.02) translate3d(0%, 0%, 0)"},{transform:"scale(1.15) translate3d(-2.2%, -1.4%, 0)"}],
    [{transform:"scale(1.14) translate3d(2.0%, -1.0%, 0)"},{transform:"scale(1.03) translate3d(-1.0%, 0.6%, 0)"}],
    [{transform:"scale(1.04) translate3d(-1.8%, 0.8%, 0)"},{transform:"scale(1.15) translate3d(2.0%, -1.2%, 0)"}]
  ];
  const frames=presets[driftIndex%presets.length];
  const anim=layer.animate(frames,{duration:22000,easing:"linear",fill:"forwards"});
  if(document.hidden||!jnMotionVisible)anim.pause();
}
function resetMemoryLayers(){
 ++photoRequest;clearTimeout(fadeTimer);activeLayer=-1;displayedIndex=-1;displayedURL="";pendingURL="";
 for(const layer of layers){layer.getAnimations?.().forEach(a=>a.cancel());layer.classList.remove("is-active");layer.style.transition="none";layer.style.opacity="0";layer.style.removeProperty("background-image");layer.style.removeProperty("z-index")}
}
function memoryDetails(){
 const f=presentedMemory(),photo=displayedMemory(),isV2=model?.memoryFrame?.version===2;
 const record=isV2?photo:(photo&&(model.memoryActivity||[]).find(e=>e.id===photo.id&&e.albumId===photo.albumId));
 const date=f?.photoDate||f?.momentDate||"",detail=f?.caption||f?.aboutNotes||text("Family album","မိသားစုအယ်လ်ဘမ်");
 const metadata=f?[date,detail].filter(Boolean):[text("Your family archive","မိသားစု အမှတ်တရများ")];
 const name=typeof record?.contributorName==="string"?record.contributorName.trim():"";
 return {metadata,name,contributorId:name&&record?.contributorId||null};
}
function renderMemoryDetails(){
 const meta=$(".memory-meta"),credit=$(".memory-credit"),{metadata,name,contributorId}=memoryDetails();
 const profile=contributorId?(model.members||[]).find(m=>m.id===contributorId)?.photo:null;
 const signature=JSON.stringify([metadata,name,contributorId,profile,state.language]);
 if(meta.dataset.memoryDetails===signature)return;
 meta.dataset.memoryDetails=signature;
 meta.replaceChildren(...metadata.flatMap((value,i)=>i?[n("span","meta-divider"),n("span",null,value)]:[n("span",null,value)]));
 if(name)credit.replaceChildren(avatar(name,profile),n("span",null,text("Shared by ","မျှဝေသူ ")+name));
 else credit.replaceChildren(); // no album count, invented author or fake photo
}
function animateMemorySubtitle(){
 const meta=$(".memory-meta");
 meta.getAnimations().forEach(a=>a.cancel());
 if(state.motion!=="cinematic"||document.hidden||jnMotionPreference.matches)return;
 meta.animate([{filter:'blur(7px)',opacity:0.45},{filter:'blur(0px)',opacity:1}],{duration:2400,delay:3000,easing:'cubic-bezier(.2,.65,.3,1)',fill:'backwards'});
 meta.animate([{transform:'translateX(0px) scale(1)'},{transform:'translateX(6px) scale(1.02)'}],{duration:16000,delay:3000,easing:'linear',fill:'both'});
 queueMicrotask(jnSyncMemoryMotion);
}
function renderMemoryPresentation(animate=false){
 const f=presentedMemory(),reason={on_this_day:"ON THIS DAY",birthday:"HAPPY BIRTHDAY",anniversary:"HAPPY ANNIVERSARY",milestone:"FAMILY MILESTONE",new_album:"NEW ALBUM",new_photos:"NEW MEMORIES",meaningful:"FAMILY MEMORY",rediscover:"FROM OUR MEMORIES"};
 put($("#memory-reason"),reason[f?.reason||f?.featuredLabel]||"FAMILY MEMORY");
 renderMemoryTitle(animate);renderMemoryDetails();if(animate||!ready)animateMemorySubtitle();
}
function renderMemory(){
 const f=model.featured,slides=memorySlides(),ids=memoryIds(),v2=model.memoryFrame?.version===2;
 const key=JSON.stringify([model.identity,v2?model.memoryFrame.day:f?.id,slides.map(p=>[p.id,p.albumId]),v2?null:f?.coverCrop]);
 if(key!==memoryKey){memoryKey=key;memoryIndex=v2?openingMemoryIndex(slides):0;resetMemoryLayers();scheduleRotation()}
 renderMemoryPresentation();
 const photo=ids[memoryIndex];
 const url=photo?(!v2&&memoryIndex===0&&model.coverURL?safeURL(model.coverURL):"/api/memories/"+encodeURIComponent(photo)+"/thumbnail"):null;
 showMemoryPhoto(url||fallbackMemoryArt,!v2&&memoryIndex===0?f?.coverCrop:null,memoryIndex);
 $(".slideshow-controls").hidden=ids.length<2;
 renderMemoryIndicators();
 $(".memory-topline button").dataset.approvedAction="feature";
 for(const b of $$('[data-action="memory-prev"],[data-action="memory-next"]'))b.disabled=ids.length<2;
}
// Approved two-layer 1200ms crossfade; decode before swap, discard stale loads.
async function showMemoryPhoto(url,crop,index){
 if(url===pendingURL)return;
 if(url===displayedURL){
  // Returning to the current photo must also invalidate an outstanding decode.
  if(pendingURL){photoRequest++;pendingURL=""}
  displayedIndex=index;renderMemoryPresentation();renderMemoryIndicators();return;
 }
 const version=++photoRequest;pendingURL=url;
 const image=new Image();image.src=url;
 try{await image.decode()}catch{
  if(version===photoRequest){pendingURL="";
   if(displayedIndex>=0){memoryIndex=displayedIndex;renderMemoryIndicators()}
   else if(url!==fallbackMemoryArt)showMemoryPhoto(fallbackMemoryArt,null,index);
  }return;
 }
 if(version!==photoRequest||!model)return;
 clearTimeout(fadeTimer);const first=activeLayer<0,next=first?0:1-activeLayer,incoming=layers[next],outgoing=layers[activeLayer];
 incoming.getAnimations?.().forEach(a=>a.cancel());incoming.classList.remove("is-active");incoming.style.transition="none";incoming.style.opacity=first?"1":"0";incoming.style.zIndex="0";incoming.dataset.jnDrift=String(index%3);incoming.style.backgroundImage='url("'+url+'")';
 const settings=cropSettings(crop,incoming.clientWidth/Math.max(1,incoming.clientHeight));incoming.style.backgroundPosition=settings.position;incoming.style.backgroundSize=settings.size;
 if(outgoing){outgoing.style.transition="none";outgoing.style.opacity="1";outgoing.style.zIndex="-1"}
 incoming.getBoundingClientRect();incoming.style.transition="";incoming.classList.add("is-active");incoming.style.opacity="1";
 startLayerKenBurns(incoming,index);
 if(outgoing)fadeTimer=setTimeout(()=>{outgoing.getAnimations?.().forEach(a=>a.cancel());outgoing.classList.remove("is-active");outgoing.style.transition="none";outgoing.style.opacity="0"},1450);
 activeLayer=next;displayedURL=url;displayedIndex=index;pendingURL="";
 renderMemoryPresentation(true);renderMemoryIndicators();jnSyncMemoryMotion();
}
function nextSlide(dir){const ids=memoryIds();if(ids.length>1){memoryIndex=(memoryIndex+dir+ids.length)%ids.length;renderMemory();scheduleRotation()}}
function jnRestoreMemoryChevrons() {
  ['prev', 'next'].forEach(direction => {
    const el = document.getElementById("memory").querySelector(
      '[data-action="memory-' +
      direction + '"] [data-icon]'
    );

    if (!el) return;

    const path = direction === 'prev'
      ? 'M15 5L8 12L15 19'
      : 'M9 5L16 12L9 19';

    el.innerHTML = `
      <svg viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true">
        <path d="${path}"/>
      </svg>
    `;
  });
}

// JN-STEP-04-09-MOTION-LIFECYCLE

let jnMotionVisible = false;

const jnMotionPreference = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
);

function jnSyncMemoryMotion() {
  const frame = document.getElementById('memory');
  if (!frame) return;

  const enabled =
    state.motion === 'cinematic' &&
    !jnMotionPreference.matches;

  const visible =
    jnMotionVisible && !document.hidden;

  frame.dataset.motionPaused =
    visible ? 'false' : 'true';

  const animatedLayers = frame.querySelectorAll(
    '.jn-memory-layer, .jn-memory-lens, .jn-memory-drift, .memory-meta'
  );

  animatedLayers.forEach(layer => {
    layer.getAnimations().forEach(animation => {
      if (!enabled) {
        animation.cancel();
      } else if (!visible) {
        animation.pause();
      } else if (animation.playState === 'paused') {
        animation.play();
      }
    });
  });
  if (enabled && visible && activeLayer >= 0 && layers[activeLayer] && !layers[activeLayer].getAnimations().length) {
    startLayerKenBurns(layers[activeLayer], Math.max(0, displayedIndex));
  }
}

function jnInitMemoryMotion() {
  const frame = document.getElementById('memory');

  if (!frame || frame.dataset.motionReady === 'true') {
    return;
  }

  frame.dataset.motionReady = 'true';

  const checkInView = () => {
    const r = frame.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
  };
  jnMotionVisible = checkInView();

  const observer = new IntersectionObserver(entries => {
    const entry = entries[0];

    jnMotionVisible =
      entry.isIntersecting &&
      entry.intersectionRatio >= 0.05;

    jnSyncMemoryMotion();

  }, { threshold: [0, 0.05, 0.25] });

  observer.observe(frame);

  document.addEventListener(
    'visibilitychange',
    jnSyncMemoryMotion
  );

  jnMotionPreference.addEventListener(
    'change',
    jnSyncMemoryMotion
  );

  const modeObserver = new MutationObserver(
    jnSyncMemoryMotion
  );

  modeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion']
  });

  window.addEventListener('pageshow', jnSyncMemoryMotion);

  jnSyncMemoryMotion();
}

// END JN-STEP-04-09-MOTION-LIFECYCLE

function startMemoryRotation() {
  const frame = document.getElementById('memory');

  if (!frame || frame.dataset.rotationReady === 'true') {
    return;
  }

  frame.dataset.rotationReady = 'true';

  const reduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  );

  let timer = null;
  let visible = false;

  const stop = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const eligible = () =>
    visible &&
    !document.hidden &&
    !reduced.matches &&
    !navigator.connection?.saveData &&
    memoryIds().length > 1;

  const schedule = () => {
    stop();

    if (!eligible()) return;

    const delay =
      state.motion === 'cinematic' ? 20000 : 8000;

    timer = setTimeout(() => {
      timer = null;

      if (!eligible()) return;

      nextSlide(1);
      schedule();
    }, delay);
  };

  const observer = new IntersectionObserver(
    entries => {
      const entry = entries[0];

      visible =
        entry.isIntersecting &&
        entry.intersectionRatio >= 0.05;

      schedule();
    },
    { threshold: [0, 0.05, 0.25] }
  );
  const initRect = frame.getBoundingClientRect();
  visible = initRect.height > 0 && initRect.bottom > 0 && initRect.top < window.innerHeight;

  observer.observe(frame);
  scheduleRotation = schedule;
  stopRotation = stop;
  navigator.connection?.addEventListener?.('change', schedule);

  document.addEventListener(
    'visibilitychange',
    schedule
  );

  reduced.addEventListener('change', schedule);

  const motionObserver = new MutationObserver(schedule);

  motionObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-motion']
  });

  frame.addEventListener('click', event => {
    if (event.target.closest(
      '[data-memory-index], ' +
      '[data-action="memory-prev"], ' +
      '[data-action="memory-next"]'
    )) {
      schedule();
    }
  });

  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', schedule);
}

function renderCalendar(){
 // Exact archived calendar/upcoming renderers consume only the parent snapshot.
 JNCalendarRuntime.setLanguage(state.language);
 JNCalendarRuntime.setData(model);
 JNUpcomingEngine.render();
 const week=JNCalendarRuntime.visibleWeek();
 if(model.calendarLoaded&&week.some(day=>!JNCalendarRuntime.covered(day)&&!JNCalendarRuntime.failed(day)))action("calendar-week",week[0]);
}
function requestVisibleWeek(retry=false){
 const week=JNCalendarRuntime.visibleWeek();
 action(retry?"calendar-week-retry":"calendar-week",week[0]);
}
function renderMembers(){
 const list=$(".member-list"),members=model.members||[],online=members.filter(m=>m.online).length;
 const title=$("#family-title");title.replaceChildren(n("em","",text("Together as a family","တို့မိသားစု")));put($(".jn-family-link-meta"),text(members.length+(members.length===1?" member":" members"),"မိသားစုဝင် "+members.length+" ဦး"));
 const presence=$(".jn-presence-summary");presence.replaceChildren(n("span","jn-presence-dot"),n("span","",text(online+(online===1?" member online":" members online"),"အွန်လိုင်း "+online+" ဦး")));
 list.replaceChildren(...members.slice(0,4).map(m=>{const row=n("button","member-row");row.type="button";row.dataset.approvedAction="family";row.dataset.memberId=m.id||"";row.dataset.memberName=m.name||"";row.dataset.memberRole=m.relationship||"";row.dataset.memberOnline=String(!!m.online);const url=safeURL(m.photo);if(url)row.dataset.memberPhoto=url;row.append(avatar(m.name,m.photo),n("span",""));row.lastChild.append(n("strong","",m.name),n("small","",m.relationship));if(m.online)row.lastChild.lastChild.append(n("i","online"));row.append(n("span","jn-member-chevron"));return row}));
 if(!members.length)list.append(n("p","jn-preview-empty",text("Loading family…","မိသားစုဝင်များ ဖတ်နေသည်…")));
}
function scheduledMealTime(mealNames,events,today){
 // Kitchen records have no time field. Only a matching shared calendar meal can
 // supply it; an unknown or ambiguous time must not be invented.
 const times=new Set((events||[]).filter(e=>e.visibility==="family"&&e.type==="meal"&&e.date===today&&mealNames.includes(e.title)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time||"")).map(e=>e.time));
 if(times.size!==1)return null;
 const [hours,minutes]=[...times][0].split(":").map(Number);
 return {time:(hours%12||12)+":"+String(minutes).padStart(2,"0"),period:hours<12?"AM":"PM"};
}
function familyTaskEvents(events,today){
 return (events||[]).filter(e=>e.visibility==="family"&&e.type==="task"&&e.date>=today).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);
}
function renderRail(){
 const meal=$("#meal-title"),mealNames=model.mealNames||[];
 meal.replaceChildren();
 if(mealNames.length>1)meal.append(n("span",null,mealNames[0]),document.createElement("br"),n("em",null,mealNames.slice(1).join(" · ")));
 else put(meal,mealNames[0]||(model.mealStatus==="loading"?text("Loading meal plan…","ညစာအစီအစဉ် ဖတ်နေသည်…"):model.mealStatus==="unavailable"?text("Meal plan unavailable","ညစာအစီအစဉ် ဖတ်၍မရပါ။"):text("No meal planned","ညစာအစီအစဉ် မရှိသေးပါ")));
 const orbit=$(".meal-orbit"),scheduled=scheduledMealTime(mealNames,model.events,dateKey());orbit.replaceChildren(n("span","",text("TONIGHT","ယနေ့ည")));
 orbit.setAttribute("aria-hidden",String(!scheduled));if(scheduled)orbit.append(n("strong",null,scheduled.time),n("small",null,scheduled.period));
 const shortcuts=$$(".jn-v6-kitchen-action");
 [text("Spin","လှည့်ရွေး"),text("Meal vote","မဲပေး"),text("Shopping","ဈေးဝယ်")].forEach((label,i)=>{put(shortcuts[i]?.querySelector("span"),label);if(shortcuts[i]?.getAttribute("aria-disabled")==="true")shortcuts[i].title=text("Not available yet","မရနိုင်သေးပါ")});
 const wbLabels={note:[text("Note","မှတ်စု")],reminder:[text("Reminder","သတိပေး")],todo:[text("To-do","လုပ်စရာ")]};
 const noteCard=$(".jn-v6-feature-stack .jn-v6-card:not(.jn-v717-tasks)");
 const wbEye=noteCard.querySelector(".eyebrow");if(wbEye)put(wbEye,text("WHITEBOARD","မိသားစု သင်ပုန်း"));
 noteCard.querySelector("h3").replaceChildren(n("span","",text("Family ","မိသားစု ")),n("em","",text("Whiteboard","သင်ပုန်း")));
 noteCard.querySelectorAll(".jn-v6-note,.jn-bound-empty,.jn-notes-list,.jn-wb-preview").forEach(e=>e.remove());
 const wbItems=Array.isArray(model.whiteboard)?model.whiteboard:[];
 const wbCap=matchMedia("(max-width:1199px)").matches?3:2;
 const visibleWb=wbItems.slice(0,wbCap);
 const makeWbChip=item=>{
  const v=n("div","jn-wb-preview"+(item.completed?" is-done":"")+(item.pinned?" is-pinned":""));
  v.dataset.wbId=item.id;
  v.dataset.wbColor=item.color||"cream";
  const top=n("div","jn-wb-preview-top");
  top.append(n("span","jn-wb-kind-tag",(wbLabels[item.kind]||wbLabels.note)[0]));
  if(item.kind==="todo"&&(item.dueDate||item.dueTime))top.append(n("span","jn-wb-due-badge",[item.dueDate?item.dueDate.slice(5):"",item.dueTime||""].filter(Boolean).join(" ")));
  if(item.pinned)top.append(n("span","jn-wb-pin-dot","●"));
  const body=n("p","jn-bound-note",item.body);
  const meta=n("p","jn-v6-meta",item.authorName||"");
  v.append(top,body,meta);
  return v;
 };
 if(matchMedia("(max-width:1199px)").matches&&visibleWb.length){
  const listWrap=n("div","jn-notes-list");
  for(const item of visibleWb)listWrap.append(makeWbChip(item));
  noteCard.querySelector(".jn-v6-action").before(listWrap);
 }else{
  for(const item of visibleWb)noteCard.querySelector(".jn-v6-action").before(makeWbChip(item));
 }
 if(!wbItems.length){
  const msg=model.whiteboardStatus==="loading"?text("Loading whiteboard…","သင်ပုန်း ဖတ်နေသည်…")
   :model.whiteboardStatus==="migration_required"?text("Whiteboard storage not set up yet.","သင်ပုန်း သိမ်းဆည်းမှု မချိတ်ဆက်ရသေးပါ။")
   :model.whiteboardStatus==="unavailable"?text("Whiteboard unavailable.","သင်ပုန်း ဖတ်၍မရပါ။")
   :text("Stick a quick note for the family.","မိသားစုအတွက် မှတ်စုတိုလေး ကပ်ထားပါ။");
  noteCard.querySelector(".jn-v6-action").before(n("p","jn-bound-empty",msg));
 }
 const wbAction=noteCard.querySelector(".jn-v6-action");
 wbAction.dataset.approvedAction="whiteboard-compose";
 put(wbAction.querySelector("span"),text("Stick a note","မှတ်စုကပ်ရန်"));
 const tasks=$(".jn-v717-tasks");tasks.querySelector("h3").replaceChildren(n("span","",text("Family ","မိသားစု ")),n("em","",text("Tasks","လုပ်စရာများ")));tasks.querySelectorAll(".jn-task-row,.jn-bound-empty").forEach(e=>e.remove());
 const plans=familyTaskEvents(model.events,dateKey());
 for(const e of (matchMedia("(max-width:1199px)").matches?plans.slice(0,3):plans)){const row=n("div","jn-task-row");row.append(n("span","jn-task-label",e.title));tasks.querySelector(".jn-v6-action").before(row)}
 if(!plans.length)tasks.querySelector(".jn-v6-action").before(n("p","jn-bound-empty",model.calendarLoaded?text("No scheduled family tasks.","မိသားစုလုပ်စရာ မရှိသေးပါ။"):text("Tasks unavailable.","လုပ်စရာများ ဖတ်၍မရပါ။")));
 put(tasks.querySelector(".jn-v6-action span"),text("View family tasks","မိသားစုလုပ်စရာများ"));
 window.JNFloatingCard?.updateSnapshot?.(model);
}
function renderFeed(){
 const grid=$(".jn-preview-grid"),posts=(model.posts||[]).slice(0,3);grid.style.setProperty("--jn-post-count",posts.length||1);
 grid.replaceChildren(...posts.map(p=>{const card=n("article","jn-preview-post");card.dataset.post=p.id;card.tabIndex=0;card.setAttribute("role","button");if(p.photo&&safeURL(p.photo)){const img=n("img","jn-preview-photo");img.alt="";img.loading="lazy";img.src=safeURL(p.photo);card.append(img)}else{const note=n("div","jn-preview-note");note.append(n("p","",p.text));card.append(note)}
 const meta=n("div","jn-preview-author");meta.append(avatar(p.name,p.avatar,"jn-preview-avatar"),n("span",""));meta.lastChild.append(n("strong","",p.name),n("small","",p.time));card.append(meta);if(p.photo)card.append(n("p","",p.text));return card}));
 if(!posts.length)grid.append(n("p","jn-preview-empty",text("No family posts yet.","မျှဝေမှု မရှိသေးပါ။")));
}
const JN_WMO_TABLE={
 0:{icon:'☀',night:'☾',en:'Clear sky',my:'ကောင်းကင်ကြည်လင်'},
 1:{icon:'🌤',night:'🌙',en:'Mainly clear',my:'အများအားဖြင့် ကြည်လင်'},
 2:{icon:'⛅',night:'☁',en:'Partly cloudy',my:'တိမ်အသင့်အတင့်'},
 3:{icon:'☁',night:'☁',en:'Overcast',my:'တိမ်ထူ'},
 45:{icon:'🌫',night:'🌫',en:'Foggy',my:'မြူဆိုင်း'},
 48:{icon:'🌫',night:'🌫',en:'Rime fog',my:'နှင်းမြူဆိုင်း'},
 51:{icon:'🌦',night:'🌧',en:'Light drizzle',my:'မိုးဖွဲဖွဲ'},
 53:{icon:'🌦',night:'🌧',en:'Drizzle',my:'မိုးဖွဲ'},
 55:{icon:'🌧',night:'🌧',en:'Dense drizzle',my:'မိုးဖွဲထူ'},
 56:{icon:'🌧',night:'🌧',en:'Freezing drizzle',my:'အေးခဲမိုးဖွဲ'},
 57:{icon:'🌧',night:'🌧',en:'Heavy freezing drizzle',my:'အေးခဲမိုးဖွဲထူ'},
 61:{icon:'🌦',night:'🌧',en:'Light rain',my:'မိုးအနည်းငယ်'},
 63:{icon:'🌧',night:'🌧',en:'Rain',my:'မိုးရွာ'},
 65:{icon:'🌧',night:'🌧',en:'Heavy rain',my:'မိုးသည်း'},
 66:{icon:'🌧',night:'🌧',en:'Freezing rain',my:'အေးခဲမိုး'},
 67:{icon:'🌧',night:'🌧',en:'Heavy freezing rain',my:'အေးခဲမိုးသည်း'},
 71:{icon:'🌨',night:'🌨',en:'Light snow',my:'နှင်းအနည်းငယ်'},
 73:{icon:'🌨',night:'🌨',en:'Snow',my:'နှင်းကျ'},
 75:{icon:'❄',night:'❄',en:'Heavy snow',my:'နှင်းထူ'},
 77:{icon:'🌨',night:'🌨',en:'Snow grains',my:'နှင်းမှုန်'},
 80:{icon:'🌦',night:'🌧',en:'Light showers',my:'မိုးရေစက်ကျ'},
 81:{icon:'🌧',night:'🌧',en:'Showers',my:'မိုးရွာသွန်း'},
 82:{icon:'⛈',night:'⛈',en:'Heavy showers',my:'မိုးသည်းထန်'},
 85:{icon:'🌨',night:'🌨',en:'Snow showers',my:'နှင်းမုန်တိုင်းငယ်'},
 86:{icon:'❄',night:'❄',en:'Heavy snow showers',my:'နှင်းမုန်တိုင်း'},
 95:{icon:'⛈',night:'⛈',en:'Thunderstorm',my:'မိုးကြိုးမုန်တိုင်း'},
 96:{icon:'⛈',night:'⛈',en:'Storm with hail',my:'မိုးသီးမုန်တိုင်း'},
 99:{icon:'⛈',night:'⛈',en:'Severe hail storm',my:'မိုးသီးမုန်တိုင်းပြင်း'}
};
function jnWeatherInfo(code,isDay=true){
 const row=JN_WMO_TABLE[code]||JN_WMO_TABLE[3];
 return {icon:isDay===false?row.night:row.icon,en:row.en,my:row.my};
}
window.JNWeatherMeta={info:jnWeatherInfo};
let lastWeatherLocKey="";
function renderWeather(){
 const card=$(".jn-ui001-weather");
 if(!card||!model)return;
 const loc=window.JNAstronomy?.getLocation?.();
 const copy=card.querySelector(".jn-ui001-weather-copy");
 const iconEl=card.querySelector(".jn-ui001-weather-icon");
 if(!copy||!iconEl)return;
 if(loc?.supported&&Number.isFinite(loc.lat)&&Number.isFinite(loc.lng)){
  const wKey=(Math.round(loc.lat*100)/100).toFixed(2)+","+(Math.round(loc.lng*100)/100).toFixed(2)+","+(loc.zone||"auto");
  if(wKey!==lastWeatherLocKey){
   lastWeatherLocKey=wKey;
   action("weather-fetch",{lat:loc.lat,lng:loc.lng,zone:loc.zone,label:loc.label});
  }
 }
 const h2=copy.querySelector("h2"),p=copy.querySelector("p");
 if(!h2||!p)return;
 const w=model.weather,cur=w?.current,st=model.weatherStatus;
 if(cur&&Number.isFinite(cur.temperatureC)){
  const info=jnWeatherInfo(cur.weatherCode,cur.isDay);
  iconEl.textContent=info.icon;
  const label=text(info.en,info.my);
  const temp=Math.round(cur.temperatureC)+"°C";
  put(h2,temp+" · "+label);
  const parts=[model.weatherLocation||loc?.label||text("Local area","လက်ရှိဒေသ")];
  if(Number.isFinite(cur.apparentTemperatureC))parts.push(text("Feels ","ခံစားရ ")+Math.round(cur.apparentTemperatureC)+"°C");
  if(Number.isFinite(cur.rainProbability))parts.push(text("Rain ","မိုး ")+Math.round(cur.rainProbability)+"%");
  if(st==="stale"||w.stale===true)parts.push(text("Cached","သိမ်းထား"));
  put(p,parts.join(" · "));
  card.setAttribute("aria-label",`${temp}, ${label}. ${parts.join(", ")}`);
  return;
 }
 iconEl.textContent="☁";
 put(h2,text("Today's weather","ယနေ့ မိုးလေဝသ"));
 if(loc&&!loc.supported)put(p,text("Location unavailable","တည်နေရာ မရရှိသေးပါ"));
 else if(st==="loading"||st==="idle")put(p,text("Checking weather…","မိုးလေဝသ ဖတ်နေသည်…"));
 else put(p,text("Weather data unavailable","မိုးလေဝသ အချက်အလက် မရရှိသေးပါ"));
}
function render(snapshot){if(!snapshot||!snapshot.identity)return;const same=model?.identity===snapshot.identity;model=snapshot;if(!same){JNCalendarRuntime.goToday();memoryKey="";greetingSignature="";lastWeatherLocKey=""}
 state.language=snapshot.language==="my"?"my":"en";state.themeMode=snapshot.theme==="dark"?"dark":snapshot.theme==="light"?"light":"auto";
 document.documentElement.lang=state.language;document.body.lang="en";if(jnAstronomicalTheme)jnRenderSkyHeading(jnAstronomicalTheme);renderHeader();renderLivingGreeting();renderRooms();renderMemory();renderCalendar();renderMembers();renderRail();renderFeed();renderWeather();applyTheme();
 if(!ready){ready=true;tick();document.body.removeAttribute("data-awaiting-session");jnStartApprovedClock();jnInitMemoryMotion();startMemoryRotation()}
}
function route(e){const el=e.target.closest("button,[data-route],[data-approved-action],.jn-v6-action,[data-post],.brand");if(!el)return;
 const tile=el.closest("[data-route]");if(tile){e.preventDefault();action(tile.dataset.route);return}
 if(el.closest(".brand")){e.preventDefault();scrollTo({top:0,behavior:"smooth"});return}
 if(el.dataset.post){action("hub-post",el.dataset.post);return}
 if(el.dataset.dateIndex!==undefined){JNCalendarRuntime.selectIndex(Number(el.dataset.dateIndex));requestVisibleWeek(true);return}
 if(el.dataset.memoryIndex!==undefined){const index=Number(el.dataset.memoryIndex);if(Number.isInteger(index)&&index>=0&&index<memoryIds().length){memoryIndex=index;renderMemory();scheduleRotation()}return}
 if(el.dataset.motion){setMotion(el.dataset.motion);return}
 if(el.id==="jn-language-toggle"){action("language",state.language==="en"?"my":"en");return}

 if(el.matches(".space-selector")){action("family-selector");return}
 if(el.matches(".profile-button")){setProfileOpen($("#profile-popover").hidden);return}
 if(el.dataset.approvedAction==="whiteboard-compose"){if(matchMedia("(max-width:1199px)").matches&&window.JNFloatingCard?.openWhiteboard){window.JNFloatingCard.openWhiteboard(true);return}window.JNFloatingCard?.openWhiteboardModal?.();return}
 if(el.dataset.approvedAction==="feature"&&model.memoryFrame?.version===2){const photo=displayedMemory();action(photo?"frame-album":"memories",photo?.id);return}
 if(el.matches(".member-row")&&matchMedia("(max-width:1199px)")&&window.JNFloatingCard?.openMember){window.JNFloatingCard.openMember(el);return}
 if(el.dataset.approvedAction){if(el.closest("#profile-popover"))setProfileOpen(false);action(el.dataset.approvedAction,el.dataset.approvedArg);return}
 const what=el.dataset.action;if(what==="memory-prev"||what==="memory-next"){nextSlide(what==="memory-prev"?-1:1);return}
 if(what==="month-prev"||what==="month-next"){JNCalendarRuntime.moveWeek(what==="month-prev"?-1:1);requestVisibleWeek(true);return}
 if(what==="today"){JNCalendarRuntime.goToday();requestVisibleWeek(true);return}
 if(what==="toggle-plan"){action("add-plan",JNCalendarRuntime.selected());return}
 if(el.dataset.popover==="notification-popover"){action("notifications");return}
 if(el.closest(".family-card")){action("family");return}
 if(el.closest(".meal-card")){action("kitchen");return}
 if(el.closest(".jn-ui001-weather")&&!matchMedia("(max-width:1199px)").matches&&window.JNFloatingCard?.openWeatherModal){window.JNFloatingCard.openWeatherModal();return}
 if(el.closest(".jn-preview-footer")){action("hub");return}
 if(el.closest(".upcoming-panel")){if(!el.closest(".jn-card-expanded"))action("calendar");return}
 if(el.closest(".jn-v717-tasks")){if(!el.closest(".jn-card-expanded"))action("calendar");return}
 if(el.closest(".jn-v6-feature-stack")){if(el.closest(".jn-card-expanded,.jn-card-shell"))return;if(!el.closest(".jn-v717-tasks")&&window.JNFloatingCard?.openWhiteboardModal&&!matchMedia("(max-width:1199px)").matches){window.JNFloatingCard.openWhiteboardModal();return}if(!el.closest(".jn-v717-tasks"))return;action("hub");return}
}
function setProfileOpen(open){$("#profile-popover").hidden=!open;$(".profile-button").setAttribute("aria-expanded",String(open))}
function init(){
 const mobile=matchMedia("(max-width:1199px)");
 const syncMobile=()=>{if(mobile.matches)document.documentElement.dataset.jnMobileScreen="home";else delete document.documentElement.dataset.jnMobileScreen;};
 syncMobile();mobile.addEventListener("change",syncMobile);

 const art=$("#memory-image");for(let i=0;i<2;i++){const layer=n("div","jn-memory-layer");layer.setAttribute("aria-hidden","true");art.after(layer);layers.push(layer)}
 jnRestoreMemoryChevrons();applyTheme();
 const menu=$("#profile-popover");menu.classList.add("jn-bound-profile-menu");for(const [a,label] of [["profile","My profile"],["settings","Family settings"],["logout","Sign out"]]){const b=n("button","popover-link",label);b.type="button";b.dataset.approvedAction=a;menu.insertBefore(b,menu.querySelector(".motion-row"))}
 const toggle=$("#jn-theme-toggle"), themeMenu=$("#jn-theme-menu");
 const closeTheme=()=>{themeMenu.hidden=true;toggle.setAttribute("aria-expanded","false")};
 toggle.addEventListener("click",()=>{themeMenu.hidden=!themeMenu.hidden;toggle.setAttribute("aria-expanded",String(!themeMenu.hidden))});
 themeMenu.addEventListener("click",e=>{const option=e.target.closest("[data-theme-choice]");if(!option)return;const mode=option.dataset.themeChoice;if(!["light","auto","dark"].includes(mode))return;if(action("theme",mode==="auto"?"system":mode)){state.themeMode=mode;applyTheme();}syncThemeMenu();closeTheme();toggle.focus()});
 document.addEventListener("pointerdown",e=>{if(!e.target.closest(".jn-theme-picker"))closeTheme()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!themeMenu.hidden){closeTheme();toggle.focus()}});
 syncThemeMenu();
 document.addEventListener("click",route);
 document.addEventListener("jn-approved-visible-week",()=>requestVisibleWeek(true));
 document.addEventListener("pointerdown",e=>{if(!e.target.closest('[data-popover="notification-popover"]'))action("dismiss-notifications")});
 document.addEventListener("click",e=>{if(!e.target.closest(".profile-button,#profile-popover"))setProfileOpen(false)});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(!menu.hidden){setProfileOpen(false);$(".profile-button").focus()}action("dismiss-notifications")}if((e.key==="Enter"||e.key===" ")&&e.target.matches("[data-route],[data-post],[data-approved-action][role=button]:not([aria-disabled=true])")){e.preventDefault();e.target.click()}});
 window.addEventListener("jn-location-updated",()=>{lastWeatherLocKey="";renderWeather()});
 window.addEventListener("pagehide",()=>{jnStopClock();stopRotation();clearTimeout(fadeTimer);photoRequest++});
 window.JoyfulnestApprovedRender=render;bridge()?.ready(window);
}
init();
