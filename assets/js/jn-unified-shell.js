/* JN-UI-004DE-R9: Persistent Shared Theme Sync & Unified Mobile Dock across ALL parent pages.
 * Runs in index.html without changing any backend API, auth, permission, or route logic. */
(()=>{'use strict';
const mq=matchMedia('(max-width:1023px)');
const root=document.documentElement;
const pageIds=['memoriesPage','familyHubPage','familyRoomPage','familyFinancePage','familySettingsPage'];

/* ---------- 1. Shared Theme Sync (strictly mirrors authoritative root.dataset.theme) ---------- */
function syncTheme(){
  const t=root.dataset.theme;
  let resolved;
  if(t==='dark'||t==='night')resolved='dark';
  else if(t==='light'||t==='daylight')resolved='light';
  else{
    let pref='system';
    try{pref=localStorage.getItem('joyfulnest-theme')||'system';}catch{}
    const h=new Date().getHours();
    const autoDark=h<5||h>=19;
    resolved=pref==='dark'?'dark':pref==='light'?'light':(autoDark?'dark':'light');
    root.dataset.theme=resolved;
  }
  root.dataset.jnUnifiedTheme=resolved==='dark'?'night':'daylight';
  // Mirror language attribute cleanly for Myanmar typography rules.
  const my=/^my/i.test(root.lang);
  root.dataset.jnUnifiedLang=my?'my':'en';
  // Keep dynamic placeholders aligned with active language.
  const newAlbumPh=document.getElementById('newMemoryAlbumName');
  if(newAlbumPh)newAlbumPh.placeholder=my?'အယ်လ်ဘမ်အမည်အသစ် (ဥပမာ - ဒီဇင်ဘာ မိသားစုခရီး)':'New album name (e.g. December family trip)';
  const regBtn=document.getElementById('openRegistration');
  if(regBtn)regBtn.textContent=my?'အကောင့်အသစ် ဖွင့်ရန်':'Create an account';
  const gLabel=document.getElementById('googleAuthLabel');
  if(gLabel)gLabel.textContent=my?'Google ဖြင့် ဝင်ရန်':'Sign in with Google';
}

/* ---------- 2. Persistent Mobile Dock (pixel-identical twin to Home's #jn-mobile-dock) ---------- */
const icons={
  home:'<path d="M3 10.5 12 3.8l9 6.7M5.3 9.1v7.2c0 2 3.1 3.7 6.7 3.7s6.7-1.7 6.7-3.7V9.1"/><circle cx="9.7" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.3" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><path d="M7.9 15.8c.3-1.2 1.1-1.9 2.1-1.9.9 0 1.6.5 2 1.1.4-.6 1.1-1.1 2-1.1 1 0 1.8.7 2.1 1.9"/>',
  memories:'<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/><path d="M16.5 9.2c0 1.5.8 2.3 2.3 2.3-1.5 0-2.3.8-2.3 2.3 0-1.5-.8-2.3-2.3-2.3 1.5 0 2.3-.8 2.3-2.3Z" fill="currentColor" stroke="none"/>',
  rooms:'<path d="M3 20h18M4.4 20V9.4a3.8 3.8 0 0 1 7.6 0V20m0-10.6a3.8 3.8 0 1 1 7.6 0V20"/><circle cx="9.8" cy="14.4" r=".85" fill="currentColor" stroke="none"/><circle cx="17.4" cy="14.4" r=".85" fill="currentColor" stroke="none"/>',
  notifications:'<path d="M5.3 17.4h13.4l-1.8-2.9V9.9a4.9 4.9 0 0 0-9.8 0v4.6l-1.8 2.9ZM10.1 20.5c.9.7 2.9.7 3.8 0M4.7 5.7a7.8 7.8 0 0 0-1.3 4.2m15.9-4.2a7.8 7.8 0 0 1 1.3 4.2"/><circle cx="12" cy="3.7" r=".75" fill="currentColor" stroke="none"/>',
  living:'<path d="M5.6 12V9.4A3.4 3.4 0 0 1 9 6h6a3.4 3.4 0 0 1 3.4 3.4V12M3.2 12.5a2 2 0 0 1 4 0v2.3h9.6v-2.3a2 2 0 0 1 4 0v5.2H3.2v-5.2ZM6 17.7v2m12-2v2"/><path d="M10.2 11.3 12 9.5l1.8 1.8L12 13Z" stroke-width="1.1"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  kitchen:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',
  addMemo:'<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1M16.4 9.5v5m-2.5-2.5h5"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/>',
  viewMemo:'<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/>',
  finance:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18m-6 5h3"/>',
  private:'<path d="M5 20V9.5a7 7 0 0 1 14 0V20M3 20h18M10 13v-1.5a2 2 0 0 1 4 0V13"/><rect x="9" y="13" width="6" height="4.5" rx="1.2"/><circle cx="12" cy="15.2" r=".6" fill="currentColor" stroke="none"/>'
};
const labels={
  home:['Home','ပင်မ'],
  memories:['Memories','အမှတ်တရများ'],
  addMemo:['+ Memory','+ အမှတ်တရ'],
  viewMemo:['View Memory','ကြည့်ရန်'],
  rooms:['Rooms','အခန်းများ'],
  notifications:['Notifications','အသိပေးချက်များ'],
  living:['Living','ဧည့်ခန်း'],
  private:['Private','ကိုယ်ပိုင်'],
  kitchen:['Kitchen','မီးဖိုချောင်'],
  finance:['Finance','ငွေကြေး'],
  calendar:['Calendar','ပြက္ခဒိန်']
};
const isMM=()=>/^my/i.test(root.lang);
const tr=k=>(labels[k]||['',''])[isMM()?1:0];

const topbar=document.createElement('header');
topbar.id='jn-unified-topbar';
topbar.hidden=true;
topbar.setAttribute('aria-label','Joyfulnest header');
topbar.innerHTML=`
  <button type="button" class="jn-ut-brand" aria-label="Joyfulnest home">
    <img class="jn-ut-logo-symbol" src="./assets/v8/branding/desktop-symbol.png" alt="" aria-hidden="true">
    <img class="jn-ut-logo-wordmark" src="./assets/v8/branding/desktop-wordmark.png" alt="Joyfulnest">
  </button>
  <nav class="jn-ut-nav" aria-label="Primary navigation">
    <button type="button" data-ut-route="home"></button>
    <button type="button" data-ut-route="memories"></button>
    <button type="button" data-ut-route="living"></button>
    <span class="jn-ut-rooms-wrap">
      <button type="button" data-ut-rooms-toggle="1" aria-expanded="false"></button>
      <div class="jn-ut-rooms-menu" hidden role="menu">
        <button type="button" data-ut-route="calendar"></button>
        <button type="button" data-ut-route="kitchen"></button>
        <button type="button" data-ut-route="private"></button>
        <button type="button" data-ut-route="finance"></button>
      </div>
    </span>
  </nav>
  <div class="jn-ut-actions">
    <button type="button" class="jn-ut-space" aria-label="Family space">
      <span class="jn-ut-dot" aria-hidden="true"></span>
      <span class="jn-ut-space-name">Family</span>
      <span class="jn-ut-chev" aria-hidden="true">⌄</span>
    </button>
    <button type="button" class="jn-ut-bell" aria-label="Notifications">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
    </button>
    <button type="button" class="jn-ut-avatar" aria-label="Open profile" aria-expanded="false"></button>
  </div>
  <div class="jn-ut-popover" hidden role="menu">
    <div class="jn-ut-pop-head"><strong class="jn-ut-pop-name"></strong><small class="jn-ut-pop-role"></small></div>
    <div class="jn-ut-pop-row">
      <span class="jn-ut-pop-label" data-pop-label="lang"></span>
      <div class="jn-ut-pop-pills">
        <button type="button" data-pop-lang="my">မြန်မာ</button>
        <button type="button" data-pop-lang="en">EN</button>
      </div>
    </div>
    <div class="jn-ut-pop-row">
      <span class="jn-ut-pop-label" data-pop-label="theme"></span>
      <button type="button" class="jn-ut-pop-toggle" data-pop-action="theme"></button>
    </div>
    <button type="button" class="jn-ut-pop-item" data-pop-action="settings"></button>
    <button type="button" class="jn-ut-pop-item is-danger" data-pop-action="logout"></button>
  </div>
`;
const utPopover=topbar.querySelector('.jn-ut-popover');
const utAvatarBtn=topbar.querySelector('.jn-ut-avatar');
const utRoomsMenu=topbar.querySelector('.jn-ut-rooms-menu');
const utRoomsToggle=topbar.querySelector('[data-ut-rooms-toggle]');
const utBellBtn=topbar.querySelector('.jn-ut-bell');
const closeTopPopover=()=>{
  utPopover.hidden=true;utAvatarBtn.setAttribute('aria-expanded','false');
  if(utRoomsMenu)utRoomsMenu.hidden=true;
  if(utRoomsToggle)utRoomsToggle.setAttribute('aria-expanded','false');
};

topbar.querySelector('.jn-ut-brand').addEventListener('click',()=>{closeTopPopover();goHome();});
utRoomsToggle?.addEventListener('click',e=>{
  e.stopPropagation();
  const next=utRoomsMenu.hidden;
  closeTopPopover();
  utRoomsMenu.hidden=!next;
  utRoomsToggle.setAttribute('aria-expanded',String(next));
});
utBellBtn?.addEventListener('click',e=>{
  e.stopPropagation();
  closeTopPopover();
  const bell=document.querySelector('#jnHomeHeaderGroup .jn-notification-launch');
  if(bell){
    const prePanel=document.querySelector('body>.jn-notification-inbox');
    if(prePanel){prePanel.classList.remove('jn-inbox-docked');prePanel.classList.add('jn-inbox-desktop-top');}
    bell.click();
    const openPanel=document.querySelector('body>.jn-notification-inbox:not([hidden])');
    if(openPanel){
      openPanel.classList.remove('jn-inbox-docked');
      openPanel.classList.add('jn-inbox-desktop-top');
    }
  }
});
topbar.querySelector('.jn-ut-space').addEventListener('click',()=>{
  closeTopPopover();
  if(typeof window.JoyfulnestSettings?.open==='function')window.JoyfulnestSettings.open('general');
  else location.hash='#family/settings/general';
});
for(const navBtn of topbar.querySelectorAll('[data-ut-route]')){
  navBtn.addEventListener('click',()=>{
    const r=navBtn.dataset.utRoute;
    closeTopPopover();
    if(r==='home')goHome();
    else goRoute(r);
  });
}
utAvatarBtn.addEventListener('click',e=>{
  e.stopPropagation();
  const next=utPopover.hidden;
  utPopover.hidden=!next;
  utAvatarBtn.setAttribute('aria-expanded',String(next));
});
topbar.querySelectorAll('[data-pop-lang]').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const code=btn.dataset.popLang;
    document.querySelector(`.language-button[data-language="${code}"]`)?.click();
    syncDock();
  });
});
topbar.querySelector('[data-pop-action="theme"]').addEventListener('click',()=>{
  const tBtn=document.querySelector('.theme-button');
  if(tBtn)tBtn.click();
  else if(typeof window.JoyfulnestGuestTheme==='function')window.JoyfulnestGuestTheme(root.dataset.theme==='dark'?'light':'dark');
  syncDock();
});
topbar.querySelector('[data-pop-action="settings"]').addEventListener('click',()=>{
  closeTopPopover();
  if(typeof window.JoyfulnestSettings?.open==='function')window.JoyfulnestSettings.open('general');
  else location.hash='#family/settings/general';
});
topbar.querySelector('[data-pop-action="logout"]').addEventListener('click',()=>{
  closeTopPopover();
  document.getElementById('logoutButton')?.click();
});

function syncTopbar(u,page,showBar){
  topbar.hidden=!showBar;
  document.body.classList.toggle('jn-unified-topbar-visible',showBar);
  if(!showBar){closeTopPopover();return;}
  const my=isMM();
  const famName=u?.familyName||'Family';
  topbar.querySelector('.jn-ut-space-name').textContent=famName;
  const displayName=u?.displayName||u?.name||'Member';
  const initial=displayName.trim().charAt(0).toUpperCase()||'J';
  const photoUrl=window.JoyfulnestSpace?.profilePhotoUrl?.()||null;
  if(window.JoyfulnestSpace?.media)window.JoyfulnestSpace.media(utAvatarBtn,photoUrl,initial);
  else utAvatarBtn.textContent=initial;
  topbar.querySelector('.jn-ut-pop-name').textContent=displayName;
  topbar.querySelector('.jn-ut-pop-role').textContent=u?.role==='owner'?(my?'မိသားစုပိုင်ရှင်':'Family Owner'):u?.role==='family_admin'?(my?'စီမံခန့်ခွဲသူ':'Admin'):(my?'မိသားစုဝင်':'Member');
  topbar.querySelector('[data-pop-label="lang"]').textContent=my?'ဘာသာစကား':'Language';
  topbar.querySelector('[data-pop-label="theme"]').textContent=my?'အပြင်အဆင်':'Appearance';
  const isDark=root.dataset.jnUnifiedTheme==='night';
  topbar.querySelector('[data-pop-action="theme"]').textContent=isDark?(my?'☀ အလင်းသို့':'☀ Switch to Light'):(my?'☾ အမှောင်သို့':'☾ Switch to Dark');
  topbar.querySelector('[data-pop-action="settings"]').textContent=my?'ဆက်တင်များ':'Settings';
  topbar.querySelector('[data-pop-action="logout"]').textContent=my?'အကောင့်မှ ထွက်မည်':'Sign out';
  for(const b of topbar.querySelectorAll('[data-pop-lang]')){
    b.classList.toggle('is-active',(b.dataset.popLang==='my')===my);
  }
  const navMap={home:my?'ပင်မ':'Home',memories:my?'အမှတ်တရများ':'Memories',living:my?'ဧည့်ခန်း':'Living Room',calendar:my?'ပြက္ခဒိန်':'Calendar',kitchen:my?'မီးဖိုချောင်':'Dining & Kitchen',private:my?'ကိုယ်ပိုင်':'Private Rooms',finance:my?'ငွေကြေး':'Family Finance'};
  const activeKey=page==='memoriesPage'?'memories':page==='familyHubPage'?'living':(page==='familyRoomPage'||page==='familyFinancePage'?'rooms':null);
  if(utRoomsToggle){
    utRoomsToggle.textContent=(my?'အခန်းများ':'Rooms')+' ⌄';
    utRoomsToggle.classList.toggle('is-active',activeKey==='rooms');
  }
  const canFin=typeof window.homeCanFinance==='function'?window.homeCanFinance(u):!document.getElementById('familyHomeFinance')?.hidden;
  for(const b of topbar.querySelectorAll('[data-ut-route]')){
    b.textContent=navMap[b.dataset.utRoute];
    b.classList.toggle('is-active',b.dataset.utRoute===activeKey);
    if(b.dataset.utRoute==='finance')b.hidden=!canFin;
  }
  const hdrBell=document.querySelector('#jnHomeHeaderGroup .jn-notification-launch');
  if(utBellBtn)utBellBtn.dataset.unread=String(!!hdrBell?.dataset.unread);
}

const dock=document.createElement('nav');
dock.id='jn-unified-dock';
dock.hidden=true;
dock.setAttribute('aria-label','Family navigation');
const slider=document.createElement('div');
slider.className='jn-ud-slider';slider.hidden=true;
const track=document.createElement('div');
track.className='jn-ud-track';
slider.append(track);
const bar=document.createElement('div');
bar.className='jn-ud-bar';
dock.append(slider,bar);

let opened=null;
function closeSlider(){opened=null;slider.hidden=true;paintLabels();}
function makeBtn(k,withLabel=false){
  const b=document.createElement('button');
  b.type='button';b.dataset.key=k;
  b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.rooms}</svg>`;
  if(withLabel)b.append(document.createElement('span'));
  return b;
}
function paintLabels(){
  const page=activePage();
  const activeTab=page==='memoriesPage'?'memories'
    :(page==='familyHubPage'||page==='familyRoomPage'||page==='familyFinancePage')?'rooms'
    :null;
  for(const b of dock.querySelectorAll('button')){
    const k=b.dataset.key;
    b.setAttribute('aria-label',tr(k));
    const span=b.querySelector('span');
    if(span)span.textContent=tr(k);
    if(k==='rooms'||k==='memories'||k==='notifications')b.setAttribute('aria-expanded',String(opened===k));
  }
  for(const b of bar.querySelectorAll('button')){
    const isAct=b.dataset.key===activeTab;
    const isOpen=b.dataset.key===opened;
    b.classList.toggle('is-active',isAct&&!opened);
    b.classList.toggle('is-open',isOpen);
    if(isAct&&!opened)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }
}
function goHome(){
  closeSlider();
  const backs=['backFromMemories','backToDashboard','backFromFamilyRoom','backFromFamilyFinance','backFromFamilySettings'];
  for(const id of backs){
    const el=document.getElementById(id);
    if(el&&!el.hidden&&el.offsetParent!==null){el.click();return;}
  }
  if(typeof window.showDashboard==='function')window.showDashboard(window.currentJoyfulnestUser);
  else location.hash='';
}
function goRoute(key){
  closeSlider();
  if(key==='memories'||key==='viewMemo'){
    if(typeof window.showMemories==='function')window.showMemories();
    else document.querySelector('#familyHomeRooms [data-open-memories]')?.click();
  }else if(key==='addMemo'){
    if(typeof window.showMemories==='function')window.showMemories();
    else document.querySelector('#familyHomeRooms [data-open-memories]')?.click();
    setTimeout(()=>{
      const upload=document.getElementById('openMemoryUpload');
      if(upload&&!upload.hidden&&upload.offsetParent!==null)upload.click();
      else document.getElementById('createMemoryAlbum')?.click();
    },180);
  }else if(key==='living'){
    if(typeof window.showFamilyHub==='function')window.showFamilyHub();
    else document.querySelector('#familyHomeRooms [data-open-family-hub]')?.click();
  }else if(key==='calendar'||key==='kitchen'){
    window.JoyfulnestRooms?.open?.(key);
  }else if(key==='private'){
    window.JoyfulnestRooms?.open?.('personal');
  }else if(key==='finance'){
    if(typeof window.showFamilyFinance==='function')window.showFamilyFinance();
    else document.getElementById('familyHomeFinance')?.click();
  }else if(key==='notifications'){
    const bell=document.querySelector('#jnHomeHeaderGroup .jn-notification-launch');
    if(bell){
      const panel=document.querySelector('body>.jn-notification-inbox');
      const bellHidden=bell.offsetParent===null;
      if(panel){
        panel.classList.toggle('jn-inbox-docked',bellHidden);
        if(bellHidden)panel.style.transform='';
      }
      bell.click();
      // Keep docked positioning after synchronous click handler runs.
      const openPanel=document.querySelector('body>.jn-notification-inbox:not([hidden])');
      if(openPanel){
        openPanel.classList.toggle('jn-inbox-docked',bellHidden);
        if(bellHidden)openPanel.style.transform='';
        // Wire dynamic top & bottom scroll-edge fade opacity (newest item at bottom stays crisp & bright).
        const list=openPanel.querySelector('div');
        if(list){
          const updateNotifFade=()=>{
            const overflow=list.scrollHeight>list.clientHeight+2;
            const atTop=list.scrollTop<=2;
            const atBottom=list.scrollTop+list.clientHeight>=list.scrollHeight-2;
            list.classList.toggle('jn-notif-fade-top',overflow&&!atTop);
            list.classList.toggle('jn-notif-fade-bottom',overflow&&!atBottom);
          };
          if(!list.dataset.jnFadeBound){
            list.dataset.jnFadeBound='1';
            list.addEventListener('scroll',updateNotifFade,{passive:true});
            new MutationObserver(()=>requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;updateNotifFade();})).observe(list,{childList:true});
          }
          requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;updateNotifFade();});
        }
      }
    }
  }
}
function toggleGroup(groupName,items){
  if(opened===groupName){closeSlider();return;}
  opened=groupName;
  slider.dataset.group=groupName;
  track.replaceChildren();
  const u=window.currentJoyfulnestUser;
  const visible=items.filter(k=>k!=='finance'||(typeof window.homeCanFinance==='function'?window.homeCanFinance(u):!document.getElementById('familyHomeFinance')?.hidden));
  track.dataset.cols=String(visible.length);
  for(const k of visible){
    const b=makeBtn(k,true);
    b.addEventListener('click',()=>goRoute(k));
    track.append(b);
  }
  slider.hidden=false;
  paintLabels();
}
function formatDockNotifTitle(n){
  const my=isMM();
  if(n.type==='family_post')return (n.familyName?n.familyName+' · ':'')+(n.actorName||'')+' · '+(my?'မိသားစု ပို့စ်အသစ်':'New family post');
  if(n.type==='memory_upload')return (n.familyName?n.familyName+' · ':'')+(n.actorName||'')+' · '+(my?'အမှတ်တရအသစ်များ — ':'New memories in ')+(n.albumName||'');
  if(n.type==='memory_comment')return (n.familyName?n.familyName+' · ':'')+(my?'အမှတ်တရတွင် မှတ်ချက်အသစ်':'New memory comment');
  if(n.type==='join_request')return (n.actorName||'')+' · '+(my?'မိသားစုဝင်ခွင့် တောင်းဆိုမှု':'Family join request');
  if(n.type==='join_approved')return my?'ဝင်ခွင့် အတည်ပြုပြီးပါပြီ':'Your request was approved';
  if(n.type==='join_declined')return my?'ဝင်ခွင့် တောင်းဆိုမှု ငြင်းပယ်ခံရပါသည်':'Your request was declined';
  return my?'အသိပေးချက်အသစ်':'New notification';
}
async function toggleDockNotifications(){
  if(opened==='notifications'){closeSlider();return;}
  opened='notifications';
  slider.dataset.group='notifications';
  track.dataset.cols='1';
  track.replaceChildren();
  const wrap=document.createElement('div');wrap.className='jn-ud-notif-wrap';
  const head=document.createElement('div');head.className='jn-ud-notif-head';head.textContent=tr('notifications');
  const list=document.createElement('div');list.className='jn-ud-notif-list';
  const loading=document.createElement('p');loading.className='jn-ud-notif-empty';loading.textContent=isMM()?'ခေါ်ယူနေသည်…':'Loading…';
  list.append(loading);wrap.append(head,list);track.append(wrap);slider.hidden=false;paintLabels();
  try{
    const res=await fetch('/api/auth/notifications',{credentials:'same-origin',cache:'no-store'});
    if(opened!=='notifications')return;
    const data=await res.json().catch(()=>({}));
    list.replaceChildren();
    const items=Array.isArray(data.items)?data.items:[];
    if(!items.length){
      const empty=document.createElement('p');empty.className='jn-ud-notif-empty';
      empty.textContent=isMM()?'အသိပေးချက်အသစ် မရှိပါ။':"You're all caught up.";
      list.append(empty);return;
    }
    for(const n of items){
      const row=document.createElement('button');row.type='button';row.className='jn-ud-notif-row';
      row.textContent=(!n.read?'● ':'')+formatDockNotifTitle(n);
      row.addEventListener('click',async()=>{
        closeSlider();
        try{
          if(n.type==='family_post'||n.type==='memory_upload'||n.actionRequired){
            await window.JoyfulnestNotificationRouter?.open?.(n);
          }
          await fetch('/api/auth/notifications',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:n.id,relatedIds:n.relatedIds})});
        }catch{}
      });
      list.append(row);
    }
    const updateFade=()=>{
      const ov=list.scrollHeight>list.clientHeight+2;
      list.classList.toggle('jn-notif-fade-top',ov&&list.scrollTop>2);
      list.classList.toggle('jn-notif-fade-bottom',ov&&list.scrollTop+list.clientHeight<list.scrollHeight-2);
    };
    list.addEventListener('scroll',updateFade,{passive:true});
    requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;updateFade();});
  }catch{
    if(opened!=='notifications')return;
    list.replaceChildren();
    const err=document.createElement('p');err.className='jn-ud-notif-empty';
    err.textContent=isMM()?'အသိပေးချက်များ ဖတ်၍မရပါ။':'Could not load notifications.';
    list.append(err);
  }
}
for(const k of ['home','memories','rooms','notifications']){
  const b=makeBtn(k);
  b.addEventListener('click',()=>{
    if(k==='home')goHome();
    else if(k==='memories')toggleGroup('memories',['addMemo','viewMemo']);
    else if(k==='rooms')toggleGroup('rooms',['living','private','kitchen','finance']);
    else void toggleDockNotifications();
  });
  bar.append(b);
}

function activePage(){
  const dash=document.getElementById('dashboard');
  const settings=document.getElementById('familySettingsPage');
  if(settings&&!settings.hidden&&dash&&!dash.hidden)return 'settings';
  for(const id of ['memoriesPage','familyHubPage','familyRoomPage','familyFinancePage']){
    const el=document.getElementById(id);
    if(el&&!el.hidden)return id;
  }
  return null;
}
function homeIframeVisible(){
  const f=document.getElementById('jn-approved-home');
  return !!(f&&f.style.visibility==='visible');
}
function syncDock(){
  syncTheme();
  const u=window.currentJoyfulnestUser;
  const page=activePage();
  const modalOpen=!!document.querySelector('dialog[open], .jn-mem-viewer, .memory-lightbox:not([hidden]), #memoryUploadNote:not([hidden]), #memory-book-modal:not([hidden]), #driveConnectOverlay:not([hidden]), #memoryAlbumEditor:not([hidden])');
  // Top header bar shows on ALL inner pages (Mobile, Tablet & Desktop).
  // Bottom dock (#jn-unified-dock) ONLY shows on Mobile/Tablet (<=1023px) — NEVER on Desktop!
  const onInnerPage=!!u&&u.role!=='guest'&&!!page&&!homeIframeVisible();
  if(!homeIframeVisible()&&!modalOpen&&document.body.style.overflow==='hidden'){
    document.body.style.overflow='';
  }
  const showDock=onInnerPage&&mq.matches&&!modalOpen;
  dock.hidden=!showDock;
  syncTopbar(u,page,onInnerPage&&!modalOpen);
  document.body.classList.toggle('jn-unified-dock-visible',onInnerPage&&mq.matches);
  if(!showDock){
    closeSlider();
    const cover=document.querySelector('#memoryHeroCoverControls details[open]');
    if(cover)cover.open=false;
    if(!onInnerPage)return;
  }
  if(page!=='memoriesPage'){
    const cover=document.querySelector('#memoryHeroCoverControls details[open]');
    if(cover)cover.open=false;
  }

  // Highlight active tab matching current inner page (never keep Home highlighted on inner pages).
  const activeTab=page==='memoriesPage'?'memories'
    :(page==='familyHubPage'||page==='familyRoomPage'||page==='familyFinancePage')?'rooms'
    :null;
  for(const b of bar.querySelectorAll('button')){
    const isAct=b.dataset.key===activeTab;
    const isOpen=b.dataset.key===opened;
    b.classList.toggle('is-active',isAct&&!opened);
    b.classList.toggle('is-open',isOpen);
    if(isAct&&!opened)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  }

  // Mirror unread notification badge dot from parent header.
  const bell=document.querySelector('#jnHomeHeaderGroup .jn-notification-launch');
  const dockBell=bar.querySelector('[data-key="notifications"]');
  if(dockBell)dockBell.dataset.unread=String(!!bell?.dataset.unread);
  paintLabels();
}

function init(){
  document.body.prepend(topbar);
  document.body.append(dock);
  const obs=new MutationObserver(syncDock);
  for(const id of ['dashboard','publicContent','loginPage','memoryUploadNote','memory-book-modal','driveConnectOverlay','memoryAlbumEditor',...pageIds]){
    const el=document.getElementById(id);
    if(el)obs.observe(el,{attributes:true,attributeFilter:['hidden','style','open']});
  }
  obs.observe(root,{attributes:true,attributeFilter:['lang','data-theme']});
  window.addEventListener('jn-theme-change',syncDock);
  let observedFrame=null;
  const watchFrame=()=>{
    const f=document.getElementById('jn-approved-home');
    if(f&&f!==observedFrame){observedFrame=f;obs.observe(f,{attributes:true,attributeFilter:['style','hidden']});}
    else if(!f)observedFrame=null;
  };
  const bodyObs=new MutationObserver(()=>{watchFrame();syncDock();});
  bodyObs.observe(document.body,{childList:true,attributes:true,attributeFilter:['class']});
  watchFrame();
  const initialCover=document.querySelector('#memoryHeroCoverControls details[open]');
  if(initialCover)initialCover.open=false;
  document.addEventListener('pointerdown',e=>{
    if(opened&&!dock.contains(e.target))closeSlider();
    if((!utPopover.hidden||!utRoomsMenu.hidden)&&!topbar.contains(e.target))closeTopPopover();
    const cover=document.querySelector('#memoryHeroCoverControls details[open]');
    if(cover&&!cover.contains(e.target))cover.open=false;
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      if(opened)closeSlider();
      if(!utPopover.hidden||!utRoomsMenu.hidden)closeTopPopover();
      const cover=document.querySelector('#memoryHeroCoverControls details[open]');
      if(cover)cover.open=false;
    }
  });
  window.addEventListener('jn-session-change',syncDock);
  window.addEventListener('hashchange',syncDock);
  mq.addEventListener('change',syncDock);
  setInterval(()=>{if(!document.hidden)syncTheme();},60000);
  syncDock();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
else init();
})();
