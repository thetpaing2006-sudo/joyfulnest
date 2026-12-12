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
const typeLabels={family:"Family event",birthday:"Birthday",appointment:"Appointment",school:"School",work:"Work",travel:"Travel",meal:"Meal",bill:"Bill",task:"Task",milestone:"Milestone",anniversary:"Anniversary"};
const itemLabels={meal:"Meal plan",recipe:"Recipe",grocery:"Grocery item",task:"Private task",note:"Private note",goal:"Personal goal",reminder:"Private reminder"};
let active=null, token=0, calendarView="agenda",calendarDate=new Date(),filter="all",roomData=null;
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
 if(room==="calendar"){calendarView=matchMedia("(max-width:650px)").matches?"agenda":"month";calendarDate=new Date();filter="all";}
 load(room,opts)
}
async function load(room,opts={}){
 const seq=++token;if(!opts.silent){roomData=null;host().replaceChildren(status(T("Loading your room…","ဖတ်နေပါသည်…")));}
 try{
  const range=room==="calendar"?eventRange():null;
  const data=await request(room,range?"?from="+range[0]+"&to="+range[1]:"");
  if(seq!==token||active!==room||!user())return;roomData=data;
  room==="calendar"?renderCalendar():renderItems(room);
  if(opts.create)room==="calendar"?editEvent(opts.kind||"family"):editItem(room,opts.kind);
 }catch(err){if(seq!==token||active!==room||opts.silent)return;roomData=null;room==="calendar"?renderCalendar(err):renderItems(room,err)}
}
function calendarEventRow(event){const b=button("",()=>showEvent(event),"room-event");const icon=el("span","room-event-icon",event.type==="meal"?"♧":event.type==="bill"?"◈":"◷");const body=el("span","room-event-copy");body.append(el("strong","",event.title),el("small","",[event.time||T("All day","တစ်နေ့လုံး"),event.location,event.visibility==="private"?T("Private","ကိုယ်ပိုင်"):T("Family","မိသားစု")].filter(Boolean).join(" · ")));b.append(icon,body,el("span","","↗"));return b}
function renderCalendar(err){
 const events=(roomData?.events||[]).filter(e=>filter==="all"||e.type===filter);
 host().replaceChildren();
 const header=el("div","room-toolbar"),view=el("div","room-segments");
 ["agenda","month"].forEach(v=>{const b=button(v==="agenda"?"Agenda":"Month",()=>{calendarView=v;load("calendar")},"room-quiet"+(calendarView===v?" active":""));b.setAttribute("aria-pressed",calendarView===v);view.append(b)});
 header.append(view,button(T("+ Add event","+ အစီအစဉ်ထည့်ရန်"),()=>editEvent("family"),"room-primary"));header.lastChild.disabled=!!err;
 const filters=el("div","room-filters");[["all","Everything"],...Object.entries(typeLabels)].forEach(([v,label])=>{const b=button(label,()=>{filter=v;renderCalendar(err)},"room-quiet"+(filter===v?" active":""));b.setAttribute("aria-pressed",filter===v);filters.append(b)});host().append(header,filters);
 if(err)host().append(unavailable(err));
 const layout=el("div","room-layout"),main=el("div","room-main"),aside=el("aside","room-side");
 if(calendarView==="agenda"){
  const today=dateKey(new Date()),week=dateKey(addDays(new Date(),6));
  for(const [label,group] of [[T("Today","ယနေ့"),events.filter(e=>e.date===today)],[T("Next seven days","လာမည့် ၇ ရက်"),events.filter(e=>e.date>today&&e.date<=week)],[T("Later","နောက်ပိုင်း"),events.filter(e=>e.date>week)]]){
   const p=panel("AGENDA",label);if(group.length){for(const e of group){const row=calendarEventRow(e);row.querySelector("small").prepend(niceDate(dateAt(e.date))+" · ");p.append(row)}}else p.append(status(err?T("No data connected","Data မချိတ်ဆက်ရသေးပါ"):T("A little breathing room. Add a plan when you're ready.","အစီအစဉ်အသစ် ထည့်နိုင်ပါသည်။")));main.append(p);
  }
 }else{
  const p=panel("FAMILY RHYTHM",new Intl.DateTimeFormat(document.documentElement.lang==="my"?"my-MM":"en-GB",{month:"long",year:"numeric"}).format(calendarDate));
  const bar=el("div","room-toolbar");bar.append(button("‹",()=>{calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()-1,1);load("calendar")}),button(T("Today","ယနေ့"),()=>{calendarDate=new Date();load("calendar")}),button("›",()=>{calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,1);load("calendar")}));p.append(bar);
  const grid=el("div","room-month");for(const w of ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"])grid.append(el("span","room-weekday",w));
  const first=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1);const start=addDays(first,-first.getDay());
  for(let i=0;i<42;i++){const day=addDays(start,i),key=dateKey(day),cell=el("div","room-day"+(day.getMonth()===calendarDate.getMonth()?"":" outside"));const mark=el("span",key===dateKey(new Date())?"room-today":"",""+day.getDate());cell.append(mark);const group=events.filter(e=>e.date===key);for(const e of group)cell.append(button(e.title,()=>showEvent(e),"room-month-event"));if(!group.length){const add=button("+",()=>editEvent("family",key),"room-day-add");add.setAttribute("aria-label","Add event on "+key);add.disabled=!!err;cell.append(add)}grid.append(cell)}p.append(grid);main.append(p)
 }
 let p=panel("PLAN TOGETHER",T("Quick add","အမြန်ထည့်ရန်"));for(const type of ["family","appointment","meal"]){const b=button("+ "+typeLabels[type],()=>editEvent(type));b.disabled=!!err;p.append(b)}aside.append(p);
 p=panel("PRIVACY",T("Family or private","မိသားစု သို့ ကိုယ်ပိုင်"));p.append(status(T("Private events are only visible to their creator. Shared plans appear on the family Hub.","ကိုယ်ပိုင်အစီအစဉ်ကို ဖန်တီးသူသာ မြင်နိုင်ပါသည်။ မျှဝေထားသည်များ Family Hub တွင် ပေါ်ပါမည်။")));aside.append(p);layout.append(main,aside);host().append(layout)
}
function dialog(title){const d=document.getElementById("roomDialog");if(d.open)d.close();d.replaceChildren();const top=el("div","room-toolbar");top.append(el("h2","",title),button("×",()=>d.close()));d.append(top);return d}
function field(form,label,name,type="text",value="",options){const wrap=el("label","room-field");wrap.append(el("span","",label));let input;
 if(options){input=el("select");for(const [v,l] of options){const o=el("option","",l);o.value=v;input.append(o)}}else if(type==="textarea"){input=el("textarea");input.rows=3}else{input=el("input");input.type=type}
 input.name=name;input.value=value;wrap.append(input);form.append(wrap);return input}
function submitForm(d,form,fn){const msg=status("");msg.setAttribute("role","status");const save=el("button","room-primary",T("Save","သိမ်းမည်"));save.type="submit";form.append(msg,save);d.append(form);form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;try{await fn(new FormData(form));d.close();load(active);loadHub();}catch(err){msg.textContent=err.message||"Unable to save."}finally{save.disabled=false}});d.showModal()}
async function editEvent(type="family",date=dateKey(new Date())){
 if(!roomData)return;const d=dialog(T("Add a family plan","အစီအစဉ်ထည့်ရန်")),f=el("form","room-form");
 field(f,"Title","title").required=true;field(f,"Type","type","",type,Object.entries(typeLabels));field(f,"Date","date","date",date).required=true;field(f,"Start time (optional)","time","time");field(f,"End time (optional)","endTime","time");field(f,"Location","location");field(f,"Notes","notes","textarea");field(f,"Visibility","visibility","","family",[["family","Shared with family"],["private","Only me"]]);
 const group=el("fieldset","room-participants");group.append(el("legend","","Participating family members"));for(const m of roomData.members||[]){const label=el("label"),input=el("input");input.type="checkbox";input.name="participants";input.value=m.id;label.append(input,document.createTextNode(m.displayName));group.append(label)}f.append(group);
 field(f,"Connected room","linkedRoom","","",[["","No link"],["Memories","Memories"],["Dining","Dining & Kitchen"],...(window.homeCanFinance?.(user())?[["Finance","Family Finance"]]:[])]);
 const album=field(f,"Linked album (optional)","linkedAlbumId","","",[["","No album"]]);
 window.JoyfulnestAPI.request("/memory-albums").then(r=>{for(const a of r.albums||[]){const o=el("option","",a.name);o.value=a.id;album.append(o)}}).catch(()=>{});
 submitForm(d,f,data=>request("calendar","",{method:"POST",body:{...Object.fromEntries(data),participantIds:data.getAll("participants"),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"}}))
}
function showEvent(event){const d=dialog(event.title);d.append(status([typeLabels[event.type],niceDate(dateAt(event.date)),event.time||"All day",event.endTime||"",event.timezone,event.visibility==="private"?"Private · Only you":"Shared with family"].filter(Boolean).join(" · ")));if(event.location)d.append(el("p","",event.location));if(event.notes)d.append(el("p","room-detail",event.notes));const names=(roomData?.members||[]).filter(m=>event.participantIds?.includes(m.id)).map(m=>m.displayName);d.append(status("Participants: "+(names.join(", ")||"Not selected")));
 if(event.linkedRoom){const b=button("Open "+event.linkedRoom+" ↗",()=>{d.close();if(event.linkedRoom==="Memories")window.showMemories({albumId:event.linkedAlbumId});else if(event.linkedRoom==="Dining")open("kitchen");else window.showFamilyFinance()});if(event.linkedRoom!=="Finance"||window.homeCanFinance?.(user()))d.append(b)}
 if(event.createdBy===user()?.id)d.append(button(T("Remove event","အစီအစဉ်ဖယ်ရန်"),async()=>{if(!confirm("Remove this event?"))return;try{await request("calendar","/"+encodeURIComponent(event.id),{method:"DELETE"});d.close();load("calendar");loadHub()}catch(err){d.append(status(err.message))}}));d.showModal()
}
function itemRow(room,item,items){const row=el("div","room-item");const text=el("div","room-item-copy");text.append(el("strong",item.completed?"room-completed":"",item.title),status([item.dueDate?niceDate(dateAt(item.dueDate)):"",room==="kitchen"?item.contributorName:"Only you",item.detail].filter(Boolean).join(" · ")));row.append(text);
 if(item.relatedId){const recipe=items.find(x=>x.id===item.relatedId);if(recipe)row.append(button("Recipe ↗",()=>showItem(room,recipe)))}
 row.append(button(T("Details","အသေးစိတ်"),()=>showItem(room,item)));
 if(item.kind==="grocery"||item.kind==="task"||item.kind==="goal"){const c=el("input");c.type="checkbox";c.checked=!!item.completed;c.setAttribute("aria-label","Mark "+item.title+" complete");c.onchange=async()=>{try{await request(room,"/"+encodeURIComponent(item.id),{method:"PATCH",body:{completed:c.checked}});load(room);loadHub()}catch(err){c.checked=!c.checked;row.append(status(err.message))}};row.prepend(c)}return row}
function renderItems(room,err){host().replaceChildren();const personal=room==="personal",items=roomData?.items||[];const header=el("div","room-toolbar");header.append(status(personal?T("Your own room · Only visible to you","သင့်ကိုယ်ပိုင်အခန်း · သင်သာ မြင်နိုင်သည်"):T("Around the family table","မိသားစုစားပွဲဝိုင်း")),button(personal?"+ Add private item":"+ Add to kitchen",()=>editItem(room),"room-primary"));header.lastChild.disabled=!!err;host().append(header);if(err)host().append(unavailable(err));
 const layout=el("div","room-layout"),main=el("div","room-main"),side=el("aside","room-side");
 if(!personal){const p=panel("TONIGHT'S TABLE",T("Tonight’s meal","ယနေ့ညစာ"));const tonight=items.filter(x=>x.kind==="meal"&&x.dueDate===dateKey(new Date()));tonight.length?tonight.forEach(x=>p.append(itemRow(room,x,items))):p.append(status(err?"Not connected":"No dinner planned yet."));main.append(p)}
 const sections=personal?[["task","Private tasks"],["note","Private notes"],["goal","Personal goals"],["reminder","Private reminders"]]:[["meal","Weekly meal plan"],["recipe","Recipe collection"],["grocery","Grocery checklist"]];
 for(const [kind,label] of sections){const p=panel(personal?"PRIVATE":"FAMILY TABLE",label);let group=items.filter(x=>x.kind===kind);if(kind==="meal")group=group.filter(x=>x.dueDate>=dateKey(new Date())&&x.dueDate<=dateKey(addDays(new Date(),6))).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));if(group.length)group.forEach(x=>p.append(itemRow(room,x,items)));else p.append(status(err?"Not connected":"Nothing here yet. Add your first "+itemLabels[kind].toLowerCase()+"."));const b=button("+ "+itemLabels[kind],()=>editItem(room,kind));b.disabled=!!err;p.append(b);main.append(p)}
 const p=panel(personal?"JUST FOR YOU":"TOGETHER",personal?user()?.displayName||"Your profile":T("From recipe to table","ချက်ပြုတ်ခြင်းမှ စားပွဲသို့"));p.append(status(personal?"Your tasks and notes never appear in family activity. Share a note only when you choose.":"Link a meal plan or grocery item to a recipe. Each shared item shows who added it."));side.append(p);layout.append(main,side);host().append(layout)
}
function editItem(room,kind){if(!roomData)return;const personal=room==="personal",options=personal?["task","note","goal","reminder"]:["meal","recipe","grocery"];const d=dialog(personal?"Add private item":"Add to kitchen"),f=el("form","room-form");field(f,"Type","kind","",kind||options[0],options.map(k=>[k,itemLabels[k]]));field(f,"Title","title").required=true;field(f,"Notes / ingredients / steps / quantity","detail","textarea");field(f,"Date (for plans, tasks, reminders)","dueDate","date",(kind||options[0])==="meal"?dateKey(new Date()):"");if(!personal)field(f,"Related recipe","relatedId","","",[["","No recipe"],...(roomData.items||[]).filter(i=>i.kind==="recipe").map(i=>[i.id,i.title])]);submitForm(d,f,data=>request(room,"",{method:"POST",body:Object.fromEntries(data)}))}
function showItem(room,item){const d=dialog(item.title);d.append(status([itemLabels[item.kind],room==="personal"?"Private · Only you":item.contributorName,item.dueDate].filter(Boolean).join(" · ")),el("p","room-detail",item.detail||"No notes."));
 if(room==="personal"&&item.kind==="note"&&item.createdBy===user()?.id)d.append(button("Share as family note ↗",async()=>{if(!confirm("Publish a copy of this private note to all active family members? Your original stays private."))return;try{await window.JoyfulnestAPI.createFamilyHubPost(item.title+(item.detail?"\n"+item.detail:""));d.close();window.showFamilyHub()}catch(err){d.append(status(err.message))}}));
 if(item.createdBy===user()?.id)d.append(button("Remove item",async()=>{if(!confirm("Remove this item?"))return;try{await request(room,"/"+encodeURIComponent(item.id),{method:"DELETE"});d.close();load(room);loadHub()}catch(err){d.append(status(err.message))}}));d.showModal()
}
let hubToken=0;
async function loadHub(){const u=user(),seq=++hubToken;if(!u||u.role==="guest")return;const today=dateKey(new Date()),end=dateKey(addDays(new Date(),6));const todayHost=document.getElementById("homeTodayEvents"),upcoming=document.getElementById("homeUpcomingEvents"),meal=document.getElementById("homeTonightMeal");
 for(const h of [todayHost,upcoming,meal])h.replaceChildren(status(T("Loading…","ဖတ်နေသည်…")));
 const [cal,kitchen]=await Promise.allSettled([request("calendar","?from="+today+"&to="+end),request("kitchen")]);if(seq!==hubToken||user()?.id!==u.id)return;
 if(cal.status==="fulfilled"){const shared=cal.value.events.filter(e=>e.visibility==="family");window.JoyfulnestEditorial?.agenda(shared);for(const [h,items] of [[todayHost,shared.filter(e=>e.date===today)],[upcoming,shared.filter(e=>e.date>today)]]){h.replaceChildren();items.forEach(e=>{const b=button(niceDate(dateAt(e.date))+" · "+(e.time||"All day")+" · "+e.title+" ↗",()=>open("calendar"),"room-hub-row");h.append(b)});if(!items.length)h.append(status(T("No shared plans yet. Make time for a little togetherness.","မျှဝေထားသည့်အစီအစဉ်မရှိသေးပါ။")))}}else for(const h of [todayHost,upcoming])h.replaceChildren(status(noStorage(cal.reason)?T("Calendar connection pending.","Calendar ချိတ်ဆက်ရန် လိုအပ်ပါသည်။"):T("Calendar unavailable.","Calendar ဖတ်၍မရပါ။")));
 if(kitchen.status==="fulfilled"){const plans=kitchen.value.items.filter(i=>i.kind==="meal"&&i.dueDate===today);meal.replaceChildren(...(plans.length?plans.map(i=>button(i.title+" ↗",()=>open("kitchen"),"room-hub-row")):[status(T("No meal plan for tonight.","ညစာအစီအစဉ် မရှိသေးပါ။"))]))}else meal.replaceChildren(status(T("Kitchen data not connected.","စားသောက်ရေး data မချိတ်ဆက်ရသေးပါ။")))
}
// Only refresh visible content, coalesce bursts, and never replace an open editor.
let liveTimer, pending=new Set();
function flushLive(){
 clearTimeout(liveTimer);
 if(document.hidden||!user()||user().role==="guest"){pending.clear();return}
 const scopes=new Set(pending);pending.clear();
 const roomVisible=active&&!page().hidden;
 const relevant=roomVisible&&(scopes.has("all")||scopes.has(active)||active==="calendar"&&scopes.has("calendar-private"));
 if(relevant){
  if(document.getElementById("roomDialog")?.open){for(const scope of scopes)pending.add(scope);return}
  load(active,{silent:true});
 }
 if(!document.getElementById("dashboard").hidden&&(scopes.has("all")||scopes.has("calendar")||scopes.has("kitchen")))loadHub();
}
window.addEventListener("jn-live-room",e=>{pending.add(e.detail);clearTimeout(liveTimer);liveTimer=setTimeout(flushLive,350)});
document.getElementById("roomDialog")?.addEventListener("close",()=>{if(pending.size){clearTimeout(liveTimer);liveTimer=setTimeout(flushLive,350)}});
function restore(){const memory=location.hash.match(/^#family\/memories(?:\/(all|videos)|\/album\/([^/]+))?$/);if(memory&&user()&&user().role!=="guest"){let albumId;try{albumId=memory[2]?decodeURIComponent(memory[2]):undefined}catch{}window.showMemories({restore:true,tab:memory[1]||"albums",albumId});return true}const settings=location.hash.match(/^#family\/settings(?:\/(general|members|invitations|permissions|appearance))?$/);if(settings)return !!window.openFamilySettings?.(settings[1]||"general",true);const route=location.hash.match(/^#family\/(calendar|kitchen|personal|memories|finance|notes)$/)?.[1];if(!user()||user().role==="guest")return false;if(routeLabels[route])open(route);else if(route==="memories")window.showMemories();else if(route==="finance"){if(!window.homeCanFinance(user()))return false;window.showFamilyFinance();}else if(route==="notes")window.showFamilyHub();else return false;return true}
window.JoyfulnestRooms={open,hide,loadHub,restore,refresh:()=>{if(active){document.getElementById("familyRoomTitle").textContent=T(...routeLabels[active]);document.getElementById("portalCurrentRoom").textContent=T(...routeLabels[active]);load(active)}},setURL};
document.addEventListener("click",e=>{const b=e.target.closest("[data-room-open]");if(!b)return;open(b.dataset.roomOpen,{create:b.dataset.roomCreate==="true",kind:b.dataset.roomKind})});
window.addEventListener("popstate",()=>{if(!user())return;const page=document.getElementById("familySettingsPage");if(!page.hidden&&!location.hash.startsWith("#family/settings")){if(!window.JoyfulnestSettingsLeaving&&!window.JoyfulnestSettingsCanLeave?.()){history.pushState({jnSettings:true},"","#family/settings/"+(page.dataset.settingsTab||"general"));return}window.JoyfulnestSettingsLeaving=false;window.JoyfulnestSpace?.discardChanges?.();for(const id of ["spacePhotoDialog","profilePhotoViewer"])if(document.getElementById(id)?.open)document.getElementById(id).close();page.hidden=true;}if(!restore())window.showDashboard(user(),true)});
})();
