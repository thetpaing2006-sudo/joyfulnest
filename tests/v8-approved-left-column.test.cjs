/* V8-006.5: exercise archived engines and authenticated adapter without browser or network. */
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8"),approved=p=>read("assets/v8/approved/"+p);
class FixedDate extends Date {constructor(...args){super(...(args.length?args:["2026-12-20T08:00:00"]))}static now(){return new FixedDate().getTime()}}
function node(tag="",cls="",value=""){
 let classes=new Set(cls.split(" ").filter(Boolean)),own=String(value);
 const x={tagName:tag,children:[],dataset:{},style:{},attrs:{},
  append(...kids){this.children.push(...kids)},replaceChildren(...kids){this.children=kids},after(){},remove(){},setAttribute(k,v){this.attrs[k]=v},
  classList:{add(...v){v.forEach(c=>classes.add(c))},toggle(c,on){if(on)classes.add(c);else classes.delete(c)},contains(c){return classes.has(c)}}
 };
 Object.defineProperties(x,{className:{get:()=>[...classes].join(" "),set:v=>{classes=new Set(v.split(" ").filter(Boolean))}},textContent:{get:()=>own+x.children.map(v=>typeof v==="string"?v:v.textContent).join(""),set:v=>{own=String(v);x.children=[]}}});
 return x;
}
test("360 original bilingual greetings rotate across 30 days and four periods for all roles",()=>{
 const g={},quiet={log(){}};
 new Function("globalThis","console",approved("greeting-library.js"))(g,quiet);
 new Function("globalThis",approved("greeting-engine.js"))(g);
 const roles=["adult","child","guest"],periods=[300,660,960,1140];
 let count=0;
 for(const role of roles)for(const minutes of periods){
  const english=new Set(),myanmar=new Set();
  for(let day=1;day<=30;day++){
   const date=new Date(2026,0,day);
   const en=g.JNGreetingEngine.select({role,minutes,date,language:"en"}),my=g.JNGreetingEngine.select({role,minutes,date,language:"my"});
   assert.equal(en.index,my.index);english.add(en.text);myanmar.add(my.text);
  }
  assert.equal(english.size,30);assert.equal(myanmar.size,30);count+=english.size;
 }
 assert.equal(count,360);
});
test("restored calendar UI uses Today aura, lunar dates and only authorized data; upcoming is family-only",()=>{
 const g={};
 new Function("globalThis","Date",approved("calendar-engine.js"))(g,FixedDate);
 g.JNMyanmarCalendar={convert:()=>({special:false,phaseText:"waxing",numberMM:"၁",year:1388,month:9,yearMM:"၁၃၈၈",monthName:"တော်သလင်း",fullDate:"လပြည့်"})};
 const row=node("div"),heading=node("h2"),agenda=node("div"),title=node("h2"),eyebrow=node("p");
 row.closest=()=>({querySelector:()=>eyebrow});title.parentElement={querySelector:()=>eyebrow};
 const map={"#week-row":row,"#calendar-title":heading,"#agenda-list":agenda,"#agenda-title":title};
 const doc={querySelector:s=>map[s]||null,createElement:tag=>node(tag),getElementById:()=>null};
 new Function("globalThis","document",approved("calendar-runtime.js"))(g,doc);
 const rt=g.JNCalendarRuntime,now=g.JNCalendarEngine.today(),tomorrow=g.JNCalendarEngine.addDays(now,1),week=g.JNCalendarEngine.weekFor(now);
 assert.equal(rt.store.all().length,0,"mock fixtures must not exist");
 rt.setData({calendarRanges:[[week[0],g.JNCalendarEngine.addDays(now,6)]],calendarStatus:"ready",personalLoaded:true,calendarMembers:[{id:"m",displayName:"Morgan"}],events:[
  {id:"shared",date:now,title:"Family dinner",time:"18:30",type:"meal",visibility:"family",location:"Home",participantIds:["m"]},
  {id:"private",date:now,title:"Own appointment",visibility:"private"},
  {id:"future-private",date:tomorrow,title:"Only me tomorrow",visibility:"private"},
  {id:"future-shared",date:tomorrow,title:"School",visibility:"family",type:"school"}
 ],personalTasks:[{id:"task",title:"Personal work",dueDate:now},{id:"future-task",title:"Private task tomorrow",dueDate:tomorrow}]});
 assert.equal(row.children.length,7);
 const today=row.children.find(x=>x.classList.contains("jn-today"));assert.equal(today.dataset.date,now);
 assert.ok(today.children.some(x=>x.classList.contains("jn-lunar-preview")));
 assert.equal(agenda.children.filter(x=>x.classList.contains("agenda-item")).length,3);
 assert.match(agenda.textContent,/Morgan/);assert.match(agenda.textContent,/Personal work/);
 assert.equal(agenda.children.find(x=>x.textContent.includes("Personal work")).dataset.approvedAction,"personal");
 assert.deepEqual(rt.store.upcoming(now,7).map(x=>x.title),["School"]);
 const before=rt.selected();rt.moveWeek(1);assert.equal(rt.selected(),before);rt.selectIndex(0);assert.equal(rt.selected(),rt.visibleWeek()[0]);
 rt.goToday();assert.equal(rt.selected(),now);
 rt.setLanguage("my");assert.equal(row.children.find(x=>x.classList.contains("jn-today")).dataset.date,now);
 rt.setData({calendarRanges:[],calendarStatus:"unavailable",personalLoaded:false,events:[],personalTasks:[]});
 assert.match(agenda.textContent,/ပြက္ခဒိန်/);assert.equal(agenda.children.some(x=>x.classList.contains("jn-calm-empty-state")),false);
});
test("clock is minute-aligned, refreshes on visibility/location and stops on pagehide",()=>{
 const scheduled=new Map(),docEvents={},winEvents={};let count=0,id=0;
 const doc={hidden:false,addEventListener:(name,fn)=>docEvents[name]=fn},win={addEventListener:(name,fn)=>winEvents[name]=fn};
 class ClockDate extends Date{static now(){return 1700000000123}}
 const api=new Function("document","window","setTimeout","clearTimeout","Date","tick",approved("clock-source.js")+"\nreturn {start:jnStartApprovedClock,stop:jnStopClock};")(doc,win,(fn,ms)=>{scheduled.set(++id,{fn,ms});return id},key=>scheduled.delete(key),ClockDate,()=>count++);
 api.start();assert.equal(scheduled.size,1);assert.equal([...scheduled.values()][0].ms,60000-ClockDate.now()%60000+50);
 doc.hidden=true;docEvents.visibilitychange();assert.equal(scheduled.size,0);doc.hidden=false;docEvents.visibilitychange();assert.equal(count,1);assert.equal(scheduled.size,1);
 winEvents["jn-location-updated"]();assert.equal(count,2);assert.equal(scheduled.size,1);winEvents.pagehide();assert.equal(scheduled.size,0);
});
test("production bridge excludes another member's private events/tasks and completed/private notes; avoids repeat covered reads",async()=>{
 const els=new Map(),hidden=new Set(["familySettingsPage","loginPage","publicContent"]);
 const doc={getElementById:k=>{if(!els.has(k))els.set(k,{hidden:hidden.has(k)});return els.get(k)},documentElement:{},body:{},querySelector:()=>null};
 const u={id:"me",familyId:"family",role:"owner"},requests=[],win={currentJoyfulnestUser:u,addEventListener(){},JoyfulnestAPI:{request:async url=>{requests.push(url);return {events:[{id:"other",date:"2026-12-21",visibility:"private",createdBy:"someone"}]}}}};
 const src=read("assets/js/v8-approved-home.js").replace("enqueue();\n})();","enqueue();window.fixtureBridge={state:()=>data,week};\n})();");
 new Function("window","document","location","matchMedia","MutationObserver","queueMicrotask","URL",src)(win,doc,{href:"http://localhost/?jnv8=2"},()=>({matches:true,addEventListener(){}}),class{observe(){}},()=>{},URL);
 win.JoyfulnestApprovedHome.receiveRooms(u,[{id:"a",date:"2026-12-20",visibility:"private",createdBy:"me"},{id:"b",date:"2026-12-20",visibility:"private",createdBy:"someone"},{id:"c",date:"2026-12-20",visibility:"family"}],[],[
  {id:"task",room:"personal",createdBy:"me",kind:"task",dueDate:"2026-12-20",title:"Mine",completed:0},
  {id:"foreign",room:"personal",createdBy:"someone",kind:"task",dueDate:"2026-12-20",title:"Not mine"},
  {id:"done",room:"personal",createdBy:"me",kind:"task",dueDate:"2026-12-20",completed:1,title:"Done"},
  {id:"note",room:"personal",createdBy:"me",kind:"note",dueDate:"2026-12-20",title:"Note"}
 ],["2026-12-14","2026-12-20"],[]);
 const state=win.fixtureBridge.state();assert.deepEqual(state.events.map(e=>e.id),["a","c"]);assert.deepEqual(state.personalTasks.map(e=>e.id),["task"]);
 await win.fixtureBridge.week("2026-12-20");assert.equal(requests.length,0);
 await win.fixtureBridge.week("2026-12-21");assert.equal(requests.length,1);assert.deepEqual(state.events.map(e=>e.id),["a","c"]);
 await win.fixtureBridge.week("2026-12-21");assert.equal(requests.length,1);
});
