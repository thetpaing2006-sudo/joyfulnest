(()=>{'use strict';
// JN-UI-004DE-R5 — Cinematic pure overlay container transform (mobile only),
// dedicated Family Whiteboard sticky-note board, and Family Living Room preview card.
if(parent===window)return;
try{if(parent.location.origin!==location.origin)return;}catch{return;}

const mq=matchMedia('(max-width:1199px)');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const root=document.documentElement;
const $=s=>document.querySelector(s);

const intro=$('.family-intro');
const weather=$('.jn-ui001-weather');
const skyPanel=$('.celestial-panel');
const stack=$('.jn-v6-feature-stack');
if(!$('#top>.today-column')||!intro||!weather||!stack)return;

const OPEN_MS=620, OPEN_EASE='cubic-bezier(.16,1,.3,1)';
const CLOSE_MS=480, CLOSE_EASE='cubic-bezier(.5,0,.1,1)';
const EXPANDED_RADIUS=22;
const Z=2147483000;
const WB_ADMIN_ROLES=new Set(['owner','family_admin','admin']);
const WB_COLORS=['cream','sage','amber','sky','rose'];
const WB_KINDS=['note','reminder','todo'];

const isMM=()=>root.lang==='my';
const tr=(en,my)=>isMM()?my:en;
const contentLang=v=>/[\u1000-\u109f\uaa60-\uaa7f\ua9e0-\ua9ff]/u.test(String(v??''))?'my':'en';
const mk=(tag,cls,text)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(text!==undefined){el.textContent=text;el.lang=contentLang(text);}
  return el;
};
const safeURL=value=>{
  try{
    const u=new URL(value,location.origin);
    return u.origin===location.origin&&(u.pathname.startsWith('/api/')||u.pathname.startsWith('/media/family/'))?u.href:null;
  }catch{return null;}
};

let latestSnapshot=null;
let active=null;
let closing=false;
let timer=0;
let notesScrollRAF=0;
let notesScrollPaused=false;

/* ---------- compact Calendar card (approved Desktop typography) ---------- */
const dateCard=document.createElement('div');
dateCard.tabIndex=0;dateCard.setAttribute('role','button');
dateCard.className='jn-float-date';
dateCard.setAttribute('aria-haspopup','dialog');
dateCard.setAttribute('aria-expanded','false');
const dateFace=mk('div','jn-float-date-face');
dateCard.append(dateFace);

/* ---------- Family Living Room card (replaces Daily Quote slot on mobile) ---------- */
const livingCard=document.createElement('section');
livingCard.tabIndex=0;livingCard.setAttribute('role','button');
livingCard.className='jn-mobile-living-room';
livingCard.setAttribute('aria-haspopup','dialog');
livingCard.setAttribute('aria-expanded','false');

const row=mk('div','jn-mobile-content-row jn-v6-feature-stack');
const taskrow=mk('div','jn-mobile-task-row jn-v6-feature-stack');
const noteCard=stack.querySelector('.jn-v6-card:not(.jn-v717-tasks)');
const tasksCard=stack.querySelector('.jn-v717-tasks');

const moved=new Map();
function move(el,to){
  if(!el||moved.has(el))return;
  const anchor=document.createComment('jn-r5-origin');
  el.before(anchor);moved.set(el,anchor);to.append(el);
}
function restore(el){
  const anchor=moved.get(el);
  if(anchor){anchor.replaceWith(el);moved.delete(el);}
}

function refreshDateCard(){
  const key=window.JNCalendarEngine?.today();
  if(!key)return;
  const dt=new Date(key+'T12:00:00');
  const mm=window.JNMyanmarCalendar?.convert(key);
  const locale=isMM()?'my-MM':'en-US';
  dateFace.replaceChildren(
    mk('small','eyebrow',tr('FAMILY CALENDAR','မိသားစု ပြက္ခဒိန်')),
    mk('small','jn-float-date-month',new Intl.DateTimeFormat(locale,{month:'long',year:'numeric'}).format(dt)),
    mk('strong','jn-float-date-day',new Intl.NumberFormat(locale,{useGrouping:false}).format(dt.getDate())),
    mk('small','jn-float-date-weekday',new Intl.DateTimeFormat(locale,{weekday:'short'}).format(dt))
  );
  if(mm?.fullDate){
    const lunar=mk('small','jn-float-date-lunar');lunar.lang='my';
    if(mm.yearMM&&String(mm.fullDate).includes(mm.yearMM)){
      lunar.append(mk('span','jn-myanmar-year',mm.yearMM),document.createTextNode(' '+String(mm.fullDate).replace(mm.yearMM,'').trimStart()));
    }else lunar.textContent=mm.fullDate;
    dateFace.append(lunar);
  }
  dateCard.setAttribute('aria-label',tr(
    `Family calendar, ${dt.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'})}. Tap to expand.`,
    `မိသားစု ပြက္ခဒိန်၊ ${dt.toLocaleDateString('my-MM',{weekday:'long',month:'long',day:'numeric',year:'numeric'})}။ ဖွင့်ရန် နှိပ်ပါ။`
  ));
  refreshLivingRoomCard();
}

function refreshLivingRoomCard(){
  const posts=latestSnapshot?.posts||[];
  const latest=posts[0]||null;
  livingCard.replaceChildren();
  const top=mk('div','jn-lr-card-top');
  top.append(mk('p','eyebrow',tr('LIVING ROOM','ဧည့်ခန်း')));
  const title=mk('h3','jn-lr-card-title');
  title.append(mk('span','',tr('Family ','မိသားစု ')),mk('em','',tr('Living Room','ဧည့်ခန်း')));
  livingCard.append(top,title);

  if(latest){
    const preview=mk('div','jn-lr-preview');
    const url=latest.photo?safeURL(latest.photo):null;
    if(url){
      const img=document.createElement('img');
      img.className='jn-lr-thumb';img.alt='';img.loading='lazy';img.src=url;
      preview.append(img);
    }
    if(latest.text){
      preview.append(mk('p','jn-lr-snippet',latest.text));
    }
    const meta=[latest.name,latest.time].filter(Boolean).join(' · ');
    if(meta)preview.append(mk('small','jn-v6-meta',meta));
    livingCard.append(preview);
  }else{
    const s=latestSnapshot?.postsStatus;
    livingCard.append(mk('p','jn-bound-empty',
      s==='loading'?tr('Loading moments…','မျှဝေမှုများ ဖတ်နေသည်…')
      :s==='unavailable'?tr('Living Room unavailable.','ဧည့်ခန်း ဖတ်၍မရပါ။')
      :tr('No family posts yet.','မျှဝေမှု မရှိသေးပါ။')
    ));
  }
  const foot=mk('div','jn-lr-card-foot');
  foot.append(mk('span','',tr('Open Living Room','ဧည့်ခန်းသို့')),mk('span','','›'));
  livingCard.append(foot);
  livingCard.setAttribute('aria-label',tr('Family Living Room. Tap to view latest posts.','မိသားစု ဧည့်ခန်း။ နောက်ဆုံးမျှဝေမှုများ ကြည့်ရန် နှိပ်ပါ။'));
}

/* ---------- gentle vertical scroll for compact Family Whiteboard only ---------- */
function stopNotesAutoScroll(){if(notesScrollRAF){cancelAnimationFrame(notesScrollRAF);notesScrollRAF=0;}}
function startNotesAutoScroll(){
  stopNotesAutoScroll();
  if(!mq.matches||reduced.matches||document.hidden||active)return;
  const list=noteCard?.querySelector('.jn-notes-list');
  if(!list||list.scrollHeight<=list.clientHeight+6)return;
  let last=performance.now(),dir=1,holdUntil=last+1800,pos=list.scrollTop;
  const step=now=>{
    if(!mq.matches||reduced.matches||document.hidden||active||!list.isConnected){stopNotesAutoScroll();return;}
    if(!notesScrollPaused&&now>=holdUntil){
      const max=list.scrollHeight-list.clientHeight;
      if(max<=4){stopNotesAutoScroll();return;}
      pos+=dir*Math.min(64,now-last)*0.014;
      if(pos>=max){pos=max;dir=-1;holdUntil=now+2400;}
      else if(pos<=0){pos=0;dir=1;holdUntil=now+2400;}
      list.scrollTop=pos;
    }
    last=now;notesScrollRAF=requestAnimationFrame(step);
  };
  notesScrollRAF=requestAnimationFrame(step);
}
if(noteCard){
  noteCard.addEventListener('pointerenter',()=>{notesScrollPaused=true;},{passive:true});
  noteCard.addEventListener('pointerleave',()=>{notesScrollPaused=false;},{passive:true});
  noteCard.addEventListener('touchstart',()=>{notesScrollPaused=true;},{passive:true});
  noteCard.addEventListener('touchend',()=>{setTimeout(()=>{notesScrollPaused=false;},2400);},{passive:true});
}

/* ---------- pixel-exact snapshot of the origin card ---------- */
const KEEP_ATTRS=new Set(['src','alt','viewBox','viewbox','xmlns','d','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','stroke-dasharray','points','transform','offset','stop-color','stop-opacity','text-anchor','preserveAspectRatio','gradientUnits']);
function snapshot(el,rect){
  const clone=el.cloneNode(true);
  const src=[el,...el.querySelectorAll('*')];
  const dst=[clone,...clone.querySelectorAll('*')];
  for(let i=0;i<src.length;i++){
    const s=src[i],d=dst[i];
    const isSvg=s instanceof SVGElement;
    for(const attr of [...d.attributes]){
      if(attr.name==='style')continue;
      if(isSvg?(attr.name==='id'||attr.name==='class'||attr.name.startsWith('data-')||attr.name.startsWith('aria-')||attr.name==='role'||attr.name==='tabindex'):!KEEP_ATTRS.has(attr.name))d.removeAttribute(attr.name);
    }
    if(isSvg&&!(s instanceof SVGSVGElement)&&s.tagName.toLowerCase()!=='text')continue;
    const cs=getComputedStyle(s);
    let css='';
    for(let j=0;j<cs.length;j++){const p=cs[j];css+=p+':'+cs.getPropertyValue(p)+';';}
    d.setAttribute('style',css+'animation:none;transition:none;');
  }
  clone.setAttribute('aria-hidden','true');
  clone.style.cssText+=`position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;inset:auto;right:auto;bottom:auto;transform:none;box-sizing:border-box;visibility:visible;pointer-events:none;z-index:${Z+4};opacity:1;max-width:none;max-height:none;min-width:0;min-height:0;will-change:transform,opacity;`;
  return clone;
}

/* ---------- small helpers ---------- */
function makeCloseButton(){
  const btn=document.createElement('button');
  btn.type='button';btn.className='jn-float-close';
  btn.setAttribute('aria-label',tr('Close','ပိတ်ရန်'));
  btn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  btn.addEventListener('click',e=>{e.stopPropagation();collapse();});
  return btn;
}
function header(eyebrow,closeBtn){
  const top=mk('div','jn-card-expanded-top');
  top.append(mk('span','eyebrow',eyebrow),closeBtn);
  return top;
}
function detailGrid(items){
  const grid=mk('dl','jn-detail-grid');
  for(const [k,v] of items){const it=mk('div','jn-detail-item');it.append(mk('dt','',k),mk('dd','',v));grid.append(it);}
  return grid;
}
function actions(label,fn){
  const rowEl=mk('div','jn-expanded-actions');
  const b=mk('button','jn-expanded-primary-btn',label);b.type='button';
  b.addEventListener('click',e=>{e.stopPropagation();fn();});
  rowEl.append(b);return rowEl;
}
function goTo(name,arg){finish();parent.JoyfulnestApprovedHome?.action(window,name,arg);}
const none=()=>({nodes:[],cleanup(){}});

/* ---------- Calendar: reuse the original approved component ---------- */
function bindWeekSwipe(weekRow){
  if(!weekRow||weekRow.dataset.jnSwipeBound==='true')return;
  weekRow.dataset.jnSwipeBound='true';
  let sx=0,sy=0,tracking=false;
  weekRow.addEventListener('pointerdown',e=>{
    if(active?.kind!=='calendar'||(e.pointerType==='mouse'&&e.button!==0))return;
    sx=e.clientX;sy=e.clientY;tracking=true;
  },{passive:true});
  weekRow.addEventListener('pointerup',e=>{
    if(!tracking||active?.kind!=='calendar')return;
    tracking=false;
    const dx=e.clientX-sx,dy=e.clientY-sy;
    if(Math.abs(dx)<44||Math.abs(dx)<Math.abs(dy)*1.3)return;
    const dir=dx<0?1:-1;
    window.JNCalendarRuntime?.moveWeek(dir);
    document.dispatchEvent(new Event('jn-approved-visible-week'));
    if(!reduced.matches)weekRow.animate([{opacity:.5,transform:`translate3d(${dir*28}px,0,0)`},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:320,easing:OPEN_EASE});
  },{passive:true});
  weekRow.addEventListener('pointercancel',()=>{tracking=false;},{passive:true});
}
function buildCalendar(detail,closeBtn){
  const datePanel=$('#agenda .date-panel'),todayBridge=$('#agenda .jn-today-bridge'),upcoming=$('#agenda .upcoming-panel');
  const nodes=[];
  const head=mk('div','jn-cal-card-header');
  const top=mk('div','jn-cal-card-toprow');
  top.append(mk('span','eyebrow',tr('FAMILY CALENDAR','မိသားစု ပြက္ခဒိန်')),closeBtn);
  head.append(top);detail.append(head);
  const nav=mk('div','jn-cal-nav-row');
  if(datePanel){
    move(datePanel,detail);nodes.push(datePanel);
    const controls=datePanel.querySelector('.month-controls');
    if(controls){move(controls,nav);nodes.push(controls);}
    bindWeekSwipe(datePanel.querySelector('#week-row'));
  }
  if(todayBridge){move(todayBridge,nav);nodes.push(todayBridge);}
  const sectionHead=datePanel?.querySelector('.section-head');
  if(sectionHead)sectionHead.after(nav);else head.after(nav);
  if(upcoming){
    move(upcoming,detail);nodes.push(upcoming);
    const link=upcoming.querySelector('.jn-calendar-link');
    if(link&&link.dataset.jnR4Bound!=='true'){
      link.dataset.jnR4Bound='true';
      link.addEventListener('click',e=>{
        if(active?.kind!=='calendar')return;
        e.stopImmediatePropagation();e.preventDefault();goTo('calendar');
      },true);
    }
  }
  window.JNCalendarRuntime?.render?.();
  window.JNUpcomingEngine?.render?.();
  return {nodes,cleanup(){nav.remove();head.remove();}};
}

/* ---------- Weather: real Open-Meteo data, honest stale/unavailable states ---------- */
let activeWeatherPainter=null;
function wmoMeta(code,isDay=true){
  if(window.JNWeatherMeta?.info)return window.JNWeatherMeta.info(code,isDay);
  return {icon:'☁',en:'Cloudy',my:'တိမ်ထူ'};
}
function fmtHourLabel(iso,tz){
  if(!iso)return '';
  try{
    const m=String(iso).match(/T(\d{2}):(\d{2})/);
    if(m){
      const h=Number(m[1]);
      return isMM()?`${h}:00`:`${h%12||12}${h<12?'a':'p'}`;
    }
    return new Intl.DateTimeFormat(isMM()?'my-MM':'en-US',{hour:'numeric',timeZone:tz||undefined}).format(new Date(iso));
  }catch{return '';}
}
function fmtWeekdayLabel(isoDate){
  if(!isoDate)return '';
  try{
    const d=new Date(isoDate+'T12:00:00');
    const todayKey=window.JNCalendarEngine?.today?.();
    if(todayKey&&isoDate===todayKey)return tr('Today','ယနေ့');
    return new Intl.DateTimeFormat(isMM()?'my-MM':'en-US',{weekday:'short'}).format(d);
  }catch{return isoDate;}
}
function renderWeatherBody(container,onLayoutChange){
  const body=mk('div','jn-weather-body');
  container.append(body);
  function paint(){
    body.replaceChildren();
    const w=latestSnapshot?.weather;
    const cur=w?.current;
    const st=latestSnapshot?.weatherStatus||'idle';
    const loc=window.JNAstronomy?.getLocation?.();
    const place=latestSnapshot?.weatherLocation||loc?.label||tr('Local area','လက်ရှိဒေသ');

    if(!cur||!Number.isFinite(cur.temperatureC)){
      const hero=mk('div','jn-weather-hero');
      hero.append(
        mk('div','jn-weather-hero-icon','☁'),
        mk('h3','jn-weather-hero-title',tr("Today's weather",'ယနေ့ မိုးလေဝသ')),
        mk('p','jn-weather-hero-sub',
          st==='loading'?tr('Checking weather…','မိုးလေဝသ ဖတ်နေသည်…')
          :(loc&&!loc.supported)?tr('Location unavailable for weather','တည်နေရာ မရရှိသေးပါ')
          :tr('Weather data unavailable','မိုးလေဝသ အချက်အလက် မရရှိသေးပါ')
        )
      );
      body.append(hero);
      const box=mk('div','jn-expanded-section');
      box.append(
        detailGrid([
          [tr('Forecast status','ခန့်မှန်းချက် အခြေအနေ'),st==='loading'?tr('Loading','ဖတ်နေသည်'):tr('Unavailable','မရရှိနိုင်သေး')],
          [tr('Location','တည်နေရာ'),place]
        ])
      );
      if(loc?.supported){
        const retry=mk('button','jn-expanded-primary-btn',tr('Retry weather','ပြန်လည်ရယူရန်'));
        retry.type='button';
        retry.addEventListener('click',e=>{
          e.stopPropagation();
          parent.JoyfulnestApprovedHome?.action(window,'weather-fetch',{lat:loc.lat,lng:loc.lng,zone:loc.zone,label:loc.label,force:true});
        });
        const actRow=mk('div','jn-expanded-actions');actRow.append(retry);box.append(actRow);
      }
      box.append(mk('p','jn-expanded-note',tr('No forecast values are fabricated when the provider is unreachable.','ဝန်ဆောင်မှု မရနိုင်သည့်အခါ ခန့်မှန်းချက် အတုအယောင် မပြသပါ။')));
      body.append(box);
      onLayoutChange?.();
      return;
    }

    const meta=wmoMeta(cur.weatherCode,cur.isDay);
    const hero=mk('div','jn-weather-hero');
    const tempRow=mk('div','jn-weather-hero-temp');
    tempRow.append(mk('span','jn-weather-hero-icon',meta.icon),mk('strong','jn-weather-temp-big',`${Math.round(cur.temperatureC)}°C`));
    hero.append(tempRow,mk('h3','jn-weather-hero-title',tr(meta.en,meta.my)));
    const subParts=[place];
    if(st==='stale'||w.stale===true)subParts.push(tr('Showing cached data','သိမ်းထားသော အချက်အလက်'));
    hero.append(mk('p','jn-weather-hero-sub',subParts.join(' · ')));
    body.append(hero);

    const gridItems=[
      [tr('Feels like','ခံစားရ အပူချိန်'),Number.isFinite(cur.apparentTemperatureC)?`${Math.round(cur.apparentTemperatureC)}°C`:'—'],
      [tr('Humidity','စိုထိုင်းဆ'),Number.isFinite(cur.humidityPercent)?`${Math.round(cur.humidityPercent)}%`:'—'],
      [tr('Rain chance','မိုးရွာနိုင်ခြေ'),Number.isFinite(cur.rainProbability)?`${Math.round(cur.rainProbability)}%`:'—'],
      [tr('Wind','လေတိုက်နှုန်း'),Number.isFinite(cur.windSpeedKmh)?`${Math.round(cur.windSpeedKmh)} km/h`:'—']
    ];
    const metrics=mk('div','jn-expanded-section');
    metrics.append(detailGrid(gridItems));
    body.append(metrics);

    if(Array.isArray(w.hourly)&&w.hourly.length){
      const hSec=mk('div','jn-expanded-section');
      hSec.append(mk('p','eyebrow',tr('HOURLY FORECAST','နာရီအလိုက် ခန့်မှန်းချက်')));
      const strip=mk('div','jn-weather-hourly');
      for(const item of w.hourly.slice(0,12)){
        const hi=wmoMeta(item.weatherCode,item.isDay);
        const col=mk('div','jn-weather-hour-col');
        col.append(
          mk('span','jn-wh-time',fmtHourLabel(item.time,w.timezone)),
          mk('span','jn-wh-icon',hi.icon),
          mk('strong','jn-wh-temp',`${Math.round(item.temperatureC)}°`),
          mk('small','jn-wh-rain',Number.isFinite(item.rainProbability)?`${Math.round(item.rainProbability)}%`:'—')
        );
        strip.append(col);
      }
      hSec.append(strip);
      body.append(hSec);
    }

    if(Array.isArray(w.daily)&&w.daily.length){
      const dSec=mk('div','jn-expanded-section');
      dSec.append(mk('p','eyebrow',tr('5-DAY FORECAST','၅ ရက်စာ ခန့်မှန်းချက်')));
      const list=mk('div','jn-weather-daily');
      for(const day of w.daily.slice(0,5)){
        const di=wmoMeta(day.weatherCode,true);
        const rowEl=mk('div','jn-weather-day-row');
        rowEl.append(
          mk('span','jn-wd-name',fmtWeekdayLabel(day.date)),
          mk('span','jn-wd-icon',di.icon),
          mk('span','jn-wd-rain',Number.isFinite(day.rainProbabilityMax)?`${Math.round(day.rainProbabilityMax)}%`:''),
          mk('span','jn-wd-range',`${Math.round(day.tempMinC)}° / ${Math.round(day.tempMaxC)}°`)
        );
        list.append(rowEl);
      }
      dSec.append(list);
      body.append(dSec);
    }

    const attr=mk('p','jn-weather-attr');
    attr.append(document.createTextNode(tr('Weather data by ','မိုးလေဝသ အချက်အလက်: ')));
    const a1=document.createElement('a');
    a1.href='https://open-meteo.com/';a1.target='_blank';a1.rel='noopener noreferrer';a1.textContent='Open-Meteo.com';
    const a2=document.createElement('a');
    a2.href='https://creativecommons.org/licenses/by/4.0/';a2.target='_blank';a2.rel='noopener noreferrer';a2.textContent='CC BY 4.0';
    attr.append(a1,document.createTextNode(' · '),a2);
    body.append(attr);
    onLayoutChange?.();
  }
  paint();
  return {paint};
}
function buildWeather(detail,closeBtn){
  detail.append(header(tr('WEATHER','မိုးလေဝသ'),closeBtn));
  const {paint}=renderWeatherBody(detail,()=>resizeActiveShell?.());
  activeWeatherPainter=paint;
  const loc=window.JNAstronomy?.getLocation?.();
  if(loc?.supported){
    parent.JoyfulnestApprovedHome?.action(window,'weather-fetch',{lat:loc.lat,lng:loc.lng,zone:loc.zone,label:loc.label});
  }
  return {nodes:[],cleanup(){activeWeatherPainter=null;}};
}

/* ---------- Local Sky & Clock: live landscape + astronomy engine ---------- */
const fmtTime=(d,z)=>d instanceof Date&&Number.isFinite(d.getTime())?(window.JNAstronomy?.time?.(d,z)||'—'):'—';
function buildSky(detail,closeBtn){
  detail.append(header(tr('LOCAL SKY & CLOCK','ကောင်းကင်နှင့် အချိန်'),closeBtn));
  const nodes=[];
  const landscape=skyPanel?.querySelector('.jn-celestial-landscape');
  const stage=mk('div','jn-sky-stage');
  detail.append(stage);
  let spacer=null;
  if(landscape){
    const lr=landscape.getBoundingClientRect();
    spacer=mk('div');
    spacer.setAttribute('aria-hidden','true');
    spacer.style.cssText=`width:${lr.width}px;height:${lr.height}px;visibility:hidden;pointer-events:none;`;
    landscape.before(spacer);
    move(landscape,stage);nodes.push(landscape);
  }
  const where=$('#celestial-location')?.textContent?.trim();
  if(where)detail.append(mk('p','jn-sky-location',where));
  const astro=window.JNAstronomy?.calculate?.(new Date());
  const lunar=typeof window.jnLunarPhase==='function'?window.jnLunarPhase(new Date()):null;
  const items=[];
  if(astro){
    const z=astro.location?.zone;
    if(astro.location?.supported){
      items.push([tr('Sunrise','နေထွက်'),fmtTime(astro.times?.sunrise,z)],[tr('Sunset','နေဝင်'),fmtTime(astro.times?.sunset,z)],
        [tr('Solar noon','မွန်းတည့်'),fmtTime(astro.times?.solarNoon,z)],[tr('Sun altitude','နေအမြင့်'),`${astro.sunAltitude.toFixed(1)}°`]);
    }
    if(lunar?.name)items.push([tr('Moon phase','လအဆင့်'),lunar.name]);
    items.push([tr('Illumination','လအလင်း'),Number.isFinite(astro.illumination?.fraction)?`${Math.round(astro.illumination.fraction*100)}%`:'—']);
    if(astro.location?.supported){
      const mr=fmtTime(astro.moonTimes?.rise,z),ms=fmtTime(astro.moonTimes?.set,z);
      if(mr!=='—')items.push([tr('Moonrise','လထွက်'),mr]);
      if(ms!=='—')items.push([tr('Moonset','လဝင်'),ms]);
    }
    items.push([tr('Time zone','အချိန်ဇုန်'),z||'—']);
  }
  const box=mk('div','jn-expanded-section');
  box.append(detailGrid(items));
  if(astro&&!astro.location?.supported)box.append(mk('p','jn-expanded-note',tr('Solar times are unavailable for this time zone.','ဤအချိန်ဇုန်အတွက် နေထွက်/နေဝင်ချိန် မရရှိသေးပါ။')));
  detail.append(box);
  return {nodes,cleanup(){spacer?.remove();stage.remove();}};
}

/* ---------- Family Living Room overlay (latest real posts) ---------- */
function buildLivingRoom(detail,closeBtn){
  detail.append(header(tr('FAMILY LIVING ROOM','မိသားစု ဧည့်ခန်း'),closeBtn));
  const list=mk('div','jn-expanded-notes-list');
  const posts=latestSnapshot?.posts||[];
  if(posts.length){
    for(const p of posts){
      const item=mk('button','jn-lr-overlay-post');item.type='button';
      const url=p.photo?safeURL(p.photo):null;
      if(url){
        const img=document.createElement('img');
        img.className='jn-lr-overlay-photo';img.alt='';img.loading='lazy';img.src=url;
        item.append(img);
      }
      const copy=mk('div','jn-lr-overlay-copy');
      if(p.text)copy.append(mk('p','jn-bound-note',p.text));
      copy.append(mk('small','jn-v6-meta',[p.name,p.time].filter(Boolean).join(' · ')));
      item.append(copy);
      item.addEventListener('click',e=>{e.stopPropagation();goTo('hub-post',p.id);});
      list.append(item);
    }
  }else{
    const s=latestSnapshot?.postsStatus;
    list.append(mk('p','jn-expanded-note',
      s==='loading'?tr('Loading moments…','မျှဝေမှုများ ဖတ်နေသည်…')
      :s==='unavailable'?tr('Living Room unavailable.','ဧည့်ခန်း ဖတ်၍မရပါ။')
      :tr('No family posts yet.','မျှဝေမှု မရှိသေးပါ။')
    ));
  }
  detail.append(list,actions(tr('Visit the Living Room','ဧည့်ခန်းသို့ သွားရန်'),()=>goTo('hub')));
  return none();
}

/* ---------- Family Whiteboard: dedicated real sticky notes feature ---------- */
const wbKindLabel=k=>({note:tr('Note','မှတ်စု'),reminder:tr('Reminder','သတိပေး'),todo:tr('To-do','လုပ်စရာ')}[k]||tr('Note','မှတ်စု'));
function formatShortDate(iso){
  if(!iso)return '';
  try{return new Intl.DateTimeFormat(isMM()?'my-MM':'en-US',{month:'short',day:'numeric'}).format(new Date(iso));}
  catch{return '';}
}
function renderWhiteboardBody(container,openComposerInit,onLayoutChange){
  let composerOpen=!!openComposerInit;
  let selectedKind='note';
  let selectedColor='cream';
  let selectedPin=false;
  let scrollRAF=0;

  // 1. Live board sits FIRST so family notes are immediately visible (up to 5 at a time).
  const listWrap=mk('div','jn-wb-board');

  // 2. Smooth cinematic fade + opacity scroll painter (matches JNUpcomingEngine physics).
  function paintScrollFade(){
    scrollRAF=0;
    const cards=[...listWrap.querySelectorAll('.jn-wb-sticky')];
    if(reduced.matches||!listWrap.classList.contains('jn-wb-scroll-enabled')||!cards.length){
      for(const c of cards){c.style.removeProperty('opacity');c.style.removeProperty('transform');}
      return;
    }
    const bounds=listWrap.getBoundingClientRect();
    const h=Math.max(bounds.height,1);
    const edgeZone=Math.min(72,h*0.24);
    const effects=cards.map(c=>{
      const r=c.getBoundingClientRect();
      const topDist=r.bottom-bounds.top;
      const botDist=bounds.bottom-r.top;
      const fadeTop=topDist<edgeZone?Math.max(0.18,topDist/edgeZone):1;
      const fadeBot=botDist<edgeZone?Math.max(0.18,botDist/edgeZone):1;
      const opacity=Math.min(fadeTop,fadeBot);
      const scale=0.95+opacity*0.05;
      return {c,opacity,scale};
    });
    for(const {c,opacity,scale} of effects){
      c.style.opacity=opacity.toFixed(3);
      c.style.transform=`scale(${scale.toFixed(4)})`;
    }
  }
  function scheduleFade(){if(!scrollRAF)scrollRAF=requestAnimationFrame(paintScrollFade);}
  listWrap.addEventListener('scroll',scheduleFade,{passive:true});

  function measureBoardHeight(){
    const cards=[...listWrap.querySelectorAll('.jn-wb-sticky')];
    const shouldScroll=cards.length>5;
    listWrap.classList.toggle('jn-wb-scroll-enabled',shouldScroll);
    if(!shouldScroll){
      listWrap.style.removeProperty('height');
      listWrap.style.removeProperty('max-height');
      scheduleFade();
      return;
    }
    const gap=parseFloat(getComputedStyle(listWrap).rowGap)||9;
    // Show 5 full sticky notes clearly, with top/bottom fade while scrolling beyond 5.
    const h=cards.slice(0,5).reduce((sum,el)=>sum+el.offsetHeight,gap*4);
    if(h>0){
      listWrap.style.height=Math.min(h,Math.round((window.visualViewport?.height||window.innerHeight)*0.56))+'px';
    }
    scheduleFade();
  }

  // 3. Bottom composer dock: compact + bar with Color swatches & To-do date/time link.
  const dock=mk('div','jn-wb-dock');
  const quickBar=mk('div','jn-wb-quickbar');
  const quickColors=mk('div','jn-wb-swatches');
  for(const c of WB_COLORS){
    const s=mk('button','jn-wb-swatch'+(c===selectedColor?' is-active':''));
    s.type='button';s.dataset.wbColor=c;s.setAttribute('aria-label',c);
    s.addEventListener('click',e=>{
      e.stopPropagation();
      selectedColor=c;
      syncSwatches();
      if(!composerOpen)openComposer();
    });
    quickColors.append(s);
  }
  const addBtn=mk('button','jn-wb-add-circle','+');
  addBtn.type='button';
  addBtn.setAttribute('aria-label',tr('Add sticky note','မှတ်စုအသစ်ထည့်ရန်'));
  addBtn.addEventListener('click',e=>{e.stopPropagation();if(composerOpen)closeComposer();else openComposer();});
  quickBar.append(quickColors,addBtn);

  const composer=mk('form','jn-wb-composer');
  composer.hidden=!composerOpen;
  const textarea=document.createElement('textarea');
  textarea.className='jn-wb-input';
  textarea.rows=2;
  textarea.maxLength=280;
  textarea.placeholder=tr('Write a quick note, reminder, or to-do…','ချက်ချင်းပြောချင်တာ၊ သတိပေးချက်၊ လုပ်စရာလေး ရေးပါ…');
  textarea.setAttribute('aria-label',tr('Whiteboard note text','သင်ပုန်းမှတ်စု စာသား'));

  const kindRow=mk('div','jn-wb-pills');
  const scheduleRow=mk('div','jn-wb-schedule');
  scheduleRow.hidden=true;
  const todayStr=window.JNCalendarEngine?.today?.()||new Date().toISOString().slice(0,10);
  const dateInput=document.createElement('input');
  dateInput.type='date';dateInput.className='jn-wb-date';dateInput.value=todayStr;
  dateInput.setAttribute('aria-label',tr('Task date','လုပ်စရာ ရက်စွဲ'));
  const timeInput=document.createElement('input');
  timeInput.type='time';timeInput.className='jn-wb-time';
  timeInput.setAttribute('aria-label',tr('Task time','လုပ်စရာ အချိန်'));
  const syncNote=mk('span','jn-wb-sync-hint',tr('Links with Things to do','Things to do နှင့် ချိတ်ဆက်မည်'));
  scheduleRow.append(dateInput,timeInput,syncNote);

  for(const k of WB_KINDS){
    const b=mk('button','jn-wb-pill'+(k===selectedKind?' is-active':''),wbKindLabel(k));
    b.type='button';b.dataset.kind=k;
    b.addEventListener('click',()=>{
      selectedKind=k;
      for(const el of kindRow.querySelectorAll('button'))el.classList.toggle('is-active',el.dataset.kind===k);
      scheduleRow.hidden=k!=='todo';
      onLayoutChange?.();
    });
    kindRow.append(b);
  }

  const toolsRow=mk('div','jn-wb-tools');
  const pinToggle=mk('button','jn-wb-pin-toggle',tr('Pin','ထိပ်တင်'));
  pinToggle.type='button';pinToggle.setAttribute('aria-pressed','false');
  pinToggle.addEventListener('click',()=>{
    selectedPin=!selectedPin;
    pinToggle.classList.toggle('is-active',selectedPin);
    pinToggle.setAttribute('aria-pressed',String(selectedPin));
  });
  const formSwatches=mk('div','jn-wb-swatches');
  for(const c of WB_COLORS){
    const s=mk('button','jn-wb-swatch'+(c===selectedColor?' is-active':''));
    s.type='button';s.dataset.wbColor=c;s.setAttribute('aria-label',c);
    s.addEventListener('click',()=>{selectedColor=c;syncSwatches();});
    formSwatches.append(s);
  }
  toolsRow.append(formSwatches,pinToggle);

  function syncSwatches(){
    for(const el of dock.querySelectorAll('.jn-wb-swatch'))el.classList.toggle('is-active',el.dataset.wbColor===selectedColor);
  }

  const errorBox=mk('p','jn-wb-error');errorBox.hidden=true;
  const submitRow=mk('div','jn-wb-submit-row');
  const cancelBtn=mk('button','jn-wb-cancel-btn',tr('Cancel','ပယ်ဖျက်'));
  cancelBtn.type='button';
  cancelBtn.addEventListener('click',closeComposer);
  const saveBtn=mk('button','jn-expanded-primary-btn',tr('Post to board','သင်ပုန်းမှာကပ်မည်'));
  saveBtn.type='submit';
  submitRow.append(cancelBtn,saveBtn);
  composer.append(textarea,kindRow,scheduleRow,toolsRow,errorBox,submitRow);

  function openComposer(){
    composerOpen=true;composer.hidden=false;quickBar.hidden=true;errorBox.hidden=true;
    onLayoutChange?.();
    requestAnimationFrame(()=>textarea.focus({preventScroll:true}));
  }
  function closeComposer(){
    composerOpen=false;composer.hidden=true;quickBar.hidden=false;errorBox.hidden=true;
    onLayoutChange?.();
  }
  quickBar.hidden=composerOpen;
  dock.append(quickBar,composer);

  function paintList(){
    listWrap.replaceChildren();
    const items=Array.isArray(latestSnapshot?.whiteboard)?latestSnapshot.whiteboard:[];
    const status=latestSnapshot?.whiteboardStatus;
    const me=latestSnapshot?.userId||'';
    const isAdmin=WB_ADMIN_ROLES.has(latestSnapshot?.role);

    if(!items.length){
      listWrap.append(mk('p','jn-expanded-note',
        status==='loading'?tr('Loading whiteboard…','သင်ပုန်း ဖတ်နေသည်…')
        :status==='migration_required'?tr('Whiteboard storage is not set up yet.','သင်ပုန်း သိမ်းဆည်းမှု မချိတ်ဆက်ရသေးပါ။')
        :status==='unavailable'?tr('Whiteboard unavailable.','သင်ပုန်း ဖတ်၍မရပါ။')
        :tr('No sticky notes yet. Tap + below to stick a note, reminder, or to-do.','သင်ပုန်းပေါ်မှာ မှတ်စု မရှိသေးပါ။ အောက်က + လေးနှိပ်ပြီး ချက်ချင်းကပ်လိုက်ပါ။')
      ));
      measureBoardHeight();
      onLayoutChange?.();
      return;
    }

    for(const item of items){
      const card=mk('article','jn-wb-sticky'+(item.completed?' is-done':'')+(item.pinned?' is-pinned':''));
      card.dataset.wbColor=item.color||'cream';

      const top=mk('div','jn-wb-sticky-top');
      const badges=mk('div','jn-wb-badges');
      badges.append(mk('span','jn-wb-kind-tag',wbKindLabel(item.kind)));
      if(item.kind==='todo'&&(item.dueDate||item.dueTime)){
        const sched=[item.dueDate?formatShortDate(item.dueDate+'T12:00:00'):'',item.dueTime||''].filter(Boolean).join(' · ');
        if(sched)badges.append(mk('span','jn-wb-due-badge',sched));
      }
      top.append(badges);

      const ctrls=mk('div','jn-wb-sticky-ctrls');
      if(item.kind==='todo'||item.kind==='reminder'){
        const chk=mk('button','jn-wb-icon-btn'+(item.completed?' is-active':''),item.completed?'✓':'○');
        chk.type='button';chk.setAttribute('aria-label',item.completed?tr('Mark active','ပြန်ဖွင့်ရန်'):tr('Mark done','ပြီးဆုံးကြောင်းမှတ်ရန်'));
        chk.addEventListener('click',async e=>{
          e.stopPropagation();chk.disabled=true;
          const res=await parent.JoyfulnestApprovedHome?.action(window,'whiteboard-update',{id:item.id,completed:!item.completed});
          chk.disabled=false;
          if(res?.ok)paintList();
        });
        ctrls.append(chk);
      }

      const pin=mk('button','jn-wb-icon-btn'+(item.pinned?' is-active':''),item.pinned?'★':'☆');
      pin.type='button';pin.setAttribute('aria-label',item.pinned?tr('Unpin note','ထိပ်တင်ဖြုတ်ရန်'):tr('Pin note','ထိပ်တင်ရန်'));
      pin.addEventListener('click',async e=>{
        e.stopPropagation();pin.disabled=true;
        const res=await parent.JoyfulnestApprovedHome?.action(window,'whiteboard-update',{id:item.id,pinned:!item.pinned});
        pin.disabled=false;
        if(res?.ok)paintList();
      });
      ctrls.append(pin);

      if(item.createdBy===me||isAdmin){
        const del=mk('button','jn-wb-icon-btn is-danger','×');
        del.type='button';del.setAttribute('aria-label',tr('Remove note','မှတ်စုဖျက်ရန်'));
        del.addEventListener('click',async e=>{
          e.stopPropagation();del.disabled=true;
          const res=await parent.JoyfulnestApprovedHome?.action(window,'whiteboard-delete',{id:item.id});
          del.disabled=false;
          if(res?.ok)paintList();
        });
        ctrls.append(del);
      }
      top.append(ctrls);

      const body=mk('p','jn-wb-sticky-body',item.body);
      const meta=mk('small','jn-wb-sticky-meta',[item.authorName,formatShortDate(item.createdAt)].filter(Boolean).join(' · '));
      card.append(top,body,meta);
      listWrap.append(card);
    }
    requestAnimationFrame(()=>{measureBoardHeight();onLayoutChange?.();});
  }

  composer.addEventListener('submit',async e=>{
    e.preventDefault();e.stopPropagation();
    const text=textarea.value.trim();
    if(!text){
      errorBox.textContent=tr('Please write a short note first.','မှတ်စု စာသား အရင်ရေးပါ။');
      errorBox.hidden=false;onLayoutChange?.();textarea.focus();return;
    }
    errorBox.hidden=true;saveBtn.disabled=true;
    const payload={
      body:text,kind:selectedKind,color:selectedColor,pinned:selectedPin
    };
    if(selectedKind==='todo'){
      payload.dueDate=dateInput.value||todayStr;
      if(timeInput.value)payload.dueTime=timeInput.value;
    }
    const res=await parent.JoyfulnestApprovedHome?.action(window,'whiteboard-create',payload);
    saveBtn.disabled=false;
    if(res?.ok){
      textarea.value='';selectedPin=false;timeInput.value='';
      pinToggle.classList.remove('is-active');pinToggle.setAttribute('aria-pressed','false');
      composerOpen=false;composer.hidden=true;quickBar.hidden=false;
      paintList();
    }else{
      errorBox.textContent=res?.error||tr('Could not save note.','မှတ်စု သိမ်း၍မရပါ။');
      errorBox.hidden=false;onLayoutChange?.();
    }
  });

  paintList();
  container.append(listWrap,dock);
  if(composerOpen)setTimeout(()=>textarea.focus({preventScroll:true}),180);
  return {paintList,cleanup(){if(scrollRAF)cancelAnimationFrame(scrollRAF);scrollRAF=0;}};
}

let activeWbPainter=null;
function buildWhiteboard(detail,closeBtn,openComposer=false){
  detail.append(header(tr('FAMILY WHITEBOARD','မိသားစု သင်ပုန်း'),closeBtn));
  const {paintList,cleanup}=renderWhiteboardBody(detail,openComposer,()=>resizeActiveShell());
  activeWbPainter=paintList;
  parent.JoyfulnestApprovedHome?.action(window,'whiteboard-refresh');
  return {nodes:[],cleanup(){activeWbPainter=null;cleanup?.();}};
}

/* ---------- Things to do: real tasks + existing completion action ---------- */
function buildTasks(detail,closeBtn){
  detail.append(header(tr('THINGS TO DO','လုပ်စရာများ'),closeBtn));
  const list=mk('div','jn-expanded-tasks-list');
  const todayKey=window.JNCalendarEngine?.today?.()||'';
  const family=(latestSnapshot?.events||[]).filter(e=>e.visibility==='family'&&e.type==='task'&&e.date>=todayKey).sort((a,b)=>a.date.localeCompare(b.date));
  const personal=(latestSnapshot?.personalTasks||[]).slice().sort((a,b)=>String(a.dueDate||'').localeCompare(String(b.dueDate||'')));
  if(family.length){
    list.append(mk('p','jn-expanded-subhead',tr('Family tasks','မိသားစု လုပ်စရာများ')));
    for(const t of family){
      const r=mk('button','jn-expanded-task-row');r.type='button';
      r.append(mk('span','jn-expanded-task-title',t.title),mk('small','jn-expanded-task-meta',[t.date,t.time||tr('All day','တစ်နေ့လုံး')].join(' · ')));
      r.addEventListener('click',e=>{e.stopPropagation();goTo('calendar-date',t.date);});
      list.append(r);
    }
  }
  if(personal.length){
    list.append(mk('p','jn-expanded-subhead',tr('Private tasks','ကိုယ်ပိုင် လုပ်စရာများ')));
    for(const t of personal){
      const r=mk('label','jn-expanded-task-check');
      const cb=document.createElement('input');cb.type='checkbox';
      cb.setAttribute('aria-label',tr(`Mark ${t.title} complete`,`${t.title} ပြီးဆုံးကြောင်း မှတ်သားရန်`));
      cb.addEventListener('change',async e=>{
        e.stopPropagation();cb.disabled=true;
        const ok=await parent.JoyfulnestApprovedHome?.action(window,'complete-personal-task',{id:t.id,completed:cb.checked});
        if(ok)r.classList.toggle('is-done',cb.checked);else cb.checked=!cb.checked;
        cb.disabled=false;
      });
      const copy=mk('span','jn-expanded-task-copy');
      copy.append(mk('span','jn-expanded-task-title',t.title));
      if(t.dueDate)copy.append(mk('small','jn-expanded-task-meta',t.dueDate));
      r.append(cb,copy);list.append(r);
    }
  }
  if(!family.length&&!personal.length){
    list.append(mk('p','jn-expanded-note',latestSnapshot?.calendarLoaded?tr('No scheduled tasks right now.','လက်ရှိ လုပ်စရာ မရှိသေးပါ။'):tr('Tasks unavailable.','လုပ်စရာများ ဖတ်၍မရပါ။')));
  }
  detail.append(list,actions(tr('View family tasks','မိသားစုလုပ်စရာများ'),()=>goTo('family-tasks')));
  return none();
}

const builders={
  calendar:buildCalendar,
  weather:buildWeather,
  sky:buildSky,
  notes:buildWhiteboard,
  whiteboard:buildWhiteboard,
  living:buildLivingRoom,
  tasks:buildTasks
};

/* ---------- geometry ---------- */
function lockScroll(){
  const sw=window.innerWidth-root.clientWidth;
  const o=document.body.style.overflow,p=document.body.style.paddingRight;
  if(sw>0)document.body.style.paddingRight=sw+'px';
  document.body.style.overflow='hidden';
  return ()=>{document.body.style.overflow=o;document.body.style.paddingRight=p;};
}
function targetRect(shell,kind,O){
  const vw=root.clientWidth||window.innerWidth;
  const vh=window.visualViewport?.height||window.innerHeight;
  const pad=vw<=370?12:16;
  let w=Math.min(vw-pad*2,440);
  if(O.width>w&&O.width<=vw-16)w=O.width;
  const maxH=Math.max(180,vh-36);
  const prevLeft=shell.style.left,prevTop=shell.style.top,prevH=shell.style.height;
  shell.style.left='-9999px';shell.style.top='0px';
  shell.style.width=w+'px';shell.style.height='auto';shell.style.maxHeight=maxH+'px';
  const h=Math.min(Math.max(Math.ceil(shell.getBoundingClientRect().height),120),maxH);
  const left=Math.round((vw-w)/2);
  const ideal=kind==='calendar'?Math.round((vh-h)*0.30):Math.round((vh-h)/2);
  const top=Math.max(18,Math.min(vh-h-18,ideal));
  shell.style.left=prevLeft;shell.style.top=prevTop;shell.style.height=prevH;shell.style.maxHeight='';
  return {left,top,width:Math.round(w),height:h};
}
function resizeActiveShell(){
  if(!active||closing)return;
  const a=active;
  const T=targetRect(a.shell,a.kind,a.O);
  a.T=T;
  Object.assign(a.shell.style,{left:T.left+'px',top:T.top+'px',width:T.width+'px',height:T.height+'px'});
  Object.assign(a.halo.style,box(T,EXPANDED_RADIUS,{boxShadow:haloShadow()}));
  a.shell.style.overflowY=a.shell.scrollHeight>a.shell.clientHeight+2?'auto':'hidden';
}
const insetFor=(T,w,h,r)=>`inset(0px ${Math.max(0,T.width-w).toFixed(2)}px ${Math.max(0,T.height-h).toFixed(2)}px 0px round ${r}px)`;
const NO_SHADOW='0 0 0 0 rgba(0,0,0,0), 0 0 0 0 rgba(0,0,0,0)';
function haloShadow(){
  return root.dataset.theme==='night'
    ?'0 30px 80px -8px rgba(0,0,0,.55), 0 8px 24px rgba(0,0,0,.28)'
    :'0 30px 70px -10px rgba(24,39,31,.28), 0 8px 22px rgba(24,39,31,.10)';
}
const box=(r,radius,extra={})=>({left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:radius+'px',...extra});
function cancelAll(list){for(const a of list){try{a.cancel();}catch{}}list.length=0;}

/* ---------- open ---------- */
function open(origin,kind,build){
  if(active||!mq.matches||!origin)return;
  const O=origin.getBoundingClientRect();
  if(!O.width||!O.height)return;
  stopNotesAutoScroll();

  const rO=parseFloat(getComputedStyle(origin).borderTopLeftRadius)||16;
  const ghost=snapshot(origin,O);
  const scrollY=window.scrollY;
  const lastFocus=document.activeElement instanceof HTMLElement?document.activeElement:origin;
  const unlock=lockScroll();

  const backdrop=mk('div','jn-card-backdrop');
  backdrop.setAttribute('aria-hidden','true');
  backdrop.addEventListener('click',e=>{e.stopPropagation();collapse();});

  const shell=mk('div','jn-card-expanded jn-card-shell');
  shell.dataset.jnKind=kind;
  shell.setAttribute('role','dialog');
  shell.setAttribute('aria-modal','true');
  const detail=mk('div','jn-card-detail');
  shell.append(detail);
  const halo=mk('div','jn-card-halo');
  halo.setAttribute('aria-hidden','true');

  document.body.append(backdrop,shell,halo,ghost);
  const closeBtn=makeCloseButton();
  const extra=(build||builders[kind]||none)(detail,closeBtn)||none();
  const label=detail.querySelector('.eyebrow')?.textContent;
  if(label)shell.setAttribute('aria-label',label);

  const T=targetRect(shell,kind,O);
  Object.assign(shell.style,{left:T.left+'px',top:T.top+'px',width:T.width+'px',height:T.height+'px'});
  Object.assign(halo.style,box(T,EXPANDED_RADIUS,{boxShadow:haloShadow()}));

  const prevVis=origin.style.visibility;
  origin.style.visibility='hidden';
  const prevExpanded=origin.getAttribute('aria-expanded');
  if(prevExpanded!==null)origin.setAttribute('aria-expanded','true');
  root.dataset.jnCardOpen=kind;

  const a={origin,kind,O,T,rO,ghost,backdrop,shell,halo,detail,extra,unlock,scrollY,lastFocus,prevVis,prevExpanded,anims:[]};
  active=a;

  if(reduced.matches||!shell.animate){
    ghost.style.opacity='0';
    shell.style.overflowY=shell.scrollHeight>shell.clientHeight+2?'auto':'hidden';
  }else{
    const dx=O.left-T.left,dy=O.top-T.top;
    a.anims.push(
      shell.animate([
        {transform:`translate3d(${dx}px,${dy}px,0)`,clipPath:insetFor(T,O.width,O.height,rO)},
        {transform:'translate3d(0,0,0)',clipPath:insetFor(T,T.width,T.height,EXPANDED_RADIUS)}
      ],{duration:OPEN_MS,easing:OPEN_EASE}),
      shell.animate([{opacity:0},{opacity:1}],{duration:140,easing:'linear'}),
      halo.animate([box(O,rO,{boxShadow:NO_SHADOW,opacity:0}),box(T,EXPANDED_RADIUS,{boxShadow:haloShadow(),opacity:1})],{duration:OPEN_MS,easing:OPEN_EASE}),
      ghost.animate([{transform:'translate3d(0,0,0)'},{transform:`translate3d(${T.left-O.left}px,${T.top-O.top}px,0)`}],{duration:OPEN_MS,easing:OPEN_EASE,fill:'forwards'}),
      ghost.animate([{opacity:1},{opacity:0}],{duration:240,delay:40,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}),
      detail.animate([{opacity:0,transform:'translate3d(0,14px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}],{duration:460,delay:150,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'}),
      backdrop.animate([{opacity:0},{opacity:1}],{duration:460,easing:'cubic-bezier(.22,1,.36,1)'})
    );
    a.anims[0].finished.then(()=>{
      if(active===a&&!closing){
        shell.style.overflowY=shell.scrollHeight>shell.clientHeight+2?'auto':'hidden';
        if(kind==='calendar')window.JNUpcomingEngine?.render?.();
      }
    },()=>{});
  }
  closeBtn.focus({preventScroll:true});
}

/* ---------- collapse ---------- */
function collapse(){
  if(!active||closing)return;
  const a=active;
  if(reduced.matches||!a.shell.animate){finish();return;}
  closing=true;

  const O=a.origin.getBoundingClientRect();
  if(!O.width||!O.height){finish();return;}
  const scs=getComputedStyle(a.shell),hcs=getComputedStyle(a.halo),gcs=getComputedStyle(a.ghost);
  const from={transform:scs.transform==='none'?'translate3d(0,0,0)':scs.transform,clipPath:scs.clipPath==='none'?insetFor(a.T,a.T.width,a.T.height,EXPANDED_RADIUS):scs.clipPath};
  const haloFrom={left:hcs.left,top:hcs.top,width:hcs.width,height:hcs.height,borderRadius:hcs.borderTopLeftRadius,boxShadow:hcs.boxShadow==='none'?NO_SHADOW:hcs.boxShadow,opacity:hcs.opacity};
  const ghostFrom={transform:gcs.transform==='none'?'translate3d(0,0,0)':gcs.transform,opacity:gcs.opacity};
  const detailOpacity=getComputedStyle(a.detail).opacity;
  const backdropOpacity=getComputedStyle(a.backdrop).opacity;
  cancelAll(a.anims);
  a.shell.style.overflowY='hidden';

  const dx=O.left-a.T.left,dy=O.top-a.T.top;
  const fade=Math.min(220,CLOSE_MS*0.46);
  a.anims.push(
    a.detail.animate([{opacity:detailOpacity},{opacity:0}],{duration:170,easing:'cubic-bezier(.4,0,1,1)',fill:'forwards'}),
    a.shell.animate([from,{transform:`translate3d(${dx}px,${dy}px,0)`,clipPath:insetFor(a.T,O.width,O.height,a.rO)}],{duration:CLOSE_MS,easing:CLOSE_EASE,fill:'forwards'}),
    a.halo.animate([haloFrom,box(O,a.rO,{boxShadow:NO_SHADOW,opacity:1})],{duration:CLOSE_MS,easing:CLOSE_EASE,fill:'forwards'}),
    a.ghost.animate([{transform:ghostFrom.transform},{transform:'translate3d(0,0,0)'}],{duration:CLOSE_MS,easing:CLOSE_EASE,fill:'forwards'}),
    a.ghost.animate([{opacity:ghostFrom.opacity},{opacity:1}],{duration:fade,delay:CLOSE_MS-fade,easing:'cubic-bezier(0,0,.2,1)',fill:'both'}),
    a.shell.animate([{opacity:1},{opacity:0}],{duration:fade,delay:CLOSE_MS-fade,easing:'linear',fill:'forwards'}),
    a.halo.animate([{opacity:1},{opacity:0}],{duration:fade,delay:CLOSE_MS-fade,easing:'linear',fill:'forwards',composite:'replace'}),
    a.backdrop.animate([{opacity:backdropOpacity},{opacity:0}],{duration:CLOSE_MS,easing:'cubic-bezier(.4,0,.2,1)',fill:'forwards'})
  );
  a.anims[1].finished.then(()=>{if(active===a)finish();},()=>{if(active===a)finish();});
}

function finish(){
  if(!active)return;
  const a=active;
  active=null;closing=false;
  a.extra.cleanup?.();
  for(const n of [...(a.extra.nodes||[])].reverse())restore(n);
  a.origin.style.visibility=a.prevVis;
  if(!a.origin.getAttribute('style'))a.origin.removeAttribute('style');
  if(a.prevExpanded!==null)a.origin.setAttribute('aria-expanded',a.prevExpanded);
  a.shell.remove();a.halo.remove();a.ghost.remove();a.backdrop.remove();
  cancelAll(a.anims);
  delete root.dataset.jnCardOpen;
  a.unlock();
  if(Math.abs(window.scrollY-a.scrollY)>1)window.scrollTo({top:a.scrollY,behavior:'instant'});
  if(a.kind==='calendar')refreshDateCard();
  (a.lastFocus?.isConnected?a.lastFocus:a.origin)?.focus?.({preventScroll:true});
  startNotesAutoScroll();
}

/* ---------- desktop Whiteboard modal fallback (clean glass modal, zero regression) ---------- */
let desktopWb=null;
function openWhiteboardModal(){
  if(desktopWb){desktopWb.backdrop.remove();desktopWb.dialog.remove();desktopWb=null;}
  const backdrop=mk('div','jn-card-backdrop');
  const dialog=mk('div','jn-desktop-wb-dialog');
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  const close=()=>{
    backdrop.remove();dialog.remove();desktopWb=null;activeWbPainter=null;
  };
  backdrop.addEventListener('click',close);
  const closeBtn=document.createElement('button');
  closeBtn.type='button';closeBtn.className='jn-float-close';
  closeBtn.setAttribute('aria-label',tr('Close','ပိတ်ရန်'));
  closeBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  closeBtn.addEventListener('click',close);
  dialog.append(header(tr('FAMILY WHITEBOARD','မိသားစု သင်ပုန်း'),closeBtn));
  const {paintList}=renderWhiteboardBody(dialog,false);
  activeWbPainter=paintList;
  document.body.append(backdrop,dialog);
  desktopWb={backdrop,dialog,close};
  parent.JoyfulnestApprovedHome?.action(window,'whiteboard-refresh');
}

let desktopWeather=null;
function openWeatherModal(){
  if(desktopWeather){desktopWeather.close();}
  const backdrop=mk('div','jn-card-backdrop');
  const dialog=mk('div','jn-desktop-wb-dialog jn-desktop-weather-dialog');
  dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
  const close=()=>{
    backdrop.remove();dialog.remove();desktopWeather=null;activeWeatherPainter=null;
  };
  backdrop.addEventListener('click',close);
  const closeBtn=document.createElement('button');
  closeBtn.type='button';closeBtn.className='jn-float-close';
  closeBtn.setAttribute('aria-label',tr('Close','ပိတ်ရန်'));
  closeBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  closeBtn.addEventListener('click',close);
  dialog.append(header(tr('WEATHER','မိုးလေဝသ'),closeBtn));
  const {paint}=renderWeatherBody(dialog);
  activeWeatherPainter=paint;
  document.body.append(backdrop,dialog);
  desktopWeather={backdrop,dialog,close};
  const loc=window.JNAstronomy?.getLocation?.();
  if(loc?.supported){
    parent.JoyfulnestApprovedHome?.action(window,'weather-fetch',{lat:loc.lat,lng:loc.lng,zone:loc.zone,label:loc.label});
  }
}

/* ---------- member profile & Family Connect notice ---------- */
function openMember(memberRow){
  const name=memberRow.dataset.memberName||memberRow.querySelector('strong')?.textContent||'';
  const role=memberRow.dataset.memberRole||memberRow.querySelector('small')?.textContent||'';
  const online=memberRow.dataset.memberOnline==='true';
  const photo=memberRow.querySelector('img')?.src||'';
  open(memberRow.querySelector('.avatar')||memberRow,'member',(detail,closeBtn)=>{
    detail.append(header(tr('FAMILY MEMBER','မိသားစုဝင်'),closeBtn));
    const body=mk('div','jn-member-float-body');
    const av=mk('span','avatar avatar-large jn-bound-avatar');
    if(photo){const img=document.createElement('img');img.alt='';img.src=photo;const m=mk('span','jn-avatar-crop');m.append(img);av.append(m);}
    else av.textContent=String(name||'?').trim().charAt(0);
    body.append(av,mk('h3','jn-member-float-name',name),mk('p','jn-member-float-role',role||tr('Family member','မိသားစုဝင်')),
      mk('span','jn-member-float-status'+(online?' is-online':''),online?tr('Online now','အွန်လိုင်း ရှိနေသည်'):tr('Offline','အော့ဖ်လိုင်း')),
      actions(tr('View our family','တို့မိသားစုကို ကြည့်ရန်'),()=>goTo('family')));
    detail.append(body);
    return none();
  });
}
function openNotice(origin,{eyebrow,title,body}){
  open(origin,'notice',(detail,closeBtn)=>{
    const wrap=mk('div','jn-notice-float-body');
    wrap.append(mk('h3','jn-notice-float-title',title||''),mk('p','jn-expanded-note',body||''));
    detail.append(header(eyebrow||'',closeBtn),wrap,actions(tr('Got it','နားလည်ပါပြီ'),collapse));
    return none();
  });
}

/* ---------- bindings ---------- */
function bindCard(el,kind){
  if(!el)return;
  el.addEventListener('click',e=>{
    if(active||!mq.matches||e.target.closest('button,a,[data-approved-action],[data-post]'))return;
    open(el,kind);
  });
  el.addEventListener('keydown',e=>{
    if(active||!mq.matches||e.target!==el||(e.key!=='Enter'&&e.key!==' '))return;
    e.preventDefault();open(el,kind);
  });
}
bindCard(dateCard,'calendar');
bindCard(weather,'weather');
bindCard(skyPanel,'sky');
bindCard(noteCard,'whiteboard');
bindCard(livingCard,'living');
bindCard(tasksCard,'tasks');

document.addEventListener('keydown',e=>{
  if(desktopWb&&e.key==='Escape'){e.preventDefault();desktopWb.close();return;}
  if(desktopWeather&&e.key==='Escape'){e.preventDefault();desktopWeather.close();return;}
  if(!active)return;
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();collapse();return;}
  if(e.key==='Tab'){
    const f=[...active.shell.querySelectorAll('button:not([disabled]),[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x=>x.getClientRects().length);
    if(!f.length){e.preventDefault();return;}
    if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus();}
    else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus();}
  }
});

function sync(){
  if(!mq.matches){
    stopNotesAutoScroll();finish();
    for(const el of [skyPanel,noteCard,tasksCard,weather])if(el){el.removeAttribute('tabindex');el.removeAttribute('aria-haspopup');el.removeAttribute('aria-expanded');}
    weather.removeAttribute('role');
    for(const el of [noteCard,tasksCard])restore(el);
    dateCard.remove();livingCard.remove();row.remove();taskrow.remove();
    return;
  }
  /* Compact B balanced mobile grid:
   * Row 1: Full-width Slim Cinema Strip (.family-intro)
   * Row 2: Calendar (.jn-float-date) + Clock (.celestial-panel) side-by-side
   * Row 3: Weather (.jn-ui001-weather) compact full-width horizontal strip */
  intro.after(dateCard);
  if(skyPanel)dateCard.after(skyPanel);
  if(weather&&skyPanel)skyPanel.after(weather);
  for(const el of [skyPanel,noteCard,tasksCard,weather])if(el){el.tabIndex=0;el.setAttribute('aria-haspopup','dialog');if(active?.origin!==el)el.setAttribute('aria-expanded','false');}
  weather.setAttribute('role','button');
  const q=$('.jn-lh-quick');
  if(q){q.after(row,taskrow);row.append(livingCard);move(noteCard,row);move(tasksCard,taskrow);}
  refreshDateCard();startNotesAutoScroll();
}

window.JNFloatingCard={
  open:(el,kind)=>open(el,kind),
  openWhiteboard:(compose=false)=>open(noteCard,'whiteboard',(d,cb)=>buildWhiteboard(d,cb,compose)),
  openWhiteboardModal,
  openWeatherModal,
  openMember,openNotice,collapse,
  isOpen:()=>!!active||!!desktopWb||!!desktopWeather,
  kind:()=>active?.kind||null,
  refresh:refreshDateCard,
  updateSnapshot(s){
    latestSnapshot=s;
    refreshLivingRoomCard();
    activeWbPainter?.();
    activeWeatherPainter?.();
    startNotesAutoScroll();
  }
};

mq.addEventListener('change',sync);
reduced.addEventListener('change',startNotesAutoScroll);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopNotesAutoScroll();else startNotesAutoScroll();});
new MutationObserver(refreshDateCard).observe(root,{attributes:true,attributeFilter:['lang']});
sync();
timer=setInterval(()=>{if(mq.matches&&!document.hidden&&!active)refreshDateCard();},60000);
window.visualViewport?.addEventListener('resize',()=>{if(active&&!closing)resizeActiveShell();});
window.addEventListener('pagehide',()=>{clearInterval(timer);stopNotesAutoScroll();finish();desktopWb?.close();desktopWeather?.close();});

/* ---------- Featured Memory: smooth tactile lift & crossfade into corresponding Album ---------- */
const memoryFrame=$('#memory');
const album=$('.memory-topline button');
let navigating=false,memoryVeil=null,memoryNavTimer=null;
function cleanupMemoryTransition(){
  clearTimeout(memoryNavTimer);memoryNavTimer=null;
  memoryFrame?.style.removeProperty('transform');
  memoryFrame?.style.removeProperty('transition');
  memoryFrame?.style.removeProperty('opacity');
  memoryVeil?.remove();memoryVeil=null;
  navigating=false;
}
window.addEventListener('pagehide',cleanupMemoryTransition);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanupMemoryTransition();});
function triggerMemoryOpen(e){
  if(!album||navigating)return;
  if(!mq.matches||reduced.matches)return;
  e.stopImmediatePropagation();e.preventDefault();
  navigating=true;
  const r=memoryFrame.getBoundingClientRect();
  const isNight=root.dataset.theme==='night'||root.dataset.theme==='dark';
  const veilBg=isNight?'rgba(23,28,36,.88)':'rgba(238,233,223,.88)';
  const layer=[...memoryFrame.querySelectorAll('.jn-memory-layer')].find(l=>parseFloat(getComputedStyle(l).opacity)>.5&&l.style.backgroundImage&&l.style.backgroundImage!=='none');
  const rawBg=layer?.style.backgroundImage||getComputedStyle($('#memory-image')).backgroundImage;
  const hasImg=rawBg&&rawBg!=='none'&&rawBg.includes('url(');
  const veil=mk('div','jn-memory-expand-veil');memoryVeil=veil;
  veil.style.cssText=`position:fixed;inset:0;z-index:${Z+4};pointer-events:none;background:${veilBg};backdrop-filter:blur(12px) saturate(125%);-webkit-backdrop-filter:blur(12px) saturate(125%);opacity:0;will-change:opacity;`;
  let photoAnim=null;
  if(hasImg){
    const radius=getComputedStyle(memoryFrame).borderTopLeftRadius||'20px';
    const cardLift=mk('div','jn-memory-expand-photo');
    cardLift.style.cssText=`position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${radius};overflow:hidden;background:${isNight?'#171C24':'#eee9df'};box-shadow:0 18px 46px rgba(0,0,0,${isNight?'.36':'.18'});pointer-events:none;transform-origin:50% 45%;will-change:transform,opacity;`;
    const imgLayer=mk('div');
    imgLayer.style.cssText=`position:absolute;inset:0;background-image:${rawBg};background-position:${layer?.style.backgroundPosition||'center'};background-size:${layer?.style.backgroundSize||'cover'};background-repeat:no-repeat;`;
    cardLift.append(imgLayer);
    veil.append(cardLift);
    photoAnim=cardLift.animate([
      {transform:'translate3d(0,0,0) scale(1)',opacity:0.92},
      {transform:'translate3d(0,-14px,0) scale(1.03)',opacity:1,offset:0.55},
      {transform:'translate3d(0,-22px,0) scale(1.045)',opacity:0}
    ],{duration:310,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
  }
  document.body.append(veil);
  // Subtle tactile response on the actual card before smooth veil crossfade
  memoryFrame.style.transition='transform 160ms cubic-bezier(.22,1,.36,1), opacity 220ms ease';
  memoryFrame.style.transform='scale(0.985)';
  requestAnimationFrame(()=>{if(memoryFrame)memoryFrame.style.opacity='0.82';});
  const veilAnim=veil.animate([
    {opacity:0},
    {opacity:1,offset:0.65},
    {opacity:1}
  ],{duration:260,easing:'cubic-bezier(.22,1,.36,1)',fill:'forwards'});
  // Trigger actual album navigation mid-crossfade so handoff feels seamless (no 660ms stall)
  memoryNavTimer=setTimeout(()=>{
    try{album.click();}finally{
      setTimeout(()=>{
        try{veilAnim.cancel();photoAnim?.cancel();}catch{}
        cleanupMemoryTransition();
      },160);
    }
  },185);
}
album?.addEventListener('click',triggerMemoryOpen,true);
memoryFrame?.addEventListener('click',e=>{
  if(e.target.closest('[data-action="memory-prev"],[data-action="memory-next"],[data-memory-index],.memory-topline button'))return;
  if(!mq.matches){album?.click();return;}
  if(reduced.matches){album?.click();return;}
  triggerMemoryOpen(e);
});
})();
