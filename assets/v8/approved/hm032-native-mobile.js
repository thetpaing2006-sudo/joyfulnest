(()=>{'use strict';
const mq=matchMedia('(max-width:1199px)'),root=document.documentElement,home=document.querySelector('#top');
if(!home||parent===window)return;
try{if(parent.location.origin!==location.origin)return;}catch{return;}
const icons={home:'<path d="M3 10.5 12 3.8l9 6.7M5.3 9.1v7.2c0 2 3.1 3.7 6.7 3.7s6.7-1.7 6.7-3.7V9.1"/><circle cx="9.7" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><circle cx="14.3" cy="11.9" r="1.25" fill="currentColor" stroke="none"/><path d="M7.9 15.8c.3-1.2 1.1-1.9 2.1-1.9.9 0 1.6.5 2 1.1.4-.6 1.1-1.1 2-1.1 1 0 1.8.7 2.1 1.9"/>',memories:'<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/><path d="M16.5 9.2c0 1.5.8 2.3 2.3 2.3-1.5 0-2.3.8-2.3 2.3 0-1.5-.8-2.3-2.3-2.3 1.5 0 2.3-.8 2.3-2.3Z" fill="currentColor" stroke="none"/>',rooms:'<path d="M3 20h18M4.4 20V9.4a3.8 3.8 0 0 1 7.6 0V20m0-10.6a3.8 3.8 0 1 1 7.6 0V20"/><circle cx="9.8" cy="14.4" r=".85" fill="currentColor" stroke="none"/><circle cx="17.4" cy="14.4" r=".85" fill="currentColor" stroke="none"/>',notifications:'<path d="M5.3 17.4h13.4l-1.8-2.9V9.9a4.9 4.9 0 0 0-9.8 0v4.6l-1.8 2.9ZM10.1 20.5c.9.7 2.9.7 3.8 0M4.7 5.7a7.8 7.8 0 0 0-1.3 4.2m15.9-4.2a7.8 7.8 0 0 1 1.3 4.2"/><circle cx="12" cy="3.7" r=".75" fill="currentColor" stroke="none"/>',living:'<path d="M5.6 12V9.4A3.4 3.4 0 0 1 9 6h6a3.4 3.4 0 0 1 3.4 3.4V12M3.2 12.5a2 2 0 0 1 4 0v2.3h9.6v-2.3a2 2 0 0 1 4 0v5.2H3.2v-5.2ZM6 17.7v2m12-2v2"/><path d="M10.2 11.3 12 9.5l1.8 1.8L12 13Z" stroke-width="1.1"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',kitchen:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>',finance:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18m-6 5h3"/>',private:'<path d="M5 20V9.5a7 7 0 0 1 14 0V20M3 20h18M10 13v-1.5a2 2 0 0 1 4 0V13"/><rect x="9" y="13" width="6" height="4.5" rx="1.2"/><circle cx="12" cy="15.2" r=".6" fill="currentColor" stroke="none"/>'};
const names={home:['Home','ပင်မ'],memories:['Memories','အမှတ်တရများ'],rooms:['Rooms','အခန်းများ'],notifications:['Notifications','အသိပေးချက်များ'],living:['Living Room','ဧည့်ခန်း'],calendar:['Family Calendar','မိသားစု ပြက္ခဒိန်'],kitchen:['Dining & Kitchen','ထမင်းစားခန်းနှင့် မီးဖိုချောင်'],finance:['Family Finance','မိသားစု ငွေကြေး'],private:['Private Rooms','ကိုယ်ပိုင်အခန်းများ']};
icons.addMemo='<path d="M12 6.6C9.1 4.5 6.1 4.4 3.3 5.7v13c3-1 5.9-.8 8.7 1.2 2.8-2 5.7-2.2 8.7-1.2v-13c-2.8-1.3-5.8-1.2-8.7.9Zm0 0v13.3M5.3 16.2l2.3-2.8 2.4 2.1M16.4 9.5v5m-2.5-2.5h5"/><circle cx="7.2" cy="10.1" r="1.05" fill="currentColor" stroke="none"/>';
names.addMemo=['+ Memory','+ အမှတ်တရ'];
names.viewMemo=['View Memory','ကြည့်ရန်'];
names.living=['Living','ဧည့်ခန်း'];
names.private=['Private','ကိုယ်ပိုင်'];
names.kitchen=['Kitchen','မီးဖိုချောင်'];
names.finance=['Finance','ငွေကြေး'];
icons.viewMemo=icons.memories;

const my=()=>/^my/i.test(root.lang), label=k=>names[k]?.[my()?1:0]||k||'';
const act=(k)=>parent.JoyfulnestApprovedHome?.action(window,k);
const dock=document.createElement('nav');dock.id='jn-mobile-dock';dock.setAttribute('aria-label','Mobile navigation');
const slider=document.createElement('div');slider.className='jn-hm-slider';slider.hidden=true;const track=document.createElement('div');track.className='jn-hm-track';slider.append(track);const bar=document.createElement('div');bar.className='jn-hm-bar';dock.append(slider,bar);document.body.append(dock);
const controls=document.querySelector('.jn-header-controls'),controlsAnchor=document.createComment('desktop preferences');controls.before(controlsAnchor);const profileMenu=document.querySelector('#profile-popover');
const moves=new Map();let opened=null;
const groups={memories:['addMemo','viewMemo'],rooms:['living','private','kitchen','finance']};
function button(k,room=false){const el=document.createElement('button');el.type='button';el.dataset.key=k;el.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;if(room)el.append(document.createElement('span'));return el;}
function paint(){for(const el of dock.querySelectorAll('button')){const k=el.dataset.key;if(!k||!names[k])continue;el.setAttribute('aria-label',label(k));if(el.querySelector('span'))el.querySelector('span').textContent=label(k);if(groups[k]||k==='notifications'){el.setAttribute('aria-expanded',String(opened===k));el.classList.toggle('is-open',opened===k);}}const homeBtn=bar.querySelector('[data-key="home"]');if(homeBtn){if(opened)homeBtn.removeAttribute('aria-current');else homeBtn.setAttribute('aria-current','page');}root.dataset.jnMobileLang=my()?'my':'en';}
function close(){opened=null;slider.hidden=true;slider.dataset.group='';paint();}
function formatNotifTitle(n){
  if(n.type==='family_post')return (n.familyName?n.familyName+' · ':'')+(n.actorName||'')+' · '+(my()?'မိသားစု ပို့စ်အသစ်':'New family post');
  if(n.type==='memory_upload')return (n.familyName?n.familyName+' · ':'')+(n.actorName||'')+' · '+(my()?'အမှတ်တရအသစ်များ — ':'New memories in ')+(n.albumName||'');
  if(n.type==='memory_comment')return (n.familyName?n.familyName+' · ':'')+(my()?'အမှတ်တရတွင် မှတ်ချက်အသစ်':'New memory comment');
  if(n.type==='join_request')return (n.actorName||'')+' · '+(my()?'မိသားစုဝင်ခွင့် တောင်းဆိုမှု':'Family join request');
  if(n.type==='join_approved')return my()?'ဝင်ခွင့် အတည်ပြုပြီးပါပြီ':'Your request was approved';
  if(n.type==='join_declined')return my()?'ဝင်ခွင့် တောင်းဆိုမှု ငြင်းပယ်ခံရပါသည်':'Your request was declined';
  return my()?'အသိပေးချက်အသစ်':'New notification';
}
function bindFade(list){
  const update=()=>{
    const ov=list.scrollHeight>list.clientHeight+2;
    list.classList.toggle('jn-notif-fade-top',ov&&list.scrollTop>2);
    list.classList.toggle('jn-notif-fade-bottom',ov&&list.scrollTop+list.clientHeight<list.scrollHeight-2);
  };
  list.addEventListener('scroll',update,{passive:true});
  requestAnimationFrame(()=>{list.scrollTop=list.scrollHeight;update();});
}
async function openNotifications(){
  if(opened==='notifications'){close();return;}
  opened='notifications';slider.dataset.group='notifications';track.dataset.cols='1';
  track.replaceChildren();
  const wrap=document.createElement('div');wrap.className='jn-hm-notif-wrap';
  const head=document.createElement('div');head.className='jn-hm-notif-head';head.textContent=label('notifications');
  const list=document.createElement('div');list.className='jn-hm-notif-list';
  const loading=document.createElement('p');loading.className='jn-hm-notif-empty';loading.textContent=my()?'ခေါ်ယူနေသည်…':'Loading…';
  list.append(loading);wrap.append(head,list);track.append(wrap);slider.hidden=false;paint();
  try{
    const res=await parent.fetch('/api/auth/notifications',{credentials:'same-origin',cache:'no-store'});
    if(opened!=='notifications')return;
    const data=await res.json().catch(()=>({}));
    list.replaceChildren();
    const items=Array.isArray(data.items)?data.items:[];
    if(!items.length){
      const empty=document.createElement('p');empty.className='jn-hm-notif-empty';
      empty.textContent=my()?'အသိပေးချက်အသစ် မရှိပါ။':"You're all caught up.";
      list.append(empty);return;
    }
    for(const n of items){
      const row=document.createElement('button');row.type='button';row.className='jn-hm-notif-row';
      row.textContent=(!n.read?'● ':'')+formatNotifTitle(n);
      row.onclick=async()=>{
        close();
        try{
          if(n.type==='family_post'||n.type==='memory_upload'||n.actionRequired){
            await parent.JoyfulnestNotificationRouter?.open?.(n);
          }
          await parent.fetch('/api/auth/notifications',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:n.id,relatedIds:n.relatedIds})});
        }catch{}
      };
      list.append(row);
    }
    bindFade(list);
  }catch{
    if(opened!=='notifications')return;
    list.replaceChildren();
    const err=document.createElement('p');err.className='jn-hm-notif-empty';
    err.textContent=my()?'အသိပေးချက်များ ဖတ်၍မရပါ။':'Could not load notifications.';
    list.append(err);
  }
}
function toggle(k){if(opened===k){close();return;}opened=k;slider.dataset.group=k;track.dataset.cols=String(groups[k].length);track.replaceChildren();for(const key of groups[k]){const el=button(key,true);el.dataset.distance='0';if(key==='finance'){try{const canFin=parent.document.getElementById('familyHomeFinance');if(canFin&&canFin.hidden)el.hidden=true;}catch{}}el.onclick=()=>{close();act(({addMemo:'add-memory',viewMemo:'memories',living:'hub',private:'personal'})[key]||key)};track.append(el);}slider.hidden=false;paint();}
for(const k of ['home','memories','rooms','notifications']){const el=button(k);bar.append(el);if(k==='home')el.setAttribute('aria-current','page');el.onclick=()=>groups[k]?toggle(k):k==='home'?(close(),window.scrollTo({top:0,behavior:'auto'})):void openNotifications();}
function move(node,before){if(!node||!before||moves.has(node))return;const anchor=document.createComment('HM032 position');node.before(anchor);moves.set(node,anchor);before.before(node);}
const today=home.querySelector('.today-column');
const quick=document.createElement('div');quick.className='jn-lh-quick';
const links=document.createElement('div');links.className='jn-lh-family-link';
const footer=document.createElement('div');footer.className='jn-lh-footer';
function card(k,cls,labels,route,icon){const b=document.createElement('button');b.type='button';b.className=cls;b.innerHTML=`<span class="jn-lh-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">${icons[icon]}</svg></span><span class="jn-lh-label"></span><span class="jn-lh-arrow">›</span>`;b.dataset.key=k;b._labels=labels;if(route)b.addEventListener('click',route);else b.disabled=true;return b;}
const cal=card('cal','jn-lh-card',['Calendar','ပြက္ခဒိန်'],()=>act('calendar'),'calendar');
const meal=card('meal','jn-lh-card',['Dinner','ညစာ'],()=>act('kitchen'),'kitchen');
for(const b of [cal,meal]){for(const c of ['jn-lh-value','jn-lh-meta']){const s=document.createElement('span');s.className=c;b.append(s);}quick.append(b);}
const family=card('family','jn-lh-link',['Family','မိသားစု'],()=>act('family'),'home');
const connect=card('connect','jn-lh-link',['Family Connect','မိသားစုချိတ်ဆက်ရန်'],()=>{
  window.JNFloatingCard?.openNotice?.(connect,{
    eyebrow:my()?'မိသားစုချိတ်ဆက်ရန်':'FAMILY CONNECT',
    title:my()?'မကြာမီ လာမည်':'Coming Soon',
    body:my()
      ?'မိသားစုချိတ်ဆက်မှုကို အဆင့်မြင့်မျှဝေခွင့် (Advanced Sharing) ဖွင့်ထားသော မိသားစုများအတွက်သာ အသုံးပြုနိုင်ပါမည်။'
      :'Family Connect is coming soon for standard families and requires Advanced Sharing permission enabled by your administrator.'
  });
},'rooms');connect.dataset.livingRoute='familyConnect';connect.setAttribute('aria-haspopup','dialog');links.append(family,connect);
const more=card('more','jn-lh-link',['Other spaces','အခြားနေရာများ'],()=>toggle('rooms'),'rooms');footer.append(more);
function refreshCards(){if(!mq.matches)return;for(const b of [cal,meal,family,connect,more])b.querySelector('.jn-lh-label').textContent=b._labels[my()?1:0];const date=new Intl.DateTimeFormat(my()?'my-MM':'en-US',{weekday:'long',month:'long',day:'numeric'}).format(new Date());const set=(b,c,v)=>{const el=b.querySelector(c);if(el.textContent!==v)el.textContent=v;el.hidden=!v;};set(cal,'.jn-lh-value',date);set(cal,'.jn-lh-meta','');set(meal,'.jn-lh-value',home.querySelector('#meal-title')?.textContent||'');const orbit=home.querySelector('.meal-orbit');set(meal,'.jn-lh-meta',orbit?.getAttribute('aria-hidden')==='false'?[orbit.querySelector('strong')?.textContent,orbit.querySelector('small')?.textContent].filter(Boolean).join(' '):'');}
function sync(){if(!mq.matches){controlsAnchor.after(controls);for(const [node,anchor] of moves){anchor.after(node);anchor.remove();}moves.clear();for(const el of [quick,links,footer])el.remove();delete home.dataset.jnHomeLayout;delete home.dataset.jnLivingCompact;delete root.dataset.jnMobileScreen;root.style.removeProperty('--jn-hm-dock-height');close();delete root.dataset.jnMobileLang;return;}profileMenu.prepend(controls);const agenda=today.querySelector('#agenda');move(home.querySelector('.home-stage > #memory'),agenda);move(home.querySelector('.home-rail > .family-card'),agenda);const members=today.querySelector('.family-card');members.before(quick,links);members.after(footer);root.dataset.jnMobileScreen='home';home.dataset.jnHomeLayout='ready';home.dataset.jnLivingCompact='ready';paint();refreshCards();reserve();}
new MutationObserver(refreshCards).observe(home.querySelector('.meal-card'),{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-hidden']});
new MutationObserver(refreshCards).observe(root,{attributes:true,attributeFilter:['lang']});
function reserve(){if(mq.matches)root.style.setProperty('--jn-hm-dock-height',Math.ceil(dock.getBoundingClientRect().height)+'px');}
new ResizeObserver(reserve).observe(dock);new MutationObserver(()=>{if(mq.matches)paint()}).observe(root,{attributes:true,attributeFilter:['lang']});
try{const np=parent.document.querySelector('body>.jn-notification-inbox');if(np)new MutationObserver(()=>{if(mq.matches)paint()}).observe(np,{attributes:true,attributeFilter:['hidden']});}catch{}
mq.addEventListener('change',sync);document.addEventListener('pointerdown',e=>{if(opened&&!dock.contains(e.target))close()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){const k=opened;close();bar.querySelector(`[data-key="${k}"]`)?.focus();}});sync();
})();
