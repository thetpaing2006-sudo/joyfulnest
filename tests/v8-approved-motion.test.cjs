/* Regression tests execute the production binding functions in an isolated VM.
 * The browser fixture separately verifies real DOM/CSS and bridge behavior. */
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../assets/v8/approved/bindings.js"),"utf8");
const html=fs.readFileSync(path.join(__dirname,"../assets/v8/approved/home.html"),"utf8");
function listeners(obj={}){
 const handlers=new Map();
 obj.addEventListener=(event,fn)=>{const list=handlers.get(event)||[];list.push(fn);handlers.set(event,list)};
 obj.fire=(event,value)=>{for(const f of handlers.get(event)||[])f(value)};
 return obj;
}
function fixture(saved){
 const store=new Map(saved?[["joyfulnest-motion",saved]]:[]),timers=new Map(),observers=[],mutations=[],loads=new Map(),anim=[];
 let id=0;
 const media=listeners({matches:false}),connection=listeners({saveData:false}),buttons=["normal","cinematic"].map(m=>({dataset:{motion:m},classList:{toggle(k,v){this[k]=v}},setAttribute(k,v){this[k]=v}}));
 const memory=listeners({dataset:{},querySelectorAll:()=>anim});
 const doc=listeners({hidden:false,documentElement:{dataset:{}},querySelector:()=>null,querySelectorAll:q=>q==="button[data-motion]"?buttons:[],getElementById:key=>key==="memory"?memory:null});
 const win=listeners({matchMedia:()=>media});
 const ctxt=vm.createContext({document:doc,window:win,matchMedia:()=>media,navigator:{connection},console,queueMicrotask,
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  setTimeout:(fn,delay)=>{const i=++id;timers.set(i,{fn,delay});return i},clearTimeout:i=>timers.delete(i),
  IntersectionObserver:class{constructor(fn,options){this.fn=fn;this.options=options;observers.push(this)}observe(el){this.el=el}},
  MutationObserver:class{constructor(fn){this.fn=fn;mutations.push(this)}observe(){}},
  Image:class{decode(){return new Promise((resolve,reject)=>loads.set(this.src,{resolve,reject}))}}});
 const run=code=>vm.runInContext(code,ctxt);
 run(source.replace(/\binit\(\);\s*$/,""));
 const setup=()=>run('model={identity:"member-family-owner",featured:{id:"album",coverId:"a",coverPhotoIds:["a","b"]}};nextSlide=()=>{memoryIndex++};renderMemoryTitle=()=>{};animateMemorySubtitle=()=>{};applyTheme();jnInitMemoryMotion();startMemoryRotation()');
 const visibility=(ratio)=>observers.forEach(o=>o.fn([{isIntersecting:ratio>0,intersectionRatio:ratio}]));
 const changes=()=>mutations.forEach(o=>o.fn());
 const delay=()=>[...timers.values()].map(t=>t.delay);
 const fireTimer=()=>{const [key,t]=[...timers][0];timers.delete(key);t.fn()};
 return {run,setup,visibility,changes,delay,fireTimer,store,timers,observers,media,connection,buttons,memory,doc,win,loads,anim};
}
test("archived motion control exists with original options and device preference",()=>{
 assert.match(html,/<div class="motion-row"><span>Motion experience<\/span><div aria-label="Motion profile" class="segmented-control small-segment" role="group"><button data-motion="normal" type="button">Normal<\/button><button data-motion="cinematic" type="button">Cinematic<\/button>/);
 const f=fixture("invalid");f.setup();
 assert.equal(f.doc.documentElement.dataset.motion,"cinematic");assert.equal(f.buttons[1]["aria-pressed"],"true");
 f.run('setMotion("normal")');
 assert.equal(f.store.get("joyfulnest-motion"),"normal");assert.equal(f.buttons[0]["aria-pressed"],"true");assert.equal(f.buttons[1]["aria-pressed"],"false");
 f.run('setMotion("cinematic")');
 assert.equal(f.store.get("joyfulnest-motion"),"cinematic");assert.equal(f.buttons[1]["aria-pressed"],"true");assert.equal(f.buttons[0]["aria-pressed"],"false");
 assert.equal(fixture("normal").run("state.motion"),"normal");
 assert.equal(fixture("cinematic").run("state.motion"),"cinematic");
 f.run('setMotion("bogus")');assert.equal(f.doc.documentElement.dataset.motion,"cinematic");
});
test("approved 20s/8s rotation, manual reset and visibility/reduced-motion/data-saver gates",()=>{
 const f=fixture("normal");f.setup();
 assert.deepEqual(f.delay(),[]);assert.ok(f.observers.every(o=>o.options.threshold.includes(.25)));
 f.visibility(.24);assert.deepEqual(f.delay(),[]);
 f.visibility(.25);assert.deepEqual(f.delay(),[8000]);
 f.fireTimer();assert.equal(f.run("memoryIndex"),1);assert.deepEqual(f.delay(),[8000]);
 f.run('setMotion("cinematic")');f.changes();assert.deepEqual(f.delay(),[20000]);
 f.memory.fire("click",{target:{closest:()=>true}});assert.deepEqual(f.delay(),[20000]);
 f.doc.hidden=true;f.doc.fire("visibilitychange");assert.deepEqual(f.delay(),[]);
 f.doc.hidden=false;f.doc.fire("visibilitychange");assert.deepEqual(f.delay(),[20000]);
 f.media.matches=true;f.media.fire("change");assert.deepEqual(f.delay(),[]);
 f.media.matches=false;f.media.fire("change");assert.deepEqual(f.delay(),[20000]);
 f.connection.saveData=true;f.connection.fire("change");assert.deepEqual(f.delay(),[]);
 f.connection.saveData=false;f.connection.fire("change");assert.deepEqual(f.delay(),[20000]);
 f.visibility(0);assert.deepEqual(f.delay(),[]);
 f.visibility(1);f.win.fire("pagehide");assert.deepEqual(f.delay(),[]);
 f.win.fire("pageshow");assert.deepEqual(f.delay(),[20000]);
 f.run('model.featured.coverPhotoIds=["a"];scheduleRotation()');assert.deepEqual(f.delay(),[]);
});
test("cinematic title animations pause offscreen and cancel on Normal/reduced-motion",()=>{
 const f=fixture("cinematic"),animation={playState:"running",pause(){this.playState="paused"},play(){this.playState="running"},cancel(){this.playState="idle"}};
 f.anim.push({getAnimations:()=>[animation]});f.setup();
 assert.equal(animation.playState,"paused");f.visibility(1);assert.equal(animation.playState,"running");assert.equal(f.memory.dataset.motionPaused,"false");
 f.visibility(.1);assert.equal(animation.playState,"paused");assert.equal(f.memory.dataset.motionPaused,"true");
 f.visibility(1);f.run('setMotion("normal")');assert.equal(animation.playState,"idle");
 f.run('setMotion("cinematic")');animation.playState="running";f.media.matches=true;f.media.fire("change");assert.equal(animation.playState,"idle");
});
test("decoded layers crossfade, stale requests and failed slides cannot replace current photo",async()=>{
 const f=fixture();
 f.run('model={identity:"x",featured:{id:"album"}};renderMemoryPresentation=()=>{};renderMemoryIndicators=()=>{};for(let i=0;i<2;i++)layers.push({style:{removeProperty(){}},dataset:{},clientWidth:100,clientHeight:100,getBoundingClientRect(){}})');
 let a=f.run('showMemoryPhoto("/a",null,0)');f.loads.get("/a").resolve();await a;
 assert.equal(f.run("displayedURL"),"/a");
 const b=f.run('showMemoryPhoto("/b",null,1)');await f.run('showMemoryPhoto("/a",null,0)');f.loads.get("/b").resolve();await b;
 assert.equal(f.run("displayedURL"),"/a","stale decode must not overwrite a returned slide");
 const c=f.run('showMemoryPhoto("/c",null,1)');f.loads.get("/c").resolve();await c;
 assert.equal(f.run("displayedURL"),"/c");assert.equal(f.run("layers[activeLayer].style.opacity"),"1");assert.deepEqual(f.delay(),[1450]);
 const d=f.run('memoryIndex=2;showMemoryPhoto("/d",null,2)');f.loads.get("/d").reject(new Error("unavailable"));await d;
 assert.equal(f.run("memoryIndex"),1);assert.equal(f.run("displayedURL"),"/c");
});

test("approved memory title preserves real English/Myanmar words and restores two lines",()=>{
 const f=fixture();
 assert.deepEqual(JSON.parse(f.run('JSON.stringify(memoryTitleLines("Everyday moments"))')),["Everyday ","moments"]);
 assert.deepEqual(JSON.parse(f.run('JSON.stringify(memoryTitleLines("The moments we remember"))')),["The moments ","we remember"]);
 assert.deepEqual(JSON.parse(f.run('JSON.stringify(memoryTitleLines("Inle"))')),["Inle ","Family album"]);
 assert.equal(f.run('memoryTitleLines("မိသားစု အမှတ်တရများ").join("")'),"မိသားစု အမှတ်တရများ");
 assert.equal(f.run('memoryTitleLines("မိသားစုအမှတ်တရများ").join("")'),"မိသားစုအမှတ်တရများ");
 assert.match(source,/title\.replaceChildren\(rows\[0\]\.drift,rows\[1\]\.drift\)/);
});
test("credit follows the decoded authorized photo, never other albums or fallback art",()=>{
 const f=fixture();f.run(`model={featured:{id:"a",coverId:"p",coverPhotoIds:["p","q"],count:2,momentDate:"2020-12-20",aboutNotes:"Family visit"},memoryActivity:[
 {id:"p",albumId:"other",contributorName:"Other family"},
 {id:"p",albumId:"a",contributorName:"Alex"},
 {id:"q",albumId:"other",contributorName:"Not this album"}
 ]};displayedIndex=0;displayedURL="/api/memories/p/thumbnail"`);
 const details=()=>JSON.parse(f.run("JSON.stringify(memoryDetails())"));
 assert.deepEqual(details(),{metadata:["2020-12-20","Family visit"],name:"Alex",contributorId:null});
 f.run("memoryIndex=1");assert.equal(details().name,"Alex","pending slide must not change credit");
 f.run('displayedIndex=1;displayedURL="/api/memories/q/thumbnail"');assert.equal(details().name,"");
 f.run('displayedIndex=0;displayedURL="../rooms/memories.webp"');assert.equal(details().name,"");
 f.run('model.featured={id:"b",coverId:"p",count:1}');assert.deepEqual(details().metadata,["Family album"]);assert.equal(details().name,"");
});

test("right rail cannot substitute unrelated calendar events or private tasks",()=>{
 const f=fixture();
 f.run(`const eventsFixture=[
 {id:"private",title:"Family dinner",type:"meal",visibility:"private",date:"2026-12-20",time:"19:00"},
 {id:"meal",title:"Family dinner",type:"meal",visibility:"family",date:"2026-12-20",time:"18:30"},
 {id:"appointment",title:"School",type:"school",visibility:"family",date:"2026-12-20"},
 {id:"family-task",title:"Water plants",type:"task",visibility:"family",date:"2026-12-21"},
 {id:"private-task",title:"Private task",type:"task",visibility:"private",date:"2026-12-20"},
 {id:"past-task",title:"Past task",type:"task",visibility:"family",date:"2026-12-19"}
 ]`);
 assert.deepEqual(JSON.parse(f.run('JSON.stringify(scheduledMealTime(["Family dinner"],eventsFixture,"2026-12-20"))')),{time:"6:30",period:"PM"});
 assert.equal(f.run('scheduledMealTime(["Different meal"],eventsFixture,"2026-12-20")'),null);
 f.run('eventsFixture.push({id:"conflict",title:"Family dinner",type:"meal",visibility:"family",date:"2026-12-20",time:"17:30"})');
 assert.equal(f.run('scheduledMealTime(["Family dinner"],eventsFixture,"2026-12-20")'),null);
 assert.deepEqual(JSON.parse(f.run('JSON.stringify(familyTaskEvents(eventsFixture,"2026-12-20").map(e=>e.id))')),["family-task"]);
});
test("archived presence lifecycle pauses hidden, offscreen, suspended and reduced-motion aura",()=>{
 const panel={dataset:{},querySelector:()=>({})},doc=listeners({readyState:"complete",hidden:false,querySelector:()=>panel}),win=listeners(),pref=listeners({matches:false});let observer;
 const source=fs.readFileSync(path.join(__dirname,"../assets/v8/approved/presence-engine.js"),"utf8");
 vm.runInNewContext(source,{document:doc,window:win,matchMedia:()=>pref,getComputedStyle:()=>({animationPlayState:panel.dataset.auraPaused==="true"?"paused":"running"}),IntersectionObserver:class{constructor(fn,opts){observer=fn;assert.ok(opts.threshold.includes(.25))}observe(node){assert.equal(node,panel)}}});
 const paused=()=>win.jnPresenceLifecycle.status().paused;
 assert.equal(paused(),"true");
 observer([{isIntersecting:true,intersectionRatio:.24}]);assert.equal(paused(),"true");
 observer([{isIntersecting:true,intersectionRatio:.25}]);assert.equal(paused(),"false");
 doc.hidden=true;doc.fire("visibilitychange");assert.equal(paused(),"true");
 doc.hidden=false;doc.fire("visibilitychange");assert.equal(paused(),"false");
 pref.matches=true;pref.fire("change");assert.equal(paused(),"true");
 pref.matches=false;pref.fire("change");assert.equal(paused(),"false");
 win.fire("pagehide");assert.equal(paused(),"true");
 win.fire("pageshow");assert.equal(paused(),"false");
});

test("V2 title, date, contributor and album identity follow decoded slide, not pending selection",()=>{
 const f=fixture();
 f.run(`model={identity:"fixture",memoryFrame:{version:2,day:"2026-12-20",slides:[
 {id:"one",albumId:"album-a",albumName:"First trip",photoDate:"2021-12-20",caption:"A real caption",contributorId:"u",contributorName:"Alex",reason:"on_this_day"},
 {id:"two",albumId:"album-b",albumName:"Another trip",momentDate:"2022-12-20",contributorId:"v",contributorName:"Morgan",reason:"rediscover"}
 ]}};displayedIndex=0;displayedURL="/api/memories/one/thumbnail";memoryIndex=1`);
 assert.deepEqual(JSON.parse(f.run("JSON.stringify(memoryDetails())")),{metadata:["2021-12-20","A real caption"],name:"Alex",contributorId:"u"});
 assert.equal(f.run("presentedMemory().albumId"),"album-a");
 f.run('displayedIndex=1;displayedURL="/api/memories/two/thumbnail"');
 assert.equal(f.run("memoryDetails().name"),"Morgan");assert.equal(f.run("presentedMemory().albumId"),"album-b");
 f.run('displayedURL="../rooms/memories.webp"');assert.equal(f.run("memoryDetails().name"),"");assert.equal(f.run("presentedMemory()"),null);
 assert.equal(f.run("openingMemoryIndex(memorySlides(),0)"),0);
 assert.equal(f.run("openingMemoryIndex(memorySlides(),3600000)"),1);
 assert.equal(f.run("openingMemoryIndex(memorySlides(),7200000)"),0);
 assert.match(source,/credit\.replaceChildren\(\); \/\/ no album count/);
 assert.match(source,/mask=n\("span","jn-avatar-crop"\);mask\.append\(img\)/);
});
