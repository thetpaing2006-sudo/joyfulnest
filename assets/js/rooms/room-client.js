(function(){
"use strict";
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const T=(en,my)=>document.documentElement.lang==="my"?my:en;
const user=()=>window.currentJoyfulnestUser;
const request=(room,tail="",options)=>window.JoyfulnestAPI.request("/family/rooms/"+room+tail,options);
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const dateAt=key=>new Date(key+"T12:00:00");
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const niceDate=d=>new Intl.DateTimeFormat(document.documentElement.lang==="my"?"my-MM":"en-GB",{weekday:"short",day:"numeric",month:"short"}).format(d);
const button=(label,fn,cls="room-quiet")=>{const b=el("button",cls,label);b.type="button";b.addEventListener("click",fn);return b};
const heading=(k,title)=>{const x=el("div");x.append(el("p","card-kicker",k),el("h2","",title));return x};
const panel=(k,title)=>{const p=el("section","room-panel");p.append(heading(k,title));return p};
const status=(message)=>el("p","room-muted",message);
const routeLabels={calendar:["Family Calendar","မိသားစုပြက္ခဒိန်"],kitchen:["Dining & Kitchen","စားသောက်ရေး"],personal:["Personal Spaces","ကိုယ်ပိုင်အခန်း"]};
const typePairs={family:["Family event","မိသားစုပွဲ"],birthday:["Birthday","မွေးနေ့"],appointment:["Appointment","ချိန်းဆိုမှု"],school:["School","ကျောင်း"],work:["Work","အလုပ်"],travel:["Travel","ခရီး"],meal:["Meal","အစားအစာ"],bill:["Bill","ဘေလ်"],task:["Task","လုပ်စရာ"],milestone:["Milestone","မှတ်တိုင်"],anniversary:["Anniversary","နှစ်ပတ်လည်"]};
const typeLabel=k=>typePairs[k]?T(...typePairs[k]):k;
const itemPairs={meal:["Meal plan","အစားအစာအစီအစဉ်"],recipe:["Recipe","ဟင်းချက်နည်း"],grocery:["Grocery item","ဈေးဝယ်စာရင်း"],task:["Private task","ကိုယ်ပိုင်လုပ်စရာ"],note:["Private note","ကိုယ်ပိုင်မှတ်စု"],goal:["Personal goal","ကိုယ်ပိုင်ရည်မှန်းချက်"],reminder:["Private reminder","သတိပေးချက်"]};
const itemLabel=k=>itemPairs[k]?T(...itemPairs[k]):k;
const weekdays=()=>document.documentElement.lang==="my"?["တနင်္ဂ","တနင်္လာ","အင်္ဂါ","ဗုဒ္ဓ","ကြာသ","သောကြာ","စနေ"]:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
let active=null, token=0, calendarView="agenda",calendarDate=new Date(),selectedDay=dateKey(new Date()),filter="all",roomData=null;
const host=()=>document.getElementById("familyRoomBody");
const page=()=>document.getElementById("familyRoomPage");
function hide(){token++;active=null;roomData=null;page().hidden=true;const d=document.getElementById("roomDialog");if(d?.open)d.close();host().replaceChildren()}
function setURL(room){if(location.hash!=="#family/"+room)history.pushState(null,"","#family/"+room)}
function eventRange(){const today=new Date();if(calendarView==="month"){const first=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1);return [dateKey(new Date(first.getFullYear(),first.getMonth(),1-first.getDay())),dateKey(new Date(first.getFullYear(),first.getMonth()+1,6))]}return [dateKey(today),dateKey(addDays(today,59))]}
function noStorage(err){return err?.payload?.code==="ROOM_MIGRATION_REQUIRED"}
function unavailable(err){const p=panel(T("ROOM STATUS","အခန်းအခြေအနေ"),noStorage(err)?T("Ready for connection","ချိတ်ဆက်ရန် အသင့်"):T("Could not load room","အချက်အလက်ဖတ်၍မရပါ"));p.append(status(noStorage(err)?T("The room design is ready. Database migration 0012 must be applied before real items can be saved. No sample data is displayed.","Room design အဆင်သင့်ဖြစ်ပါသည်။ အချက်အလက်သိမ်းရန် Database migration 0012 လိုအပ်ပါသည်။ မူကြမ်း data မပြပါ။"):T("Try refreshing. Your saved data has not been changed.","ပြန်လည်ဖတ်ကြည့်ပါ။ သိမ်းထားသည့် data မပြောင်းလဲပါ။")),button(T("Retry","ပြန်စမ်းရန်"),()=>load(active)));return p}
function open(room,opts={}){
 if(!user()||user().role==="guest"||!routeLabels[room])return;
 for(const id of ["publicContent","loginPage","dashboard","familyHubPage","memoriesPage","familyFinancePage"])document.getElementById(id).hidden=true;
 active=room;page().hidden=false;setURL(room);page().scrollTop=0;window.scrollTo({top:0});
 document.getElementById("familyRoomTitle").textContent=T(...routeLabels[room]);document.getElementById("portalCurrentRoom").textContent=T(...routeLabels[room]);
 document.getElementById("familyRoomIdentity").textContent=user().familyName||"";
 if(room==="calendar"){calendarView=opts.expand?"month":matchMedia("(max-width:650px)").matches?"agenda":"month";calendarDate=typeof opts.date==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(opts.date)&&dateKey(dateAt(opts.date))===opts.date?dateAt(opts.date):new Date();selectedDay=dateKey(calendarDate);filter=Object.hasOwn(typePairs,opts.filter)?opts.filter:"all";}
 load(room,opts)
}
async function load(room,opts={}){
 const seq=++token;if(!opts.silent){roomData=null;host().replaceChildren(status(T("Loading your room…","ဖတ်နေပါသည်…")));}
 try{
  const range=room==="calendar"?eventRange():null;
  const data=await request(room,range?"?from="+range[0]+"&to="+range[1]:"");
  if(seq!==token||active!==room||!user())return;roomData=data;
  room==="calendar"?renderCalendar():renderItems(room);
  if(room==="kitchen"&&opts.section==="grocery")host().querySelector('[data-room-section="grocery"]')?.scrollIntoView({block:"start",behavior:"instant"});
  if(opts.create)room==="calendar"?editEvent(opts.kind||"family",selectedDay):editItem(room,opts.kind);
 }catch(err){if(seq!==token||active!==room||opts.silent)return;roomData=null;room==="calendar"?renderCalendar(err):renderItems(room,err)}
}
function calendarEventRow(event){const b=button("",()=>showEvent(event),"room-event");const icon=el("span","room-event-icon",event.type==="meal"?"♧":event.type==="bill"?"◈":"◷");const body=el("span","room-event-copy");body.append(el("strong","",event.title),el("small","",[event.time||T("All day","တစ်နေ့လုံး"),event.location,event.visibility==="private"?T("Private","ကိုယ်ပိုင်"):T("Family","မိသားစု")].filter(Boolean).join(" · ")));b.append(icon,body);return b}
function renderCalendar(err){
 const events=(roomData?.events||[]).filter(e=>filter==="all"||e.type===filter);
 host().replaceChildren();
 const header=el("div","room-toolbar"),view=el("div","room-segments");
 ["agenda","month"].forEach(v=>{const b=button(v==="agenda"?T("Agenda","အစီအစဉ်"):T("Month","လပြက္ခဒိန်"),()=>{calendarView=v;load("calendar")},"room-quiet"+(calendarView===v?" active":""));b.setAttribute("aria-pressed",calendarView===v);view.append(b)});
 header.append(view,button(T("+ Add event","+ အစီအစဉ်ထည့်ရန်"),()=>editEvent("family"),"room-primary"));header.lastChild.disabled=!!err;
 const filters=el("div","room-filters");[["all",T("Everything","အားလုံး")],...Object.keys(typePairs).map(k=>[k,typeLabel(k)])].forEach(([v,label])=>{const b=button(label,()=>{filter=v;renderCalendar(err)},"room-quiet"+(filter===v?" active":""));b.setAttribute("aria-pressed",filter===v);filters.append(b)});host().append(header,filters);
 if(err)host().append(unavailable(err));
 const layout=el("div","room-layout"),main=el("div","room-main"),aside=el("aside","room-side");
 if(calendarView==="agenda"){
  const today=dateKey(new Date()),week=dateKey(addDays(new Date(),6));
  for(const [label,group] of [[T("Today","ယနေ့"),events.filter(e=>e.date===today)],[T("Next seven days","လာမည့် ၇ ရက်"),events.filter(e=>e.date>today&&e.date<=week)],[T("Later","နောက်ပိုင်း"),events.filter(e=>e.date>week)]]){
   const p=panel(T("AGENDA","အစီအစဉ်"),label);p.classList.add("jn-cal-agenda-card");if(group.length){for(const e of group){const row=calendarEventRow(e);row.querySelector("small").prepend(niceDate(dateAt(e.date))+" · ");p.append(row)}}else p.append(status(err?T("No data connected","Data မချိတ်ဆက်ရသေးပါ"):T("A little breathing room. Add a plan when you're ready.","အစီအစဉ်အသစ် ထည့်နိုင်ပါသည်။")));main.append(p);
  }
 }else{
  const p=el("section","room-panel jn-cal-month-card");
  const selectDate=(year,month,day=1)=>{calendarDate=new Date(year,month,Math.min(day,new Date(year,month+1,0).getDate()),12);selectedDay=dateKey(calendarDate);load("calendar")};
  const top=el("div","jn-cal-top");
  const titleWrap=el("div","jn-cal-title-wrap");
  titleWrap.append(el("p","card-kicker",T("FAMILY RHYTHM","မိသားစု စည်းချက်")),el("h2","",new Intl.DateTimeFormat(document.documentElement.lang==="my"?"my-MM":"en-GB",{month:"long",year:"numeric"}).format(calendarDate)));
  const nav=el("div","jn-cal-nav");
  nav.append(button("‹",()=>selectDate(calendarDate.getFullYear(),calendarDate.getMonth()-1),"jn-cal-arrow"),button(T("Today","ယနေ့"),()=>{const d=new Date();selectDate(d.getFullYear(),d.getMonth(),d.getDate())},"jn-cal-today"),button("›",()=>selectDate(calendarDate.getFullYear(),calendarDate.getMonth()+1),"jn-cal-arrow"));
  top.append(titleWrap,nav);
  const jump=el("div","jn-cal-jump");
  const year=el("input");year.type="number";year.min="1900";year.max="2100";year.value=calendarDate.getFullYear();year.setAttribute("aria-label",T("Year","နှစ်"));year.onchange=()=>{const n=Number(year.value);if(Number.isInteger(n)&&n>=1900&&n<=2100)selectDate(n,calendarDate.getMonth());else year.value=calendarDate.getFullYear()};
  const month=el("select");month.setAttribute("aria-label",T("Month","လ"));for(let i=0;i<12;i++){const o=el("option","",new Intl.DateTimeFormat(document.documentElement.lang==="my"?"my-MM":"en-GB",{month:"long"}).format(new Date(2026,i,1)));o.value=i;month.append(o)}month.value=calendarDate.getMonth();month.onchange=()=>selectDate(calendarDate.getFullYear(),Number(month.value));
  const day=el("select");day.setAttribute("aria-label",T("Day","ရက်"));for(let i=1;i<=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,0).getDate();i++){const o=el("option","",String(i));o.value=i;day.append(o)}day.value=Number(selectedDay.slice(-2));day.onchange=()=>{selectedDay=dateKey(new Date(calendarDate.getFullYear(),calendarDate.getMonth(),Number(day.value)));renderCalendar(err)};
  jump.append(year,month,day);
  p.append(top,jump);
  const grid=el("div","room-month");for(const w of weekdays())grid.append(el("span","room-weekday",w));
  const first=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1);const start=addDays(first,-first.getDay());
  for(let i=0;i<42;i++){
   const day=addDays(start,i),key=dateKey(day),group=events.filter(e=>e.date===key);
   const cell=el("div","room-day"+(day.getMonth()===calendarDate.getMonth()?"":" outside")+(group.length?" has-events":"")+(key===selectedDay?" is-selected":""));
   const mark=button(""+day.getDate(),()=>{if(day.getMonth()!==calendarDate.getMonth()){selectDate(day.getFullYear(),day.getMonth(),day.getDate());return}selectedDay=key;renderCalendar(err)},"home-calendar-day"+(key===dateKey(new Date())?" room-today":""));
   mark.setAttribute("aria-pressed",String(key===selectedDay));mark.setAttribute("aria-label",key);cell.append(mark);
   if(group.length){
    const dots=el("span","jn-cal-dots");
    for(const _ of group.slice(0,3))dots.append(el("i","jn-cal-dot"));
    cell.append(dots);
    for(const e of group)cell.append(button(e.title,()=>showEvent(e),"room-month-event"));
   }else{
    const add=button("+",()=>editEvent("family",key),"room-day-add");add.setAttribute("aria-label","Add event on "+key);add.disabled=!!err;cell.append(add);
   }
   grid.append(cell);
  }
  p.append(grid);
  const daily=el("section","home-calendar-selected");
  const dailyHead=el("div","jn-cal-daily-head");
  dailyHead.append(el("h3","",niceDate(dateAt(selectedDay))));
  const addSelected=button(T("+ Add","+ ထည့်ရန်"),()=>editEvent("family",selectedDay),"room-quiet jn-cal-add-day");
  addSelected.disabled=!!err;
  dailyHead.append(addSelected);
  daily.append(dailyHead);
  const chosen=events.filter(e=>e.date===selectedDay);if(chosen.length)chosen.forEach(e=>daily.append(calendarEventRow(e)));else daily.append(status(T("No plans for this day.","ဤရက်တွင် အစီအစဉ်မရှိပါ။")));p.append(daily);main.append(p)
 }
 let p=panel(T("PLAN TOGETHER","အတူစီစဉ်ရန်"),T("Quick add","အမြန်ထည့်ရန်"));p.classList.add("jn-cal-side-card");const quickRow=el("div","jn-cal-quick-row");for(const type of ["family","appointment","meal"]){const b=button("+ "+typeLabel(type),()=>editEvent(type));b.disabled=!!err;quickRow.append(b)}p.append(quickRow);aside.append(p);
 p=panel(T("PRIVACY","ကိုယ်ရေးလုံခြုံမှု"),T("Family or private","မိသားစု သို့ ကိုယ်ပိုင်"));p.classList.add("jn-cal-side-card");p.append(status(T("Private events are only visible to their creator. Shared plans appear on the family Hub.","ကိုယ်ပိုင်အစီအစဉ်ကို ဖန်တီးသူသာ မြင်နိုင်ပါသည်။ မျှဝေထားသည်များ မိသားစု ဧည့်ခန်းတွင် ပေါ်ပါမည်။")));aside.append(p);layout.append(main,aside);host().append(layout)
}
function dialog(title){const d=document.getElementById("roomDialog");if(d.open)d.close();d.replaceChildren();const top=el("div","room-toolbar");top.append(el("h2","",title),button("×",()=>d.close()));d.append(top);return d}
function field(form,label,name,type="text",value="",options){const wrap=el("label","room-field");wrap.append(el("span","",label));let input;
 if(options){input=el("select");for(const [v,l] of options){const o=el("option","",l);o.value=v;input.append(o)}}else if(type==="textarea"){input=el("textarea");input.rows=3}else{input=el("input");input.type=type}
 input.name=name;input.value=value;wrap.append(input);form.append(wrap);return input}
function submitForm(d,form,fn){const msg=status("");msg.setAttribute("role","status");const save=el("button","room-primary",T("Save","သိမ်းမည်"));save.type="submit";form.append(msg,save);d.append(form);form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;try{await fn(new FormData(form));d.close();load(active);loadHub();}catch(err){msg.textContent=err.message||"Unable to save."}finally{save.disabled=false}});d.showModal()}
async function editEvent(type="family",date=dateKey(new Date())){
 if(!roomData)return;const d=dialog(T("Add a family plan","အစီအစဉ်ထည့်ရန်")),f=el("form","room-form");
 field(f,T("Title","ခေါင်းစဉ်"),"title").required=true;field(f,T("Type","အမျိုးအစား"),"type","",type,Object.keys(typePairs).map(k=>[k,typeLabel(k)]));field(f,T("Date","ရက်စွဲ"),"date","date",date).required=true;field(f,T("Start time (optional)","စတင်ချိန် (မထည့်လည်းရ)"),"time","time");field(f,T("End time (optional)","ပြီးဆုံးချိန် (မထည့်လည်းရ)"),"endTime","time");field(f,T("Location","နေရာ"),"location");field(f,T("Notes","မှတ်စု"),"notes","textarea");field(f,T("Visibility","မြင်နိုင်သူများ"),"visibility","","family",[["family",T("Shared with family","မိသားစုအားလုံး")],["private",T("Only me","ကျွန်တော်သာ")]]);
 const group=el("fieldset","room-participants");group.append(el("legend","",T("Participating family members","ပါဝင်မည့် မိသားစုဝင်များ")));for(const m of roomData.members||[]){const label=el("label"),input=el("input");input.type="checkbox";input.name="participants";input.value=m.id;label.append(input,document.createTextNode(m.displayName));group.append(label)}f.append(group);
 field(f,T("Connected room","ချိတ်ဆက်မည့်အခန်း"),"linkedRoom","","",[["",T("No link","မချိတ်ပါ")],["Memories",T("Memories","အမှတ်တရများ")],["Dining",T("Dining & Kitchen","စားသောက်ရေး")],...(window.homeCanFinance?.(user())?[["Finance",T("Family Finance","မိသားစုငွေကြေး")]]:[])]);
 const album=field(f,T("Linked album (optional)","ချိတ်မည့် အယ်လ်ဘမ် (မထည့်လည်းရ)"),"linkedAlbumId","","",[["",T("No album","မရွေးပါ")]]);
 window.JoyfulnestAPI.request("/memory-albums").then(r=>{for(const a of r.albums||[]){const o=el("option","",a.name);o.value=a.id;album.append(o)}}).catch(()=>{});
 submitForm(d,f,data=>request("calendar","",{method:"POST",body:{...Object.fromEntries(data),participantIds:data.getAll("participants"),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"}}))
}
function showEvent(event){const d=dialog(event.title);d.append(status([typeLabel(event.type),niceDate(dateAt(event.date)),event.time||T("All day","တစ်နေ့လုံး"),event.endTime||"",event.timezone,event.visibility==="private"?T("Private · Only you","ကိုယ်ပိုင် · သင်သာ"):T("Shared with family","မိသားစုအားလုံး")].filter(Boolean).join(" · ")));if(event.location)d.append(el("p","",event.location));if(event.notes)d.append(el("p","room-detail",event.notes));const names=(roomData?.members||[]).filter(m=>event.participantIds?.includes(m.id)).map(m=>m.displayName);d.append(status(T("Participants: ","ပါဝင်သူများ — ")+(names.join(", ")||T("Not selected","မရွေးထားပါ"))));
 if(event.linkedRoom){const b=button("Open "+event.linkedRoom+"",()=>{d.close();if(event.linkedRoom==="Memories")window.showMemories({albumId:event.linkedAlbumId});else if(event.linkedRoom==="Dining")open("kitchen");else window.showFamilyFinance()});if(event.linkedRoom!=="Finance"||window.homeCanFinance?.(user()))d.append(b)}
 if(event.createdBy===user()?.id)d.append(button(T("Remove event","အစီအစဉ်ဖယ်ရန်"),async()=>{if(!confirm("Remove this event?"))return;try{await request("calendar","/"+encodeURIComponent(event.id),{method:"DELETE"});d.close();load("calendar");loadHub()}catch(err){d.append(status(err.message))}}));d.showModal()
}
function itemRow(room,item,items){const row=el("div","room-item");const text=el("div","room-item-copy");text.append(el("strong",item.completed?"room-completed":"",item.title),status([item.dueDate?niceDate(dateAt(item.dueDate)):"",room==="kitchen"?item.contributorName:"Only you",item.detail].filter(Boolean).join(" · ")));row.append(text);
 if(item.relatedId){const recipe=items.find(x=>x.id===item.relatedId);if(recipe)row.append(button("Recipe",()=>showItem(room,recipe)))}
 row.append(button(T("Details","အသေးစိတ်"),()=>showItem(room,item)));
 if(item.kind==="grocery"||item.kind==="task"||item.kind==="goal"){const c=el("input");c.type="checkbox";c.checked=!!item.completed;c.setAttribute("aria-label","Mark "+item.title+" complete");c.onchange=async()=>{try{await request(room,"/"+encodeURIComponent(item.id),{method:"PATCH",body:{completed:c.checked}});load(room);loadHub()}catch(err){c.checked=!c.checked;row.append(status(err.message))}};row.prepend(c)}return row}
function renderItems(room,err){host().replaceChildren();const personal=room==="personal",items=roomData?.items||[];const header=el("div","room-toolbar");header.append(status(personal?T("Your own room · Only visible to you","သင့်ကိုယ်ပိုင်အခန်း · သင်သာ မြင်နိုင်သည်"):T("Around the family table","မိသားစုစားပွဲဝိုင်း")),button(personal?T("+ Add private item","+ ကိုယ်ပိုင် ထည့်ရန်"):T("+ Add to kitchen","+ မီးဖိုချောင် ထည့်ရန်"),()=>editItem(room),"room-primary"));header.lastChild.disabled=!!err;host().append(header);if(err)host().append(unavailable(err));
 const layout=el("div","room-layout"),main=el("div","room-main"),side=el("aside","room-side");
 if(!personal){const p=panel("TONIGHT'S TABLE",T("Tonight’s meal","ယနေ့ညစာ"));const tonight=items.filter(x=>x.kind==="meal"&&x.dueDate===dateKey(new Date()));tonight.length?tonight.forEach(x=>p.append(itemRow(room,x,items))):p.append(status(err?T("Not connected","မချိတ်ဆက်ရသေးပါ"):T("No dinner planned yet.","ယနေ့ညစာ မစီစဉ်ရသေးပါ။")));main.append(p)}
 const sections=personal?[["task",T("Private tasks","ကိုယ်ပိုင်လုပ်စရာများ")],["note",T("Private notes","ကိုယ်ပိုင်မှတ်စုများ")],["goal",T("Personal goals","ကိုယ်ပိုင်ရည်မှန်းချက်များ")],["reminder",T("Private reminders","သတိပေးချက်များ")]]:[["meal",T("Weekly meal plan","အပတ်စဉ် အစားအစာ")],["recipe",T("Recipe collection","ဟင်းချက်နည်းများ")],["grocery",T("Grocery checklist","ဈေးဝယ်စာရင်း")]];
 for(const [kind,label] of sections){const p=panel(personal?"PRIVATE":"FAMILY TABLE",label);p.dataset.roomSection=kind;let group=items.filter(x=>x.kind===kind);if(kind==="meal")group=group.filter(x=>x.dueDate>=dateKey(new Date())&&x.dueDate<=dateKey(addDays(new Date(),6))).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));if(group.length)group.forEach(x=>p.append(itemRow(room,x,items)));else p.append(status(err?T("Not connected","မချိတ်ဆက်ရသေးပါ"):T("Nothing here yet. Add your first item.","မရှိသေးပါ။ အသစ်ထည့်နိုင်ပါသည်။")));const b=button("+ "+itemLabel(kind),()=>editItem(room,kind));b.disabled=!!err;p.append(b);main.append(p)}
 const p=panel(personal?"JUST FOR YOU":"TOGETHER",personal?user()?.displayName||"Your profile":T("From recipe to table","ချက်ပြုတ်ခြင်းမှ စားပွဲသို့"));p.append(status(personal?"Your tasks and notes never appear in family activity. Share a note only when you choose.":"Link a meal plan or grocery item to a recipe. Each shared item shows who added it."));side.append(p);layout.append(main,side);host().append(layout)
}
function editItem(room,kind){if(!roomData)return;const personal=room==="personal",options=personal?["task","note","goal","reminder"]:["meal","recipe","grocery"];const d=dialog(personal?T("Add private item","ကိုယ်ပိုင် ထည့်ရန်"):T("Add to kitchen","မီးဖိုချောင် ထည့်ရန်")),f=el("form","room-form");field(f,T("Type","အမျိုးအစား"),"kind","",kind||options[0],options.map(k=>[k,itemLabel(k)]));field(f,T("Title","ခေါင်းစဉ်"),"title").required=true;field(f,T("Notes / ingredients / steps / quantity","မှတ်စု / ပါဝင်ပစ္စည်း / ပမာဏ"),"detail","textarea");field(f,T("Date (for plans, tasks, reminders)","ရက်စွဲ"),"dueDate","date",(kind||options[0])==="meal"?dateKey(new Date()):"");if(!personal)field(f,T("Related recipe","ဆက်စပ်ဟင်းချက်နည်း"),"relatedId","","",[["",T("No recipe","မရွေးပါ")],...(roomData.items||[]).filter(i=>i.kind==="recipe").map(i=>[i.id,i.title])]);submitForm(d,f,data=>request(room,"",{method:"POST",body:Object.fromEntries(data)}))}
function showItem(room,item){const d=dialog(item.title);d.append(status([itemLabel(item.kind),room==="personal"?T("Private · Only you","ကိုယ်ပိုင် · သင်သာ"):item.contributorName,item.dueDate].filter(Boolean).join(" · ")),el("p","room-detail",item.detail||T("No notes.","မှတ်စုမရှိပါ။")));
 if(room==="personal"&&item.kind==="note"&&item.createdBy===user()?.id)d.append(button("Share as family note",async()=>{if(!confirm("Publish a copy of this private note to all active family members? Your original stays private."))return;try{await window.JoyfulnestAPI.createFamilyHubPost(item.title+(item.detail?"\n"+item.detail:""));d.close();window.showFamilyHub()}catch(err){d.append(status(err.message))}}));
 if(item.createdBy===user()?.id)d.append(button("Remove item",async()=>{if(!confirm("Remove this item?"))return;try{await request(room,"/"+encodeURIComponent(item.id),{method:"DELETE"});d.close();load(room);loadHub()}catch(err){d.append(status(err.message))}}));d.showModal()
}
let hubToken=0;
// Desktop columns flow independently; restore original markup on mobile or guest visits.
const homeDesktop=matchMedia("(min-width:1024px)");
function layoutHomeColumns(){
 const root=document.getElementById("familyHomeContent"),privateArea=document.getElementById("familyHomePrivate");if(!root||!privateArea)return;
 const existing=root.querySelector(".home-independent-columns");
 if(!homeDesktop.matches||privateArea.hidden||user()?.role==="guest"){if(existing){for(const marker of root.querySelectorAll("[data-home-column-slot]")){const item=document.getElementById(marker.dataset.homeColumnSlot);if(item)marker.replaceWith(item)}existing.remove()}return}
 if(existing)return;
 const feature=root.querySelector(".family-home-feature"),rooms=document.getElementById("familyHomeRooms"),feed=document.getElementById("familyHomeFeed")?.parentElement,today=document.getElementById("homeTodayCard"),side=root.querySelector(".family-home-side");
 if(![feature,rooms,feed,today,side].every(Boolean))return;
 const layout=el("div","home-independent-columns"),left=el("div","home-independent-column"),right=el("div","home-independent-column");layout.append(left,right);
 for(const [item,column,id] of [[feature,left,"homeDesktopFeature"],[rooms,left,"familyHomeRooms"],[feed,left,"homeDesktopFeed"],[today,right,"homeTodayCard"],[side,right,"homeDesktopSidebar"]]){item.id=id;const marker=el("span");marker.hidden=true;marker.dataset.homeColumnSlot=id;item.before(marker);column.append(item)}
 root.append(layout);
}
homeDesktop.addEventListener("change",layoutHomeColumns);
const homePrivate=document.getElementById("familyHomePrivate");if(homePrivate)new MutationObserver(layoutHomeColumns).observe(homePrivate,{attributes:true,attributeFilter:["hidden"]});
function updateAgendaFade(host){const overflow=host.scrollHeight>host.clientHeight+2;host.classList.toggle("home-agenda-fade-top",overflow&&host.scrollTop>2);host.classList.toggle("home-agenda-fade-bottom",overflow&&host.scrollTop+host.clientHeight<host.scrollHeight-2)}
const agendaHost=document.getElementById("homeTodayEvents");if(agendaHost){agendaHost.addEventListener("scroll",()=>updateAgendaFade(agendaHost),{passive:true});new ResizeObserver(()=>updateAgendaFade(agendaHost)).observe(agendaHost)}
async function loadHub(){const u=user(),seq=++hubToken;if(!u||u.role==="guest")return;layoutHomeColumns();const now=new Date(),today=dateKey(now),end=dateKey(addDays(now,6)),from=window.JoyfulnestApprovedHome&&matchMedia("(min-width:1200px)").matches?dateKey(addDays(now,-(now.getDay()+6)%7)):today;const todayHost=document.getElementById("homeTodayEvents"),upcoming=document.getElementById("homeUpcomingEvents"),meal=document.getElementById("homeTonightMeal");
 for(const h of [todayHost,upcoming,meal])h.replaceChildren(status(T("Loading…","ဖတ်နေသည်…")));
 const [cal,kitchen,personal]=await Promise.allSettled([request("calendar","?from="+from+"&to="+end),request("kitchen"),request("personal")]);if(seq!==hubToken||user()?.id!==u.id||user()?.familyId!==u.familyId)return;
 window.JoyfulnestApprovedHome?.receiveRooms(u,cal.status==="fulfilled"?cal.value.events:null,kitchen.status==="fulfilled"?kitchen.value.items:null,personal.status==="fulfilled"?personal.value.items:null,[from,end],cal.status==="fulfilled"?cal.value.members:null);
 if(cal.status==="fulfilled"){
  const visible=cal.value.events||[],shared=visible.filter(e=>e.visibility==="family"),members=new Map((cal.value.members||[]).map(m=>[m.id,m.displayName]));
  window.JoyfulnestEditorial?.agenda(shared);
  const own=visible.filter(e=>e.date===today&&(e.visibility==="private"&&e.createdBy===u.id||e.visibility==="family"&&e.participantIds?.includes(u.id)));
  const family=shared.filter(e=>e.date===today&&!e.participantIds?.length);
  const others=shared.filter(e=>e.date===today&&e.participantIds?.length&&!e.participantIds.includes(u.id));
  const tasks=personal.status==="fulfilled"?(personal.value.items||[]).filter(e=>e.kind==="task"&&!e.completed&&e.dueDate===today):[];
  const eventRow=e=>{const b=button("",()=>open("calendar",{expand:true}),"room-hub-row home-assigned-row");b.append(el("span","",niceDate(dateAt(e.date))+" · "+(e.time||T("All day","တစ်နေ့လုံး"))+" · "+e.title));if(e.visibility==="family"&&e.participantIds?.length){const names=e.participantIds.map(id=>id===u.id?T("Me","မိမိ"):members.get(id)||T("Family member","မိသားစုဝင်"));b.append(el("small","home-assignee-badge",names.join(", ")))}return b};
  todayHost.replaceChildren();
  for(const [label,items,privateTasks] of [[T("For me","မိမိအတွက်"),own,tasks],[T("Family shared","မိသားစုအတွက်"),family,[]],[T("Other family members","အခြားမိသားစုဝင်များ"),others,[]]]){
   if(!items.length&&!privateTasks.length)continue;
   const group=el("div","home-agenda-group");group.append(el("h4","",label));items.forEach(e=>group.append(eventRow(e)));privateTasks.forEach(e=>group.append(button(e.title,()=>open("personal"),"room-hub-row")));if(!items.length&&!privateTasks.length){group.classList.add("home-agenda-empty");group.append(status(T("No plans","အစီအစဉ်မရှိပါ။")))}todayHost.append(group);
  }
  if(!todayHost.children.length)todayHost.append(el("p","home-agenda-summary",T("No plans today.","ယနေ့အတွက် အစီအစဉ်မရှိပါ။")));
  if(personal.status==="rejected")todayHost.append(status(T("Personal tasks unavailable.","ကိုယ်ပိုင်လုပ်စရာများ ဖတ်၍မရပါ။")));requestAnimationFrame(()=>updateAgendaFade(todayHost));
  upcoming.replaceChildren();shared.filter(e=>e.date>today).forEach(e=>upcoming.append(eventRow(e)));if(!upcoming.children.length)upcoming.append(status(T("No shared plans yet.","မျှဝေထားသည့်အစီအစဉ်မရှိသေးပါ။")));
 }else for(const h of [todayHost,upcoming])h.replaceChildren(status(noStorage(cal.reason)?T("Calendar connection pending.","Calendar ချိတ်ဆက်ရန် လိုအပ်ပါသည်။"):T("Calendar unavailable.","Calendar ဖတ်၍မရပါ။")));
 if(kitchen.status==="fulfilled"){const plans=kitchen.value.items.filter(i=>i.kind==="meal"&&i.dueDate===today);meal.replaceChildren(...(plans.length?plans.map(i=>button(i.title,()=>open("kitchen"),"room-hub-row")):[status(T("No meal plan for tonight.","ညစာအစီအစဉ် မရှိသေးပါ။"))]))}else meal.replaceChildren(status(T("Kitchen data not connected.","စားသောက်ရေး data မချိတ်ဆက်ရသေးပါ။")))
}
// Only refresh visible content, coalesce bursts, and never replace an open editor.
let liveTimer, pending=new Set(), lastHubAllAt=0;
function flushLive(){
 clearTimeout(liveTimer);
 if(document.hidden||!user()||user().role==="guest"){pending.clear();return}
 const scopes=new Set(pending);pending.clear();
 const roomVisible=active&&!page().hidden;
 const explicitHub=scopes.has("calendar")||scopes.has("calendar-private")||scopes.has("personal")||scopes.has("kitchen");
 const relevant=roomVisible&&(scopes.has("all")||scopes.has(active)||active==="calendar"&&scopes.has("calendar-private"));
 if(relevant){
  if(document.getElementById("roomDialog")?.open){for(const scope of scopes)pending.add(scope);return}
  load(active,{silent:true});
 }
 if(!document.getElementById("dashboard").hidden){
  if(explicitHub){loadHub();}
  else if(scopes.has("all")&&Date.now()-lastHubAllAt>=30000){lastHubAllAt=Date.now();loadHub();}
 }
}
window.addEventListener("jn-live-room",e=>{pending.add(e.detail);clearTimeout(liveTimer);liveTimer=setTimeout(flushLive,350)});
document.getElementById("roomDialog")?.addEventListener("close",()=>{if(pending.size){clearTimeout(liveTimer);liveTimer=setTimeout(flushLive,350)}});
function restore(){const memory=location.hash.match(/^#family\/memories(?:\/(all|videos|library|albums|timeline)|\/album\/([^/]+))?$/);if(memory&&user()&&user().role!=="guest"){let albumId;try{albumId=memory[2]?decodeURIComponent(memory[2]):undefined}catch{}window.showMemories({restore:true,tab:memory[1]||"library",albumId});return true}const settings=location.hash.match(/^#family\/settings(?:\/(general|members|invitations|permissions|appearance))?$/);if(settings)return !!window.openFamilySettings?.(settings[1]||"general",true);const route=location.hash.match(/^#family\/(calendar|kitchen|personal|memories|finance|notes)$/)?.[1];if(!user()||user().role==="guest")return false;if(routeLabels[route])open(route);else if(route==="memories")window.showMemories();else if(route==="finance"){if(!window.homeCanFinance(user()))return false;window.showFamilyFinance();}else if(route==="notes")window.showFamilyHub();else return false;return true}
window.JoyfulnestRooms={open,hide,loadHub,restore,refresh:()=>{if(active){document.getElementById("familyRoomTitle").textContent=T(...routeLabels[active]);document.getElementById("portalCurrentRoom").textContent=T(...routeLabels[active]);load(active)}},setURL};
document.addEventListener("click",e=>{const b=e.target.closest("[data-room-open]");if(!b)return;const card=b.closest("#homeTodayCard"),opts={create:b.dataset.roomCreate==="true",kind:b.dataset.roomKind,expand:!!card&&!b.dataset.roomCreate};if(!user()||user().role==="guest"||!opts.expand||matchMedia("(prefers-reduced-motion: reduce)").matches){open(b.dataset.roomOpen,opts);return}const from=card.getBoundingClientRect();open(b.dataset.roomOpen,opts);const target=page();const to=target.getBoundingClientRect();if(to.width&&to.height&&typeof target.animate==="function"){target.animate([{transformOrigin:"top left",transform:"translate("+(from.left-to.left)+"px,"+(from.top-to.top)+"px) scale("+from.width/to.width+","+Math.min(1,from.height/to.height)+")",opacity:.75},{transformOrigin:"top left",transform:"none",opacity:1}],{duration:360,easing:"cubic-bezier(.2,.8,.2,1)"})}});
window.addEventListener("popstate",()=>{if(!user())return;const page=document.getElementById("familySettingsPage");if(!page.hidden&&!location.hash.startsWith("#family/settings")){if(!window.JoyfulnestSettingsLeaving&&!window.JoyfulnestSettingsCanLeave?.()){history.pushState({jnSettings:true},"","#family/settings/"+(page.dataset.settingsTab||"general"));return}window.JoyfulnestSettingsLeaving=false;window.JoyfulnestSpace?.discardChanges?.();for(const id of ["spacePhotoDialog","profilePhotoViewer"])if(document.getElementById(id)?.open)document.getElementById(id).close();page.hidden=true;}if(!restore())window.showDashboard(user(),true)});
})();
