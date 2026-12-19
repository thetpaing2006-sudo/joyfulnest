(()=>{
'use strict';
const mq=matchMedia('(max-width:1199px)'), root=document.documentElement, home=document.querySelector('#top'), header=document.querySelector('#site-header');
if(!home||!header||document.querySelector('#jn-mobile-dock'))return;
const icons={home:'<path d="M3 10.5 12 3.8l9 6.7M5.3 9.1v7.2c0 2 3.1 3.7 6.7 3.7s6.7-1.7 6.7-3.7V9.1"/><circle cx="9.7" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.3" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><path d="M7.9 15.8c.3-1.2 1.1-1.9 2.1-1.9.9 0 1.6.5 2 1.1.4-.6 1.1-1.1 2-1.1 1 0 1.8.7 2.1 1.9"/>',memories:'<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/><path d="M16.5 9.2c0 1.5.8 2.3 2.3 2.3-1.5 0-2.3.8-2.3 2.3 0-1.5-.8-2.3-2.3-2.3 1.5 0 2.3-.8 2.3-2.3Z" fill="currentColor" stroke="none"/>',rooms:'<path d="M3 20h18M4.4 20V9.4a3.8 3.8 0 0 1 7.6 0V20m0-10.6a3.8 3.8 0 1 1 7.6 0V20"/><circle cx="9.8" cy="14.4" r=".85" fill="currentColor" stroke="none"/><circle cx="17.4" cy="14.4" r=".85" fill="currentColor" stroke="none"/>',notifications:'<path d="M5.3 17.4h13.4l-1.8-2.9V9.9a4.9 4.9 0 0 0-9.8 0v4.6l-1.8 2.9ZM10.1 20.5c.9.7 2.9.7 3.8 0M4.7 5.7a7.8 7.8 0 0 0-1.3 4.2m15.9-4.2a7.8 7.8 0 0 1 1.3 4.2"/><circle cx="12" cy="3.7" r=".75" fill="currentColor" stroke="none"/>',living:'<path d="M5.6 12V9.4A3.4 3.4 0 0 1 9 6h6a3.4 3.4 0 0 1 3.4 3.4V12M3.2 12.5a2 2 0 0 1 4 0v2.3h9.6v-2.3a2 2 0 0 1 4 0v5.2H3.2v-5.2ZM6 17.7v2m12-2v2"/><path d="M10.2 11.3 12 9.5l1.8 1.8L12 13Z" stroke-width="1.1"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',kitchen:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',finance:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18m-6 5h3"/>',private:'<path d="M5 20V9.5a7 7 0 0 1 14 0V20M3 20h18M10 13v-1.5a2 2 0 0 1 4 0V13"/><rect x="9" y="13" width="6" height="4.5" rx="1.2"/><circle cx="12" cy="15.2" r=".6" fill="currentColor" stroke="none"/>'};
const names={home:['Home','ပင်မ'],memories:['Memories','အမှတ်တရများ'],rooms:['Rooms','အခန်းများ'],notifications:['Notifications','အသိပေးချက်များ'],living:['Living Room','ဧည့်ခန်း'],calendar:['Family Calendar','မိသားစု ပြက္ခဒိန်'],kitchen:['Dining & Kitchen','ထမင်းစားခန်းနှင့် မီးဖိုချောင်'],finance:['Family Finance','မိသားစု ငွေကြေး'],private:['Private Rooms','ကိုယ်ပိုင်အခန်းများ']};
const isMyanmar=()=>{const active=document.getElementById('jn-language-toggle')?.dataset.current;return active==='my'||(active!=='en'&&/^my(?:-|$)/i.test(root.lang));};
const label=k=>names[k][isMyanmar()?1:0], svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const dock=document.createElement('nav');dock.id='jn-mobile-dock';dock.setAttribute('aria-label','Mobile navigation');
const slider=document.createElement('div');slider.className='jn-hm-slider';slider.hidden=true;const track=document.createElement('div');track.className='jn-hm-track';slider.append(track);
const bar=document.createElement('div');bar.className='jn-hm-bar';dock.append(slider,bar);document.body.append(dock);
function syncDockReserve(){
  if(!mq.matches){root.style.removeProperty('--jn-hm-dock-height');return;}
  const height=Math.ceil(dock.getBoundingClientRect().height);
  if(height>0)root.style.setProperty('--jn-hm-dock-height',height+'px');
}
if(typeof ResizeObserver==='function')new ResizeObserver(syncDockReserve).observe(dock);
mq.addEventListener('change',syncDockReserve);

const panel=document.createElement('section');panel.id='jn-hm-preview';panel.hidden=true;home.append(panel);
/* JN-HM023-DUAL-ACTIONS */
icons.addMemo='<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1M16.4 9.5v5m-2.5-2.5h5"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/>';
names.addMemo=['Add Memo','အမှတ်တရ ထည့်ရန်'];
names.viewMemo=['View Memo','အမှတ်တရ ကြည့်ရန်'];
icons.viewMemo=icons.memories;
let current='home', opened=null;
const positions=new Map(), groups={memories:['addMemo','viewMemo'],rooms:['living','private']};
/* JN-HM025 — reversible Home presentation. No clones, no post mutations. */
const homeMoves=new Map(), homeTileAttrs=new Map();
/* JN-HM027 — Living Home trial. Existing nodes and data; no backend changes. */
let livingHomeTrial=null, livingTransitionBusy=false, livingOrigin=null;
const livingRouteLabels={calendar:['Calendar','ပြက္ခဒိန်'],kitchen:['Tonight’s meal','ညစာ'],family:['Our family','မိသားစု'],spaces:['More spaces','အခြားနေရာများ'],familyConnect:['Family Connect','မိသားစုချိတ်ဆက်ရန်'],memories:['Memories','အမှတ်တရများ']};
function livingLabel(k){const pair=livingRouteLabels[k]||[label(k),label(k)];return mobileCopy(pair[0],pair[1]);}
function livingDestination(k){
 const select={home:'.today-column',calendar:'#agenda',kitchen:'.meal-card',family:'.family-card',spaces:'#jn-v702-spaces',familyConnect:'#jn-hm-preview',memories:'#memory',living:'#feed'};
 return select[k]?home.querySelector(select[k]):null;
}
function clearLivingName(node,prior){
 if(node)node.style.viewTransitionName=prior||'';
}
function enterLivingRoute(k,source=null){
 if(!mq.matches||livingTransitionBusy||current===k)return;
 const oldScreen=current, returning=k==='home'&&livingOrigin?.route===oldScreen;
 let from=source||(returning?livingDestination(oldScreen):null);
 const key=returning?livingOrigin.key:(source?.dataset.livingRoute||k);
 if(oldScreen==='home'&&source)livingOrigin={route:k,key};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const eligible=!!from&&from.getClientRects().length&&root.dataset.motion==='cinematic'&&!reduced&&typeof document.startViewTransition==='function';
 if(!eligible){go(k);if(k==='home')livingOrigin=null;return;}
 livingTransitionBusy=true;
 const oldName=from.style.viewTransitionName;
 let to=null,toName='';
 let transition;
 const update=()=>{
  clearLivingName(from,oldName);
  go(k);
  to=returning?(key==='memories'?livingDestination('memories'):livingHomeTrial?.cards.get(key)||livingDestination('home')):livingDestination(k);
  if(to&&to.getClientRects().length){toName=to.style.viewTransitionName;to.style.viewTransitionName='jn-living-card';}
  if(k==='home')livingOrigin=null;
 };
 try{
  from.style.viewTransitionName='jn-living-card';
  transition=document.startViewTransition(update);
 }catch(error){
  clearLivingName(from,oldName);livingTransitionBusy=false;if(current!==k)go(k);return;
 }
 transition.finished.catch(()=>{}).finally(()=>{
  clearLivingName(from,oldName);clearLivingName(to,toName);livingTransitionBusy=false;
 });
}
function livingText(node){
 if(!node)return '';
 return [...node.childNodes].map(n=>n.textContent.trim()).filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
}
function updateLivingTrial(){
 const t=livingHomeTrial;if(!t)return;
 const agendaTitle=livingText(home.querySelector('#agenda-title'));
 const agendaList=home.querySelector('#agenda-list');
 const count=agendaList?.querySelectorAll('.agenda-item').length||0;
 const mealTitle=livingText(home.querySelector('#meal-title'));
 const mealOrbit=home.querySelector('.meal-orbit');
 const time=[livingText(mealOrbit?.querySelector('strong')),livingText(mealOrbit?.querySelector('small'))].filter(Boolean).join(' ');
 const available=(node)=>!!node&&!node.closest('[hidden],[aria-hidden="true"],[inert]');
 const agenda=home.querySelector('#agenda'),meal=home.querySelector('.meal-card');
 const spaces=home.querySelector('#jn-v702-spaces');
 const allowed={calendar:t.allowed.calendar&&available(agenda),kitchen:t.allowed.kitchen&&available(meal),family:t.allowed.family&&available(home.querySelector('.family-card')),familyConnect:t.allowed.family&&available(home.querySelector('.family-card')),spaces:t.allowed.spaces&&available(spaces)};
 const data={
  calendar:[livingLabel('calendar'),agendaTitle||'',count?mobileCopy(count+(count===1?' plan':' plans'),'အစီအစဉ် '+count+' ခု'):''],
  kitchen:[livingLabel('kitchen'),mealTitle||'',time],
  family:[livingLabel('family'),'',''],
  familyConnect:[livingLabel('familyConnect'),'',''],
  spaces:[livingLabel('spaces'),'','']
 };
 const hour=new Date().getHours();
 const emphasis=hour>=15&&hour<21&&allowed.kitchen&&mealTitle?'kitchen':count>0&&allowed.calendar?'calendar':null;
 for(const [k,b] of t.cards){
  b.dataset.emphasis=String(k===emphasis);b.hidden=!allowed[k];const parts=allowed[k]?(data[k]||[livingLabel(k),'','']):[livingLabel(k),'',''];
  b.querySelector('.jn-lh-label').textContent=parts[0];
  const value=b.querySelector('.jn-lh-value');if(value){value.textContent=parts[1];value.hidden=!parts[1];}
  const meta=b.querySelector('.jn-lh-meta');if(meta){meta.textContent=parts[2];meta.hidden=!parts[2];}
 }
 t.back.querySelector('span').textContent=mobileCopy('Back to Home','ပင်မသို့ ပြန်ရန်');
 t.back.hidden=current==='home';
 t.backRow.hidden=current==='home';
}
function restoreLivingTrial(){
 const t=livingHomeTrial;if(!t)return;
 t.observer.disconnect();t.quick.remove();t.footer.remove();t.familyLink.remove();t.backRow.remove();
 delete home.dataset.jnLivingTrial;delete home.dataset.jnLivingCompact;livingHomeTrial=null;livingOrigin=null;
}
function syncLivingTrial(){
 if(!mq.matches){restoreLivingTrial();return;}
 if(current!=='home'){delete home.dataset.jnLivingCompact;if(current==='spaces'){const spaces=home.querySelector('#jn-v702-spaces');for(const k of ['memories','finance','calendar','private']){const tile=spaces?.querySelector('.jn-v702-'+k);if(!tile||tile.querySelector('button,a,input,select,textarea')||tile.closest('[hidden],[aria-hidden=\"true\"],[inert]'))continue;if(!homeTileAttrs.has(tile))homeTileAttrs.set(tile,Object.fromEntries(['role','tabindex','aria-label'].map(a=>[a,tile.getAttribute(a)])));tile.setAttribute('role','button');tile.tabIndex=0;tile.setAttribute('aria-label',label(k));}}if(livingHomeTrial)updateLivingTrial();return;}
 const today=home.querySelector(':scope > .today-column');
 const memory=today?.querySelector(':scope > #memory');
 const family=today?.querySelector(':scope > .family-card');
 const agenda=today?.querySelector(':scope > #agenda');
 if(!today||!memory||!agenda)return; // do not replace an unavailable or access-hidden Home
 if(!livingHomeTrial){
  const quick=document.createElement('div');quick.className='jn-lh-quick';
  const footer=document.createElement('div');footer.className='jn-lh-footer';
  const familyLink=document.createElement('div');familyLink.className='jn-lh-family-link';
  const backRow=document.createElement('div');backRow.className='jn-lh-back-row';backRow.hidden=true;
  const back=document.createElement('button');back.type='button';back.className='jn-lh-back';back.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg><span></span>';back.addEventListener('click',()=>enterLivingRoute('home'));
  backRow.append(back);
  const cards=new Map();
  const accessible=node=>!!node&&!node.closest('[hidden],[aria-hidden=\"true\"],[inert]')&&node.getClientRects().length&&getComputedStyle(node).visibility!=='hidden';
  const allowed={calendar:accessible(agenda),kitchen:accessible(home.querySelector('.meal-card')),family:accessible(family),spaces:accessible(home.querySelector('#jn-v702-spaces'))};
  function make(k,compact=false){
   const b=document.createElement('button');b.type='button';b.dataset.livingRoute=k;b.className=compact?'jn-lh-link':'jn-lh-card';
   const iconKey=k==='family'?'private':k==='spaces'?'rooms':k;
   const icon=document.createElement('span');icon.className='jn-lh-icon';icon.innerHTML=k==='family'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20v-2c0-3 3-5 6-5s6 2 6 5v2M16 14c4-1 6 1 6 4v2"/></svg>':k==='familyConnect'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7M14 11a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7"/></svg>':svg(iconKey);icon.setAttribute('aria-hidden','true');
   const title=document.createElement('span');title.className='jn-lh-label';b.append(icon,title);
   if(!compact){for(const cls of ['jn-lh-value','jn-lh-meta']){const span=document.createElement('span');span.className=cls;b.append(span);}}
   const arrow=document.createElement('span');arrow.className='jn-lh-arrow';arrow.setAttribute('aria-hidden','true');arrow.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';b.append(arrow);
   b.addEventListener('click',()=>enterLivingRoute(k,b));cards.set(k,b);return b;
  }
  quick.append(make('calendar'),make('kitchen'));
  familyLink.append(make('family',true),make('familyConnect',true));
  footer.append(make('spaces',true));
  memory.after(quick);
  if(family){family.before(familyLink);family.after(footer);}else{quick.after(footer);}
  home.prepend(backRow);
  // Read only the actual calendar/meal sources; observe content changes, not our own cards.
  const observer=new MutationObserver(updateLivingTrial);
  for(const node of [home.querySelector('#agenda-title'),home.querySelector('#agenda-list'),home.querySelector('#meal-title'),home.querySelector('.meal-orbit'),home.querySelector('#jn-landscape-clock')]){
   if(node)observer.observe(node,{subtree:true,childList:true,characterData:true});
  }
  livingHomeTrial={quick,footer,familyLink,backRow,back,cards,observer,allowed};home.dataset.jnLivingTrial='ready';
 }
 const t=livingHomeTrial;memory.after(t.quick);if(family){family.before(t.familyLink);family.after(t.footer);}else{t.quick.after(t.footer);t.familyLink.remove();}
 home.dataset.jnLivingCompact='ready';updateLivingTrial();
}

/* JN-HM026 — Mobile utility controls use the existing app's state and handlers. */
let utilityState=null;
const mobileCopy=(en,my)=>isMyanmar()?my:en;
function updateMobileUtilities(){
 const u=utilityState;if(!u)return;
 for(const entry of u.entries){
  const isLanguage=entry.key==='language';
  entry.title.textContent=isLanguage?mobileCopy('Language','ဘာသာစကား'):mobileCopy('Appearance','အသွင်အပြင်');
  entry.options.setAttribute('aria-label',entry.title.textContent);
  for(const b of entry.buttons){
   const selected=entry.original.dataset.current===b.dataset.option;
   b.setAttribute('aria-pressed',String(selected));
   const labels={en:['English','အင်္ဂလိပ်'],my:['Myanmar','မြန်မာ'],light:['Light','အလင်း'],auto:['Auto','အလိုအလျောက်'],dark:['Dark','အမှောင်']};
   const pair=labels[b.dataset.option];b.setAttribute('aria-label',mobileCopy(...pair));
   b.title=mobileCopy(...pair);
  }
 }
 if(u.calendarButton)u.calendarButton.querySelector('span').textContent=mobileCopy('View calendar','ပြက္ခဒိန်ကြည့်ရန်');
 if(u.albumButton)u.albumButton.textContent=mobileCopy('Open album','အယ်လ်ဘမ်ကြည့်ရန်');
}
function setMobilePreference(source,wanted){
 // Existing handlers update language/theme and persistence; do not create another state store.
 if(!source||source.disabled)return;
 for(let i=0;i<3&&source.dataset.current!==wanted;i++){
  const previous=source.dataset.current;
  source.click();
  if(source.dataset.current===previous)break;
 }
 updateMobileUtilities();
}
function restoreMobileUtilities(){
 const u=utilityState;if(!u)return;
 for(const observer of u.observers)observer.disconnect();
 if(u.controlAnchor?.parentNode){u.controlAnchor.after(u.controlGroup);u.controlAnchor.remove();}
 u.preferences?.remove();
 u.calendarButton?.remove();
 if(u.agenda)delete u.agenda.dataset.jnHmCalendar;
 if(u.albumButton)u.albumButton.textContent=u.albumText;
 utilityState=null;
}
function syncMobileUtilities(){
 if(!mq.matches){restoreMobileUtilities();return;}
 if(utilityState){updateMobileUtilities();return;}
 const u={observers:[],entries:[]};utilityState=u;
 const profile=header.querySelector('#profile-popover');
 const controls=header.querySelector('.header-actions > .jn-header-controls');
 const specs=[['language','jn-language-toggle',['en','my']],['theme','jn-theme-toggle',['light','auto','dark']]];
 if(profile&&controls&&specs.every(([,id])=>controls.querySelector('#'+id))){
  const preferences=document.createElement('div');preferences.className='jn-hm-preferences';u.preferences=preferences;
  u.controlGroup=controls;u.controlAnchor=document.createComment('JN-HM026 original utility controls');
  controls.before(u.controlAnchor);
  // Keep the actual controls, ids and registered listeners. New direct choices delegate to them.
  preferences.append(controls);
  for(const [key,id,values] of specs){
   const original=controls.querySelector('#'+id);
   const row=document.createElement('div');row.className='jn-hm-pref-row';
   const title=document.createElement('span');title.className='jn-hm-pref-label';
   const options=document.createElement('div');options.className='jn-hm-pref-options';options.setAttribute('role','group');
   const buttons=[];
   for(const value of values){
    const b=document.createElement('button');b.type='button';b.dataset.option=value;
    const sourceIcon=original.querySelector('[data-option="'+value+'"] svg');
    if(sourceIcon){const icon=sourceIcon.cloneNode(true);icon.setAttribute('aria-hidden','true');b.append(icon);}
    else b.textContent=value==='en'?'EN':'MM';
    b.addEventListener('click',()=>setMobilePreference(original,value));
    options.append(b);buttons.push(b);
   }
   row.append(title,options);preferences.append(row);u.entries.push({key,original,title,options,buttons});
   const observer=new MutationObserver(updateMobileUtilities);observer.observe(original,{attributes:true,attributeFilter:['data-current']});u.observers.push(observer);
  }
  const profileHead=profile.querySelector('.profile-popover-head');
  if(profileHead)profileHead.after(preferences);else profile.prepend(preferences);
 }
 // Featured Memory uses the original desktop indicators and existing slideshow lifecycle.
 const frame=home.querySelector('#memory');
 const album=frame?.querySelector('.memory-topline .glass-button');
 if(album){u.albumButton=album;u.albumText=album.textContent;}
 const agenda=home.querySelector('#agenda'),bridge=agenda?.querySelector('.jn-today-bridge');
 if(agenda&&bridge){
  const b=document.createElement('button');b.type='button';b.className='quiet-button jn-calendar-link jn-hm-calendar-open';
  const span=document.createElement('span');b.append(span);
  b.insertAdjacentHTML('beforeend','<svg aria-hidden="true" viewBox="0 0 24 24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>');
  bridge.append(b);agenda.dataset.jnHmCalendar='ready';u.agenda=agenda;u.calendarButton=b;
 }
 updateMobileUtilities();
}

function restoreHomePresentation(){
 for(const [node,anchor] of homeMoves){
  if(anchor.parentNode){anchor.after(node);anchor.remove();}
 }
 homeMoves.clear();
 for(const [tile,attrs] of homeTileAttrs){
  for(const [key,value] of Object.entries(attrs)){
   if(value===null)tile.removeAttribute(key);else tile.setAttribute(key,value);
  }
 }
 homeTileAttrs.clear();
 delete home.dataset.jnHomeLayout;
}
function syncHomePresentation(){
 if(!mq.matches||current!=='home'){restoreHomePresentation();return;}
 const today=home.querySelector(':scope > .today-column');
 const stageHome=home.querySelector(':scope > .home-stage');
 const rail=home.querySelector(':scope > .home-rail');
 if(!today||!stageHome||!rail)return;
 function move(node,before,source){
  if(!node||!before||node===before||homeMoves.has(node)||node.parentNode!==source)return;
  // Never move a section explicitly hidden by the current preview/access state.
  if(node.closest('[hidden],[aria-hidden="true"],[inert]')||!node.getClientRects().length||getComputedStyle(node).visibility==='hidden')return;
  const anchor=document.createComment('JN-HM025 original position');
  node.before(anchor);homeMoves.set(node,anchor);before.before(node);
 }
 const agenda=today.querySelector(':scope > #agenda');
 const spaces=stageHome.querySelector(':scope > #jn-v702-spaces');
 move(stageHome.querySelector(':scope > #memory'),agenda,stageHome);
 move(rail.querySelector(':scope > .family-card'),agenda,rail);
 move(stageHome.querySelector(':scope > #jn-v718-preview'),spaces,stageHome);
 if(today.querySelector(':scope > .family-card'))home.dataset.jnHomeLayout='ready';
 // Existing non-button room shortcuts already have a click route; add keyboard access.
 for(const k of ['memories','finance','calendar','private']){
  const tile=spaces?.querySelector('.jn-v702-'+k);
  if(!tile||tile.querySelector('button,a,input,select,textarea')||tile.closest('[hidden],[aria-hidden="true"],[inert]'))continue;
  if(!homeTileAttrs.has(tile))homeTileAttrs.set(tile,Object.fromEntries(['role','tabindex','aria-label'].map(a=>[a,tile.getAttribute(a)])));
  tile.setAttribute('role','button');tile.tabIndex=0;tile.setAttribute('aria-label',label(k));
 }
}
function updateHomeTileLabels(){
 for(const tile of homeTileAttrs.keys()){
  const k=['memories','finance','calendar','private'].find(x=>tile.classList.contains('jn-v702-'+x));
  if(k)tile.setAttribute('aria-label',label(k));
 }
}
function updateNotificationDot(){
 const unread=Number(document.querySelector('#notification-popover .unread-count')?.textContent.trim());
 const notification=bar.querySelector('[data-key="notifications"]');
 if(notification)notification.dataset.unread=String(Number.isFinite(unread)&&unread>0);
}
document.addEventListener('keydown',e=>{
 if(!mq.matches||!['home','spaces'].includes(current)||!['Enter',' '].includes(e.key))return;
 const tile=e.target.closest('.jn-v702-tile[role="button"]');
 if(tile&&e.target===tile&&homeTileAttrs.has(tile)){e.preventDefault();tile.click();}
});
const notificationSource=document.querySelector('#notification-popover');
if(notificationSource)new MutationObserver(updateNotificationDot).observe(notificationSource,{subtree:true,childList:true,characterData:true});
const homePreviewSource=home.querySelector('#jn-v718-preview');
if(homePreviewSource)new MutationObserver(()=>{if(current==='home'&&!homePreviewSource.hidden){syncHomePresentation();syncLivingTrial();}}).observe(homePreviewSource,{attributes:true,attributeFilter:['hidden']});

slider.id='jn-hm-actions';
function button(k,room=false){const b=document.createElement('button');b.type='button';b.dataset.key=k;b.innerHTML=svg(k)+(room?'<span></span>':'');b.setAttribute('aria-label',label(k));if(room)b.querySelector('span').textContent=label(k);return b;}
for(const k of ['home','memories','rooms','notifications']){const b=button(k);bar.append(b);if(groups[k])b.setAttribute('aria-controls',slider.id);b.addEventListener('click',()=>groups[k]?toggle(k):k==='home'&&current!=='home'?enterLivingRoute('home'):go(k));}
function paint(){
 if(mq.matches){root.dataset.jnMobileLang=isMyanmar()?'my':'en';}else{delete root.dataset.jnMobileLang;}
 dock.setAttribute('aria-label',mobileCopy('Mobile navigation','မိုဘိုင်း လမ်းညွှန်'));
 const active=['living','private'].includes(current)?'rooms':['memories','addMemo'].includes(current)?'memories':['calendar','kitchen','finance','family','spaces','familyConnect'].includes(current)?'home':current;
 for(const b of bar.children){const k=b.dataset.key;b.dataset.highlight=String(k===(opened||active));b.setAttribute('aria-label',label(k));if(k===active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');if(groups[k])b.setAttribute('aria-expanded',String(opened===k));}
 for(const b of track.children){b.setAttribute('aria-label',label(b.dataset.key));b.querySelector('span').textContent=label(b.dataset.key);}
 updateHomeTileLabels();updateNotificationDot();updateMobileUtilities();updateLivingTrial();syncSpacesPresentation();
}
function closeMenu(){opened=null;slider.hidden=true;paint();}
function toggle(k='rooms'){
 if(opened===k){closeMenu();return;}
 opened=k;track.replaceChildren();
 for(const action of groups[k]){const b=button(action,true);track.append(b);b.addEventListener('click',()=>go(action==='viewMemo'?'memories':action));}
 slider.hidden=false;paint();
}
/* JN-HM030 — mobile Spaces presentation and bilingual UI; no post/content translation. */
const spacesTextOriginals=new Map(), spacesWashes=new Set();
const spacesCopyRules=[
 ['#memory #memory-reason',{'FAMILY MEMORY':'မိသားစု အမှတ်တရ','ON THIS DAY':'ယနေ့လိုနေ့'}],
 ['#memory #memory-date',{'Preview photo':'နမူနာဓာတ်ပုံ'}],
 ['#memory #memory-location',{'Family album':'မိသားစု အယ်လ်ဘမ်'}],
 ['#celestial-location',{'Yangon · Local time':'ရန်ကုန် · ဒေသစံတော်ချိန်','Yangon · local time':'ရန်ကုန် · ဒေသစံတော်ချိန်'}],

 ['#jn-v702-spaces > h2',{'Our family spaces':'မိသားစုနေရာများ'}],
 ['#jn-v702-spaces .jn-v702-label,#jn-v702-spaces .room-label strong',{
  'Living Room':'ဧည့်ခန်း','Memories':'အမှတ်တရများ','Family Finance':'မိသားစု ငွေကြေး',
  'Family Calendar':'မိသားစု ပြက္ခဒိန်','Dining & Kitchen':'ထမင်းစားခန်းနှင့် မီးဖိုချောင်',
  'Private Rooms':'ကိုယ်ပိုင်အခန်းများ','My Family':'တို့မိသားစု'
 }],
 ['#jn-v702-spaces .jn-v702-goals .eyebrow',{'FAMILY GOALS':'မိသားစုရည်မှန်းချက်များ'}],
 ['#jn-v702-spaces .jn-v702-goals h3',{'Growing':'အတူတူ','together':'တိုးတက်ကြမယ်'}],
 ['#jn-v702-spaces .jn-v6-action > span:first-child',{'View family goals':'မိသားစုရည်မှန်းချက်များကြည့်ရန်'}],
 ['#jn-v702-spaces .jn-v702-goals p',{'Our next family trip':'နောက်လာမည့် မိသားစုခရီး'}],
 ['#jn-v702-spaces .jn-v702-goals .jn-v6-meta',{'65% of our goal':'ရည်မှန်းချက်၏ ၆၅%'}],
 ['#jn-v718-preview .jn-preview-eyebrow',{'LITTLE MOMENTS, TOGETHER':'အတူရှိခဲ့သော အခိုက်အတန့်လေးများ'}],
 ['#jn-v718-preview .jn-preview-header h2',{'From the':'ဧည့်ခန်းမှ','Living Room':'အမှတ်တရများ'}],
 ['#jn-v718-preview .jn-preview-footer button',{'Visit the Living Room':'ဧည့်ခန်းဝင်ရန်'}],
 ['#jn-v718-preview .jn-preview-author small',{'Today':'ယနေ့','Yesterday':'မနေ့က'}],
 ['.home-rail .meal-card .eyebrow',{'DINING & KITCHEN':'ထမင်းစားခန်းနှင့် မီးဖိုချောင်'}],
 ['.home-rail .meal-orbit > span',{'TONIGHT':'ယနေ့ည'}],
 ['.home-rail .meal-card .quiet-button',{'View the kitchen note':'မီးဖိုချောင်မှတ်စုကြည့်ရန်'}],
 ['.home-rail .jn-v6-kitchen-action > span',{'Spin':'ရွေးချယ်ရန်','Meal vote':'အစားအစာ မဲပေးရန်','Shopping':'ဈေးဝယ်စာရင်း'}],
 ['.home-rail .jn-v6-feature-stack .eyebrow',{'LITTLE NOTES':'မှတ်စုလေးများ','TOGETHER, EVERY DAY':'နေ့စဉ် အတူတူ'}],
 ['.home-rail .jn-v6-feature-stack h3',{'Family':'မိသားစု','Whiteboard':'မှတ်စုဘုတ်','Tasks':'တာဝန်များ'}],
 ['.home-rail .jn-v6-feature-stack .jn-v6-action > span:first-child',{'Leave a note':'မှတ်စုရေးရန်','View all tasks':'တာဝန်အားလုံးကြည့်ရန်','View tasks':'တာဝန်များကြည့်ရန်'}]
];
function restoreSpacesText(){
 for(const [node,entry] of spacesTextOriginals){
  if(node.isConnected&&node.nodeValue===entry.translated)node.nodeValue=entry.original;
 }
 spacesTextOriginals.clear();
}
function translateSpacesNode(node,dict){
 const value=node.nodeValue,trim=value.trim();if(!trim)return;
 if(spacesTextOriginals.has(node)){
  const entry=spacesTextOriginals.get(node);
  if(value===entry.translated)return;
  spacesTextOriginals.delete(node);
 }
 let translated=dict[trim];if(!translated)return;
 const result=value.replace(trim,translated);
 spacesTextOriginals.set(node,{original:value,translated:result});node.nodeValue=result;
}
function syncSpacesPresentation(){
 if(!mq.matches){
  restoreSpacesText();for(const wash of spacesWashes)wash.remove();spacesWashes.clear();return;
 }
 const spaces=home.querySelector('#jn-v702-spaces');
 if(spaces){
  for(const tile of spaces.querySelectorAll('.jn-v702-grid > .jn-v702-tile:not(.jn-v702-goals)')){
   const host=tile.querySelector(':scope > .room-card')||tile;
   if(host.querySelector(':scope > .jn-space-wash'))continue;
   const wash=document.createElement('span');wash.className='jn-space-wash';wash.setAttribute('aria-hidden','true');
   host.append(wash);spacesWashes.add(wash);
  }
 }
 if(!isMyanmar()){restoreSpacesText();return;}
 for(const [selector,dict] of spacesCopyRules){
  for(const element of home.querySelectorAll(selector)){
   const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
   let node;while((node=walker.nextNode()))translateSpacesNode(node,dict);
  }
 }
 // Captions, authors, and note/task content remain exactly as written by their authors.
 // Translate only standard comment-count metadata in the preview.
 for(const element of home.querySelectorAll('#jn-v718-preview .jn-preview-meta span')){
  const node=element.firstChild;if(node?.nodeType!==3)continue;
  const match=node.nodeValue.trim().match(/^(\d+) comments?$/);
  if(match)translateSpacesNode(node,{[match[0]]:'မှတ်ချက် '+match[1]+' ခု'});
 }
 for(const node of spacesTextOriginals.keys())if(!node.isConnected)spacesTextOriginals.delete(node);
}
const memoryStaticLabels=home.querySelector('#memory .memory-content');
if(memoryStaticLabels)new MutationObserver(()=>{if(mq.matches)syncSpacesPresentation();}).observe(memoryStaticLabels,{subtree:true,childList:true,characterData:true});
const spacesPreviewGrid=home.querySelector('#jn-v718-preview .jn-preview-grid');
if(spacesPreviewGrid)new MutationObserver(syncSpacesPresentation).observe(spacesPreviewGrid,{subtree:true,childList:true});

/* JN-HM028 — Family Connect entry; intentionally local, no invitation service yet. */
/* HM-02.12: local demo QR and human-readable code; not a real invitation credential. */
function renderFamilyConnect(target){
 const intro=document.createElement('p');intro.className='jn-fc-intro';
 intro.textContent=mobileCopy('Connect directly with another family. You decide what to share.','အခြားမိသားစုနှင့် တိုက်ရိုက်ချိတ်ဆက်ပါ။ မျှဝေမည့်အရာကို ကိုယ်တိုင်ရွေးချယ်နိုင်ပါသည်။');
 const card=document.createElement('section');card.className='jn-fc-identity';
 const heading=document.createElement('h3');heading.textContent=mobileCopy('Your family code','သင့်မိသားစု၏ ချိတ်ဆက်ကုဒ်');
 const tag=document.createElement('span');tag.className='jn-fc-demo';tag.textContent=mobileCopy('Preview only','စမ်းသပ်ပြသမှုသာ');
 const qr=document.createElement('div');qr.className='jn-fc-qr';qr.setAttribute('role','img');qr.setAttribute('aria-label',mobileCopy('QR for demo code JN-DEMO-7K4M','စမ်းသပ်ကုဒ် JN-DEMO-7K4M အတွက် QR'));
 qr.innerHTML="<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 33 33\" shape-rendering=\"crispEdges\" aria-hidden=\"true\"><rect width=\"33\" height=\"33\" fill=\"#fff\"/><path fill=\"#172521\" d=\"M4 4h1v1h-1zM5 4h1v1h-1zM6 4h1v1h-1zM7 4h1v1h-1zM8 4h1v1h-1zM9 4h1v1h-1zM10 4h1v1h-1zM12 4h1v1h-1zM13 4h1v1h-1zM18 4h1v1h-1zM22 4h1v1h-1zM23 4h1v1h-1zM24 4h1v1h-1zM25 4h1v1h-1zM26 4h1v1h-1zM27 4h1v1h-1zM28 4h1v1h-1zM4 5h1v1h-1zM10 5h1v1h-1zM12 5h1v1h-1zM17 5h1v1h-1zM22 5h1v1h-1zM28 5h1v1h-1zM4 6h1v1h-1zM6 6h1v1h-1zM7 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM19 6h1v1h-1zM22 6h1v1h-1zM24 6h1v1h-1zM25 6h1v1h-1zM26 6h1v1h-1zM28 6h1v1h-1zM4 7h1v1h-1zM6 7h1v1h-1zM7 7h1v1h-1zM8 7h1v1h-1zM10 7h1v1h-1zM12 7h1v1h-1zM16 7h1v1h-1zM17 7h1v1h-1zM20 7h1v1h-1zM22 7h1v1h-1zM24 7h1v1h-1zM25 7h1v1h-1zM26 7h1v1h-1zM28 7h1v1h-1zM4 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM8 8h1v1h-1zM10 8h1v1h-1zM12 8h1v1h-1zM14 8h1v1h-1zM17 8h1v1h-1zM20 8h1v1h-1zM22 8h1v1h-1zM24 8h1v1h-1zM25 8h1v1h-1zM26 8h1v1h-1zM28 8h1v1h-1zM4 9h1v1h-1zM10 9h1v1h-1zM15 9h1v1h-1zM16 9h1v1h-1zM18 9h1v1h-1zM19 9h1v1h-1zM20 9h1v1h-1zM22 9h1v1h-1zM28 9h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM8 10h1v1h-1zM9 10h1v1h-1zM10 10h1v1h-1zM12 10h1v1h-1zM14 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM20 10h1v1h-1zM22 10h1v1h-1zM23 10h1v1h-1zM24 10h1v1h-1zM25 10h1v1h-1zM26 10h1v1h-1zM27 10h1v1h-1zM28 10h1v1h-1zM12 11h1v1h-1zM13 11h1v1h-1zM14 11h1v1h-1zM16 11h1v1h-1zM19 11h1v1h-1zM5 12h1v1h-1zM6 12h1v1h-1zM8 12h1v1h-1zM10 12h1v1h-1zM11 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM16 12h1v1h-1zM20 12h1v1h-1zM22 12h1v1h-1zM24 12h1v1h-1zM25 12h1v1h-1zM26 12h1v1h-1zM27 12h1v1h-1zM28 12h1v1h-1zM4 13h1v1h-1zM6 13h1v1h-1zM8 13h1v1h-1zM11 13h1v1h-1zM12 13h1v1h-1zM15 13h1v1h-1zM16 13h1v1h-1zM17 13h1v1h-1zM19 13h1v1h-1zM20 13h1v1h-1zM21 13h1v1h-1zM26 13h1v1h-1zM27 13h1v1h-1zM28 13h1v1h-1zM5 14h1v1h-1zM10 14h1v1h-1zM11 14h1v1h-1zM12 14h1v1h-1zM14 14h1v1h-1zM18 14h1v1h-1zM19 14h1v1h-1zM20 14h1v1h-1zM23 14h1v1h-1zM25 14h1v1h-1zM26 14h1v1h-1zM28 14h1v1h-1zM4 15h1v1h-1zM5 15h1v1h-1zM6 15h1v1h-1zM11 15h1v1h-1zM13 15h1v1h-1zM15 15h1v1h-1zM17 15h1v1h-1zM18 15h1v1h-1zM20 15h1v1h-1zM22 15h1v1h-1zM27 15h1v1h-1zM28 15h1v1h-1zM5 16h1v1h-1zM9 16h1v1h-1zM10 16h1v1h-1zM11 16h1v1h-1zM12 16h1v1h-1zM14 16h1v1h-1zM15 16h1v1h-1zM18 16h1v1h-1zM19 16h1v1h-1zM22 16h1v1h-1zM23 16h1v1h-1zM26 16h1v1h-1zM27 16h1v1h-1zM5 17h1v1h-1zM6 17h1v1h-1zM7 17h1v1h-1zM11 17h1v1h-1zM13 17h1v1h-1zM15 17h1v1h-1zM16 17h1v1h-1zM18 17h1v1h-1zM19 17h1v1h-1zM22 17h1v1h-1zM23 17h1v1h-1zM27 17h1v1h-1zM4 18h1v1h-1zM7 18h1v1h-1zM9 18h1v1h-1zM10 18h1v1h-1zM14 18h1v1h-1zM16 18h1v1h-1zM17 18h1v1h-1zM21 18h1v1h-1zM22 18h1v1h-1zM23 18h1v1h-1zM24 18h1v1h-1zM26 18h1v1h-1zM27 18h1v1h-1zM28 18h1v1h-1zM5 19h1v1h-1zM6 19h1v1h-1zM7 19h1v1h-1zM12 19h1v1h-1zM13 19h1v1h-1zM14 19h1v1h-1zM17 19h1v1h-1zM19 19h1v1h-1zM21 19h1v1h-1zM24 19h1v1h-1zM27 19h1v1h-1zM28 19h1v1h-1zM4 20h1v1h-1zM7 20h1v1h-1zM8 20h1v1h-1zM9 20h1v1h-1zM10 20h1v1h-1zM12 20h1v1h-1zM13 20h1v1h-1zM15 20h1v1h-1zM18 20h1v1h-1zM20 20h1v1h-1zM21 20h1v1h-1zM22 20h1v1h-1zM23 20h1v1h-1zM24 20h1v1h-1zM26 20h1v1h-1zM12 21h1v1h-1zM13 21h1v1h-1zM14 21h1v1h-1zM15 21h1v1h-1zM16 21h1v1h-1zM19 21h1v1h-1zM20 21h1v1h-1zM24 21h1v1h-1zM27 21h1v1h-1zM4 22h1v1h-1zM5 22h1v1h-1zM6 22h1v1h-1zM7 22h1v1h-1zM8 22h1v1h-1zM9 22h1v1h-1zM10 22h1v1h-1zM12 22h1v1h-1zM13 22h1v1h-1zM15 22h1v1h-1zM16 22h1v1h-1zM17 22h1v1h-1zM18 22h1v1h-1zM20 22h1v1h-1zM22 22h1v1h-1zM24 22h1v1h-1zM25 22h1v1h-1zM26 22h1v1h-1zM27 22h1v1h-1zM28 22h1v1h-1zM4 23h1v1h-1zM10 23h1v1h-1zM13 23h1v1h-1zM14 23h1v1h-1zM15 23h1v1h-1zM18 23h1v1h-1zM20 23h1v1h-1zM24 23h1v1h-1zM27 23h1v1h-1zM4 24h1v1h-1zM6 24h1v1h-1zM7 24h1v1h-1zM8 24h1v1h-1zM10 24h1v1h-1zM12 24h1v1h-1zM14 24h1v1h-1zM15 24h1v1h-1zM17 24h1v1h-1zM18 24h1v1h-1zM19 24h1v1h-1zM20 24h1v1h-1zM21 24h1v1h-1zM22 24h1v1h-1zM23 24h1v1h-1zM24 24h1v1h-1zM26 24h1v1h-1zM27 24h1v1h-1zM4 25h1v1h-1zM6 25h1v1h-1zM7 25h1v1h-1zM8 25h1v1h-1zM10 25h1v1h-1zM13 25h1v1h-1zM15 25h1v1h-1zM19 25h1v1h-1zM20 25h1v1h-1zM23 25h1v1h-1zM24 25h1v1h-1zM26 25h1v1h-1zM27 25h1v1h-1zM4 26h1v1h-1zM6 26h1v1h-1zM7 26h1v1h-1zM8 26h1v1h-1zM10 26h1v1h-1zM12 26h1v1h-1zM13 26h1v1h-1zM16 26h1v1h-1zM17 26h1v1h-1zM19 26h1v1h-1zM22 26h1v1h-1zM24 26h1v1h-1zM25 26h1v1h-1zM26 26h1v1h-1zM28 26h1v1h-1zM4 27h1v1h-1zM10 27h1v1h-1zM12 27h1v1h-1zM13 27h1v1h-1zM14 27h1v1h-1zM15 27h1v1h-1zM16 27h1v1h-1zM18 27h1v1h-1zM19 27h1v1h-1zM22 27h1v1h-1zM24 27h1v1h-1zM27 27h1v1h-1zM4 28h1v1h-1zM5 28h1v1h-1zM6 28h1v1h-1zM7 28h1v1h-1zM8 28h1v1h-1zM9 28h1v1h-1zM10 28h1v1h-1zM13 28h1v1h-1zM16 28h1v1h-1zM17 28h1v1h-1zM20 28h1v1h-1zM21 28h1v1h-1zM22 28h1v1h-1zM23 28h1v1h-1zM26 28h1v1h-1zM27 28h1v1h-1zM28 28h1v1h-1z\"/></svg>";
 const row=document.createElement('div');row.className='jn-fc-code-row';
 const code=document.createElement('code');code.textContent='JN-DEMO-7K4M';code.dir='ltr';code.tabIndex=0;
 const copy=document.createElement('button');copy.type='button';copy.className='jn-fc-copy';copy.textContent=mobileCopy('Copy','ကူးယူရန်');
 const feedback=document.createElement('p');feedback.className='jn-fc-feedback';feedback.setAttribute('role','status');feedback.hidden=true;
 copy.addEventListener('click',async()=>{
   let copied=false;
   try{if(navigator.clipboard){await navigator.clipboard.writeText(code.textContent);copied=true;}}catch{}
   if(!copied){
     const selection=window.getSelection();
     if(selection){const range=document.createRange();range.selectNodeContents(code);selection.removeAllRanges();selection.addRange(range);}
   }
   feedback.hidden=false;
   feedback.textContent=copied?mobileCopy('Code copied','ကုဒ် ကူးယူပြီးပါပြီ'):mobileCopy('Select and copy the code manually.','ကုဒ်ကို ကိုယ်တိုင် ကူးယူပါ။');
 });
 row.append(code,copy);card.append(heading,tag,qr,row,feedback);
 const options=document.createElement('div');options.className='jn-fc-options';
 for(const entry of [
  {title:mobileCopy('Scan a family QR','မိသားစု QR ဖတ်ရန်'),path:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M8 12h8'},
  {title:mobileCopy('Enter invitation code','ဖိတ်ခေါ်ကုဒ် ထည့်ရန်'),path:'M4 7h16M4 12h16M4 17h10'}
 ]){
  const b=document.createElement('button');b.type='button';b.disabled=true;b.className='jn-fc-option';
  const icon=document.createElement('span');icon.className='jn-fc-option-icon';icon.setAttribute('aria-hidden','true');
  icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+entry.path+'"/></svg>';
  const title=document.createElement('span');title.textContent=entry.title;b.append(icon,title);options.append(b);
 }
 const status=document.createElement('p');status.className='jn-fc-status';
 status.textContent=mobileCopy('This QR encodes a sample code only. Real invitations and connections are not enabled in this local preview.','ဤ QR သည် နမူနာကုဒ်သာ ဖြစ်ပါသည်။ ယခု စမ်းသပ်ပြသမှုတွင် အမှန်တကယ် ဖိတ်ခေါ်ချိတ်ဆက်၍ မရသေးပါ။');
 target.append(intro,card,options,status);
}

function render(){panel.replaceChildren();if(!['notifications','finance','private','addMemo','familyConnect'].includes(current)){panel.hidden=true;return;}panel.hidden=false;const h=document.createElement('h2');h.textContent=current==='familyConnect'?livingLabel(current):label(current);panel.append(h);if(current==='familyConnect'){renderFamilyConnect(panel);}else if(current==='notifications'){const source=document.querySelector('#notification-popover');for(const n of (source?.querySelectorAll('.notification-item')||[]))panel.append(n.cloneNode(true));}else{const p=document.createElement('p');p.textContent=isMyanmar()?'စမ်းသပ်ပြသမှုသာ ဖြစ်ပါသည်။':(current==='addMemo'?'Memory upload is not yet connected in this preview.':'Room screen not yet implemented in this preview.');panel.append(p);}}
function go(k){if(!mq.matches)return;const sameHome=current==='home'&&k==='home';positions.set(current,sameHome?0:scrollY);current=k;closeMenu();if(k!=='home')restoreHomePresentation();root.dataset.jnMobileScreen=k;syncHomePresentation();syncLivingTrial();home.classList.toggle('jn-v7-feed-view',k==='living');render();paint();window.scrollTo({top:positions.get(k)||0,behavior:'instant'});}
function sync(){if(mq.matches){syncMobileUtilities();go('home');}else{restoreLivingTrial();restoreMobileUtilities();restoreHomePresentation();delete root.dataset.jnMobileScreen;closeMenu();panel.hidden=true;home.classList.remove('jn-v7-feed-view');}}
// Capture only mobile routes; desktop handlers remain unchanged.
window.addEventListener('click',e=>{if(!mq.matches)return;const el=e.target.closest('.brand,[data-action="scroll-to"],[data-action="room-open"],.jn-v702-tile,.jn-calendar-link,#memory .memory-topline button');if(!el)return;let k=el.matches('.brand')?'home':({top:'home',feed:'living','jn-v702-spaces':'rooms'})[el.dataset.target];if(!k){const tile=el.closest('.jn-v702-tile');k=tile?(['memories','finance','calendar','kitchen','private','living'].find(x=>tile.classList.contains('jn-v702-'+x))):el.matches('.jn-calendar-link')?'calendar':el.closest('#memory')?'memories':null;}if(!k)return;e.preventDefault();e.stopImmediatePropagation();k==='rooms'?toggle():current==='home'&&k==='memories'&&el.closest('#memory')?enterLivingRoute(k,el.closest('#memory')):go(k);},true);
document.addEventListener('click',e=>{if(!dock.contains(e.target)&&!slider.hidden){closeMenu();}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!slider.hidden){const previous=opened;closeMenu();bar.querySelector('[data-key="'+previous+'"]')?.focus();}});
let observedLanguage=isMyanmar();
function refreshMobileLanguage(){
 const next=isMyanmar();if(next===observedLanguage)return;observedLanguage=next;
 if(mq.matches){paint();render();}
}
const languageControl=document.getElementById('jn-language-toggle');
if(languageControl)new MutationObserver(refreshMobileLanguage).observe(languageControl,{attributes:true,attributeFilter:['data-current']});
new MutationObserver(refreshMobileLanguage).observe(root,{attributes:true,attributeFilter:['lang']});mq.addEventListener('change',sync);sync();
})();
