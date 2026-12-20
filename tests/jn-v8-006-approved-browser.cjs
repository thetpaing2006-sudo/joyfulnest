/* Isolated integration fixture: exercise archived document and parent bridge
 * with synthetic records; never send requests to production. */
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,".."),origin="http://127.0.0.1:8787";
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
function fixture(){
 let html=read("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link\b[^>]*(?:https?:|\/\/)[^>]*>/gi,"");
 const script=`
 const $=id=>document.getElementById(id);
 document.body.classList.remove("app-auth-pending");document.documentElement.lang="en";document.documentElement.dataset.theme="dark";localStorage.setItem("joyfulnest-theme","dark");
 for(const id of ["appStartup","publicContent","loginPage","familySettingsPage"])$(id).hidden=true;
 for(const id of ["dashboard","familyHomeContent","familyHomePrivate","familyHomeRooms"])$(id).hidden=false;
 window.currentJoyfulnestUser={id:"fixture-user",familyId:"fixture-family",role:"owner",displayName:"Alex",familyName:"Our Family"};
 $("dashboardMemberName").textContent="Alex";$("familyName").textContent="Our Family";$("dashboardMemberAvatar").textContent="A";
 $("familyHomeMembers").innerHTML='<div class="family-home-member" data-member-id="fixture-user" data-active="true"><button class="jn-member-avatar-trigger" aria-label="Alex"><img src="/api/profile-fixture" alt=""></button><span>Alex</span><small>Me</small></div><div class="family-home-member" data-member-id="morgan"><button class="jn-member-avatar-trigger" aria-label="Morgan">M</button><span>Morgan</span><small>Adult</small></div>';
 $("familyHomeFeatureArt").innerHTML='<img alt="" src="/api/memories/photo-fixture/thumbnail">';
 $("familyHomeFinance").hidden=false;
 window.actions=[];
 for(const b of document.querySelectorAll("#familyHomeRooms button,#familyHomeFeatureOpen,#openMyProfile,#openFamilySettings,#logoutButton,#homeAddNote"))b.onclick=()=>actions.push(b.id||b.dataset.roomOpen||b.className);
 for(const b of document.querySelectorAll("#jnHomeHeaderGroup [data-language]"))b.onclick=()=>{document.documentElement.lang=b.dataset.language};
 window.JoyfulnestCrop={fromUrl:()=>({zoom:2,x:50,y:50,ratio:1.5})};
 window.JoyfulnestGuestTheme=mode=>{localStorage.setItem("joyfulnest-theme",mode);document.documentElement.dataset.theme=mode==="dark"?"dark":"light"};
 const today=new Date(),key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"),add=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return key(d)},date=key(today);
 window.fixtureDate=date;window.fixtureTomorrow=add(1);window.fixtureRange=[add(-(today.getDay()+6)%7),add(6)];
 window.fixtureMembers=[{id:"fixture-user",displayName:"Alex"},{id:"morgan",displayName:"Morgan"}];
 window.fixtureEvents=[{id:"fixture-event",date,title:"Family dinner",visibility:"family",time:"18:30",type:"meal",location:"Home",participantIds:["morgan"]},{id:"private-event",date,title:"Own task",visibility:"private",createdBy:"another-user"},{id:"own-private-event",date,title:"My appointment",visibility:"private",createdBy:"fixture-user",time:"09:00",type:"appointment"},{id:"future-event",date:add(1),title:"School activity",visibility:"family",type:"school",participantIds:["morgan"]},{id:"future-private-event",date:add(1),title:"Private tomorrow",visibility:"private",createdBy:"fixture-user"}];
 window.fixtureTasks=[{id:"private-task",room:"personal",kind:"task",createdBy:"fixture-user",dueDate:date,title:"My private task",completed:0},{id:"future-task",room:"personal",kind:"task",createdBy:"fixture-user",dueDate:add(1),title:"My task tomorrow",completed:0},{id:"other-task",room:"personal",kind:"task",createdBy:"another-user",dueDate:date,title:"Foreign task",completed:0},{id:"finished-task",room:"personal",kind:"task",createdBy:"fixture-user",dueDate:date,title:"Finished task",completed:1}];
 window.weekRequests=[];window.roomActions=[];
 window.JoyfulnestRooms={open:(room,opts)=>roomActions.push({room,opts}),loadHub:()=>{}};
 window.JoyfulnestAPI={listFamilyHubPosts:async()=>[{id:"fixture-post",authorName:"Morgan",body:"A family moment",createdAt:date,memoryType:"image",memoryId:"fixture-photo"},{id:"fixture-note",authorName:"Alex",body:"A genuine family note",createdAt:date},{id:"fixture-video",authorName:"Morgan",body:"Video is not a note",createdAt:date,memoryType:"video",memoryId:"video-fixture"}],request:async url=>{weekRequests.push(url);const params=new URL(url,location.origin).searchParams;return {events:fixtureEvents.filter(e=>e.date>=params.get("from")&&e.date<=params.get("to")),members:fixtureMembers}}};
 `;
 const payload=`
 window.JoyfulnestApprovedHome.receiveHome(window.currentJoyfulnestUser,{featured:{id:"fixture-album",name:"Together again",coverId:"photo-fixture",coverPhotoIds:["photo-fixture","fixture-second"],count:2,momentDate:"2020-12-20",aboutNotes:"Family visit"},activity:[{id:"photo-fixture",albumId:"fixture-album",kind:"memory",contributorName:"Morgan"},{id:"fixture-second",albumId:"foreign-album",kind:"memory",contributorName:"Foreign author"},{id:"fixture-post",kind:"post",contributorName:"Morgan",text:"A family moment",createdAt:window.fixtureDate}]});
 window.JoyfulnestApprovedHome.receiveRooms(window.currentJoyfulnestUser,window.fixtureEvents,[{kind:"meal",dueDate:window.fixtureDate,title:"Family dinner"}],window.fixtureTasks,window.fixtureRange,window.fixtureMembers);
 `;
 return html.replace("</body>","<script>"+script+"</script><script>"+read("assets/js/v8-approved-home.js")+"</script><script>"+payload+"</script></body>");
}
if(process.argv[2]==="--serve"){
 const http=require("node:http");
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,origin);
  if(u.pathname==="/"){res.setHeader("Content-Type","text/html");res.end(fixture());return}
  const p=u.pathname.startsWith("/api/")?path.join(root,"assets/v8/rooms/memories.webp"):path.resolve(root,"."+u.pathname);
  if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.statusCode=404;res.end();return}
  res.setHeader("Content-Type",({".css":"text/css",".html":"text/html",".js":"application/javascript",".png":"image/png",".webp":"image/webp",".ttf":"font/ttf",".svg":"image/svg+xml"})[path.extname(p)]||"application/octet-stream");res.end(fs.readFileSync(p));
 });
 server.listen(8787,"127.0.0.1",()=>console.log("Offline direct-source UAT: "+origin+"/?jnv8=2"));return;
}
(async()=>{
 const {chromium}=require("playwright");const browser=await chromium.launch({channel:"chrome",headless:true,args:["--no-sandbox"]});
 try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:"block",timezoneId:"Asia/Yangon"});
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await context.route("**/*",r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
  if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:fixture()});
  const p=u.pathname.startsWith("/api/")?path.join(root,"assets/v8/rooms/memories.webp"):path.resolve(root,"."+u.pathname);
  if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile())return r.abort();
  return r.fulfill({contentType:({".css":"text/css",".html":"text/html",".js":"application/javascript",".png":"image/png",".webp":"image/webp",".ttf":"font/ttf",".svg":"image/svg+xml"})[path.extname(p)]||"application/octet-stream",body:fs.readFileSync(p)});
 });
 await page.clock.setFixedTime(new Date("2026-12-20T08:00:00+06:30"));
 await page.goto(origin+"/?jnv8=2");
 const host=page.locator("#jn-approved-home");await host.waitFor({state:"visible"});
 const frame=page.frameLocator("#jn-approved-home");
 await frame.locator("body:not([data-awaiting-session])").waitFor();
 assert.equal(await frame.locator(".jn-v702-tile:visible").count(),8);
 assert.equal(await frame.locator("#memory-title").textContent(),"Together again");
 assert.equal(await frame.locator("#memory-title .jn-memory-lens br").count(),1);
 assert.equal(await frame.locator("#memory-title em").textContent(),"again");
 assert.equal(await frame.locator("#memory-title em").evaluate(e=>getComputedStyle(e).color),"rgb(230, 196, 129)");
 assert.equal(await frame.locator(".memory-meta").textContent(),"2020-12-20Family visit");
 assert.equal(await frame.locator(".memory-meta .meta-divider").count(),1);
 await frame.locator(".memory-credit").getByText("Shared by Morgan").waitFor({state:"visible"});
 assert.equal(await frame.locator(".memory-credit .avatar").textContent(),"M");
 assert.equal(await frame.locator(".member-list .member-row").count(),2);
 const mask=frame.locator(".member-list .member-row:has(.online) .jn-avatar-crop");
 await mask.waitFor({state:"visible"});
 assert.equal(await mask.evaluate(e=>getComputedStyle(e).overflow),"hidden");
 assert.equal(await mask.evaluate(e=>getComputedStyle(e.parentElement).overflow),"visible");
 assert.equal(await mask.evaluate(e=>Math.abs(e.clientWidth-e.clientHeight)<=1),true);
 assert.equal(await frame.locator("#agenda-list").textContent().then(t=>t.includes("Own task")),false,"Other-member private event must not leak");
 assert.equal(await frame.locator("html").getAttribute("data-theme"),"night");
 // Approved Left Column: exact bilingual greeting library, live celestial labels,
 // Today aura/lunar marker, real calendar rows, private tasks and shared upcoming.
 const left=await frame.locator("html").evaluate(e=>{
  const w=e.ownerDocument.defaultView,lib=w.JNGreetingLibrary,roles=["adult","child","guest"],periods=["morning","daylight","twilight","night"];
  return {count:roles.reduce((sum,r)=>sum+periods.reduce((n,p)=>n+lib[r][p].length,0),0),
   greeting:w.JNGreetingEngine.select({role:"owner",language:"en",minutes:480}).text};
 });
 assert.equal(left.count,360);assert.equal(await frame.locator('[data-copy="welcome-body"]').textContent(),left.greeting);
 assert.equal(await frame.locator("#celestial-label").textContent(),"Fresh Morning");
 await page.clock.setFixedTime(new Date("2026-12-20T15:00:00+06:30"));
 await frame.locator("html").evaluate(e=>e.ownerDocument.defaultView.dispatchEvent(new Event("jn-location-updated")));
 assert.equal(await frame.locator("#celestial-label").textContent(),"Warm Daylight");
 await page.clock.setFixedTime(new Date("2026-12-20T23:00:00+06:30"));
 await frame.locator("html").evaluate(e=>e.ownerDocument.defaultView.dispatchEvent(new Event("jn-location-updated")));
 assert.equal(await frame.locator("#celestial-label").textContent(),"Slate Night");
 await page.clock.setFixedTime(new Date("2026-12-20T08:00:00+06:30"));
 await frame.locator("html").evaluate(e=>e.ownerDocument.defaultView.dispatchEvent(new Event("jn-location-updated")));
 assert.equal(await frame.locator("#celestial-label").textContent(),"Fresh Morning");
 assert.equal(await frame.locator("#week-row .jn-today").count(),1);
 assert.equal(await frame.locator("#week-row .jn-today").evaluate(e=>getComputedStyle(e,"::before").animationName),"jnSilkRotation");
 assert.equal(await frame.locator("#week-row .jn-lunar-preview").count(),7);
 assert.equal(await frame.locator("#jn-myanmar-month").count(),1);
 assert.equal(await frame.locator("#jn-myanmar-agenda-date").count(),1);
 const agendaText=await frame.locator("#agenda-list").textContent();
 for(const title of ["Family dinner","My appointment","My private task","Morgan"])assert.ok(agendaText.includes(title),title);
 for(const title of ["Own task","Foreign task","Finished task"])assert.ok(!agendaText.includes(title),title);
 assert.equal(await frame.locator("#agenda-list .agenda-item").count(),3);
 assert.equal(await frame.locator(".upcoming-row").count(),1);
 assert.equal(await frame.locator(".upcoming-row time").count(),1);
 assert.equal(await frame.locator(".upcoming-row .upcoming-line").count(),1);
 assert.equal(await frame.locator(".upcoming-row strong").textContent(),"School activity");
 await frame.locator(".upcoming-row").click();
 assert.equal(await frame.locator("#week-row .is-selected").getAttribute("data-date"),"2026-12-21");
 const tomorrowText=await frame.locator("#agenda-list").textContent();
 assert.ok(tomorrowText.includes("School activity")&&tomorrowText.includes("My task tomorrow"));
 await frame.locator('[data-action="toggle-plan"]').click();
 assert.deepEqual(await page.evaluate(()=>roomActions.at(-1)),{room:"calendar",opts:{date:"2026-12-21",expand:true,create:true}});
 await frame.locator('[data-action="today"]').click();
 assert.equal(await frame.locator("#week-row .is-selected").getAttribute("data-date"),"2026-12-20");
 assert.ok((await page.evaluate(()=>weekRequests.length))<=1,"covered Today must not duplicate calendar reads");

 // Archived presence lifecycle, real notes, kitchen shortcuts and family tasks.
 await frame.locator(".family-card[data-aura-paused]").waitFor({state:"attached"});
 assert.equal(await frame.locator("html").evaluate(e=>typeof e.ownerDocument.defaultView.jnPresenceLifecycle?.status),"function");
 assert.equal(await frame.locator(".meal-orbit strong").textContent(),"6:30");
 assert.equal(await frame.locator(".meal-orbit small").textContent(),"PM");
 assert.equal(await frame.locator(".jn-v6-kitchen-actions .jn-v6-kitchen-action").count(),3);
 assert.equal(await frame.locator(".jn-v6-kitchen-actions [aria-disabled=true]").count(),2);
 await frame.locator(".jn-v6-note").getByText("A genuine family note").waitFor({state:"visible"});
 assert.equal(await frame.locator(".jn-v6-note").count(),1);
 assert.equal(await frame.locator(".jn-v717-tasks .jn-task-row").count(),0);
 await page.evaluate(()=>window.JoyfulnestApprovedHome.receiveRooms(window.currentJoyfulnestUser,[...window.fixtureEvents,{id:"family-task-event",date:window.fixtureTomorrow,title:"Water plants",type:"task",visibility:"family"},{id:"private-task-event",date:window.fixtureTomorrow,title:"Hidden private task",type:"task",visibility:"private",createdBy:"fixture-user"}],[{kind:"meal",dueDate:window.fixtureDate,title:"Family dinner"}],window.fixtureTasks,window.fixtureRange,window.fixtureMembers));
 await frame.locator(".jn-v717-tasks .jn-task-row").getByText("Water plants").waitFor({state:"visible"});
 assert.equal(await frame.locator(".jn-v717-tasks .jn-task-row").count(),1);
 await frame.locator('[data-approved-action="shopping"]').click();
 assert.deepEqual(await page.evaluate(()=>roomActions.at(-1)),{room:"kitchen",opts:{section:"grocery"}});
 await frame.locator('[data-approved-action="family-tasks"]').click();
 assert.deepEqual(await page.evaluate(()=>roomActions.at(-1)),{room:"calendar",opts:{filter:"task"}});
 await frame.locator('[data-approved-action="note-create"]').press("Enter");
 assert.equal(await page.evaluate(()=>actions.at(-1)),"homeAddNote");
 await page.evaluate(()=>actions.length=0);

 // Restore the original motion row, chevrons, indicators and real layer effects.
 assert.equal(await frame.locator("html").getAttribute("data-motion"),"normal");
 assert.equal(await frame.locator("#memory-indicators .memory-indicator").count(),2);
 assert.equal(await frame.locator('[data-action="memory-prev"] svg path').getAttribute("d"),"M15 5L8 12L15 19");
 assert.equal(await frame.locator('[data-action="memory-next"] svg path').getAttribute("d"),"M9 5L16 12L9 19");
 await frame.locator(".profile-button").click();
 assert.equal(await frame.locator(".profile-button").getAttribute("aria-expanded"),"true");
 await frame.locator('#profile-popover button[data-motion="cinematic"]').click();
 assert.equal(await frame.locator("html").getAttribute("data-motion"),"cinematic");
 assert.equal(await frame.locator('#profile-popover button[data-motion="cinematic"]').getAttribute("aria-pressed"),"true");
 assert.equal(await page.evaluate(()=>localStorage.getItem("joyfulnest-motion")),"cinematic");
 await frame.locator(".profile-button").click();
 await frame.locator('#memory [data-action="memory-next"]').click();
 await frame.locator('.jn-memory-layer[style*="fixture-second"][style*="opacity: 1"]').waitFor({state:"attached"});
 assert.equal(await frame.locator('.memory-indicator.is-active').getAttribute("data-memory-index"),"1");
 const animated=frame.locator('.jn-memory-layer[style*="fixture-second"][style*="opacity: 1"]');
 assert.equal(await animated.evaluate(e=>getComputedStyle(e).animationName),"jnSlowMemoryZoom");
 assert.equal(await frame.locator("#memory-title .jn-memory-lens").textContent(),"Together again");
 assert.equal(await frame.locator(".memory-credit").textContent(),"");
 await page.emulateMedia({reducedMotion:"reduce"});
 assert.equal(await animated.evaluate(e=>getComputedStyle(e).animationName),"none");
 assert.equal(await frame.locator("#week-row .jn-today").evaluate(e=>getComputedStyle(e,"::before").animationName),"none");
 assert.equal(await frame.locator(".family-card").getAttribute("data-aura-paused"),"true");
 await frame.locator('[data-action="memory-prev"]').click();
 await frame.locator('.memory-indicator.is-active[data-memory-index="0"]').waitFor({state:"attached"});
 await frame.locator(".memory-credit").getByText("Shared by Morgan").waitFor({state:"visible"});
 await page.emulateMedia({reducedMotion:"no-preference"});
 await frame.locator(".profile-button").click();
 await frame.locator('#profile-popover button[data-motion="normal"]').click();
 assert.equal(await frame.locator("html").getAttribute("data-motion"),"normal");
 assert.equal(await page.evaluate(()=>localStorage.getItem("joyfulnest-motion")),"normal");
 await frame.locator('#profile-popover button[data-motion="cinematic"]').click();
 await frame.locator(".profile-button").click();

 // Smart Memory Frame V2: distinct albums, accurate uploader, no fallback count.
 await page.evaluate(()=>{
  window.frameAlbumActions=[];window.showMemories=opts=>frameAlbumActions.push(opts);
  window.JoyfulnestApprovedHome.receiveHome(window.currentJoyfulnestUser,{
   featured:{id:"fixture-album",name:"Together again",coverId:"photo-fixture",count:8},
   activity:[],
   memoryFrame:{version:2,day:window.fixtureDate,slides:[
    {id:"v2-a",albumId:"a",albumName:"First trip",photoDate:"2020-12-20",caption:"Real family trip",contributorId:"fixture-user",contributorName:"Alex",reason:"on_this_day"},
    {id:"v2-b",albumId:"b",albumName:"Another trip",photoDate:"2021-12-20",contributorId:"morgan",contributorName:"Morgan",reason:"rediscover"},
    {id:"v2-c",albumId:"c",albumName:"Quiet afternoon",reason:"rediscover"}
   ]}
  });
 });
 await frame.locator("#memory-indicators .memory-indicator").nth(2).waitFor({state:"attached"});
 await frame.locator("#memory-indicators .memory-indicator").nth(0).click();
 await frame.locator(".jn-memory-layer[style*='v2-a'][style*='opacity: 1']").waitFor({state:"attached"});
 assert.equal(await frame.locator("#memory-title").textContent(),"First trip");
 assert.equal(await frame.locator(".memory-credit").getByText("Shared by Alex").textContent(),"Shared by Alex");
 assert.equal(await frame.locator(".memory-credit .jn-avatar-crop img").count(),1);
 await frame.locator(".memory-topline button").click();
 assert.deepEqual(await page.evaluate(()=>frameAlbumActions.at(-1)),{albumId:"a"});
 await frame.locator("#memory-indicators .memory-indicator").nth(1).click();
 await frame.locator(".jn-memory-layer[style*='v2-b'][style*='opacity: 1']").waitFor({state:"attached"});
 assert.equal(await frame.locator("#memory-title").textContent(),"Another trip");
 assert.equal(await frame.locator(".memory-credit").textContent(),"MShared by Morgan");
 await frame.locator(".memory-topline button").click();
 assert.deepEqual(await page.evaluate(()=>frameAlbumActions.at(-1)),{albumId:"b"});
 await frame.locator("#memory-indicators .memory-indicator").nth(2).click();
 await frame.locator(".jn-memory-layer[style*='v2-c'][style*='opacity: 1']").waitFor({state:"attached"});
 assert.equal(await frame.locator(".memory-credit").textContent(),"");
 await frame.locator(".jn-v702-memories").click();assert.equal(await page.evaluate(()=>actions.length),1);
 await frame.locator("#jn-language-toggle").click();await frame.locator("html[lang=my]").waitFor({state:"attached"});
 // The archived mixed-language view retains Marcellus on English room titles.
 const latinFont=await frame.locator(".jn-v702-living .jn-v719-copy strong").evaluate(e=>getComputedStyle(e).fontFamily);
 assert.ok(latinFont.includes("JN Marcellus")&&!latinFont.startsWith('"JN Pauklay"'),"Approved English heading font in MM view: "+latinFont);
 const myFont=await frame.locator(".jn-greeting-hello").evaluate(e=>getComputedStyle(e).fontFamily);
 assert.ok(myFont.includes("JN Pauklay"),"Approved Myanmar greeting font: "+myFont);
 if(process.env.JN_V8_UAT_SCREENSHOTS){const dir=process.env.JN_V8_UAT_SCREENSHOTS;fs.mkdirSync(dir,{recursive:true});await page.evaluate(async()=>{await document.querySelector("#jn-approved-home").contentDocument.fonts.ready});await page.screenshot({path:path.join(dir,"approved-direct-my-dark.png")})}
 await frame.locator("#jn-theme-toggle").click();await frame.locator("html[data-theme=daylight]").waitFor({state:"attached"});
 if(process.env.JN_V8_UAT_SCREENSHOTS){const dir=process.env.JN_V8_UAT_SCREENSHOTS;await page.screenshot({path:path.join(dir,"approved-direct-my-light.png")})}
 for(const width of [1200,1440]){
  await page.setViewportSize({width,height:1000});
  const layout=await frame.locator("html").evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,tiles:[...e.querySelectorAll(".jn-v702-tile:not([hidden])")].map(t=>t.getBoundingClientRect().width)}));
  assert.ok(layout.scroll<=layout.width+2&&layout.tiles.length===8&&layout.tiles.every(w=>w>0),"Approved Bento bounds: "+JSON.stringify(layout));
 }
 await frame.locator(".profile-button").click();await frame.locator('[data-approved-action="logout"]').click();assert.equal(await page.evaluate(()=>actions.at(-1)),"logoutButton");
 await page.setViewportSize({width:390,height:850});await host.waitFor({state:"detached"});
 await page.setViewportSize({width:1440,height:1000});await host.waitFor({state:"visible"});
 await frame.locator("html[data-motion=cinematic]").waitFor({state:"attached"});
 await page.evaluate(()=>{window.currentJoyfulnestUser.role="guest";window.dispatchEvent(new Event("jn-session-change"))});await host.waitFor({state:"detached"});
 assert.deepEqual(errors,[]);console.log("PASS approved source, smart frame V2 per-photo title, credit and album routing, right rail/presence lifecycle, real meal time/notes/calendar tasks, grocery and note actions, two-line gold memory title, real metadata and slide credit, 360 greetings, celestial labels, Today aura/lunar calendar, real agenda/tasks, upcoming calendar, motion modes, saved preference, chevrons, indicators, reduced motion, real control bridge, theme/language, responsive restoration, private event filtering, guest isolation (offline fixture)");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
