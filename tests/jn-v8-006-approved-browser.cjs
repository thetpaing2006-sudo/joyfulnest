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
 $("familyHomeMembers").innerHTML='<div class="family-home-member" data-active="true"><button class="jn-member-avatar-trigger" aria-label="Alex">A</button><span>Alex</span><small>Me</small></div><div class="family-home-member"><button class="jn-member-avatar-trigger" aria-label="Morgan">M</button><span>Morgan</span><small>Adult</small></div>';
 $("familyHomeFeatureArt").innerHTML='<img alt="" src="/api/memories/photo-fixture/thumbnail">';
 $("familyHomeFinance").hidden=false;
 window.actions=[];
 for(const b of document.querySelectorAll("#familyHomeRooms button,#familyHomeFeatureOpen,#openMyProfile,#openFamilySettings,#logoutButton"))b.onclick=()=>actions.push(b.id||b.dataset.roomOpen||b.className);
 for(const b of document.querySelectorAll("#jnHomeHeaderGroup [data-language]"))b.onclick=()=>{document.documentElement.lang=b.dataset.language};
 window.JoyfulnestGuestTheme=mode=>{localStorage.setItem("joyfulnest-theme",mode);document.documentElement.dataset.theme=mode==="dark"?"dark":"light"};
 const today=new Date(),date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
 window.fixtureDate=date;
 window.JoyfulnestAPI={listFamilyHubPosts:async()=>[{id:"fixture-post",authorName:"Morgan",body:"A family moment",createdAt:date,memoryType:"image",memoryId:"fixture-photo"}],request:async()=>({events:[]})};
 `;
 const payload=`
 window.JoyfulnestApprovedHome.receiveHome(window.currentJoyfulnestUser,{featured:{id:"fixture-album",name:"Together again",coverId:"photo-fixture",coverPhotoIds:["photo-fixture","fixture-second"],count:2,aboutNotes:"Family album"},activity:[{id:"fixture-post",kind:"post",contributorName:"Morgan",text:"A family moment",createdAt:window.fixtureDate}]});
 window.JoyfulnestApprovedHome.receiveRooms(window.currentJoyfulnestUser,[{id:"fixture-event",date:window.fixtureDate,title:"Family dinner",visibility:"family",time:"18:30"},{id:"private-event",date:window.fixtureDate,title:"Own task",visibility:"private",createdBy:"another-user"}],[{kind:"meal",dueDate:window.fixtureDate,title:"Family meal"}]);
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
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:"block"});
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await context.route("**/*",r=>{
  const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();
  if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:fixture()});
  const p=u.pathname.startsWith("/api/")?path.join(root,"assets/v8/rooms/memories.webp"):path.resolve(root,"."+u.pathname);
  if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile())return r.abort();
  return r.fulfill({contentType:({".css":"text/css",".html":"text/html",".js":"application/javascript",".png":"image/png",".webp":"image/webp",".ttf":"font/ttf",".svg":"image/svg+xml"})[path.extname(p)]||"application/octet-stream",body:fs.readFileSync(p)});
 });
 await page.goto(origin+"/?jnv8=2");
 const host=page.locator("#jn-approved-home");await host.waitFor({state:"visible"});
 const frame=page.frameLocator("#jn-approved-home");
 await frame.locator("body:not([data-awaiting-session])").waitFor();
 assert.equal(await frame.locator(".jn-v702-tile:visible").count(),8);
 assert.equal(await frame.locator("#memory-title").textContent(),"Together again");
 assert.equal(await frame.locator(".member-list .member-row").count(),2);
 assert.equal(await frame.locator("#agenda-list").textContent().then(t=>t.includes("Own task")),false,"Other-member private event must not leak");
 assert.equal(await frame.locator("html").getAttribute("data-theme"),"night");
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
 await page.emulateMedia({reducedMotion:"reduce"});
 assert.equal(await animated.evaluate(e=>getComputedStyle(e).animationName),"none");
 await frame.locator('[data-action="memory-prev"]').click();
 await frame.locator('.memory-indicator.is-active[data-memory-index="0"]').waitFor({state:"attached"});
 await page.emulateMedia({reducedMotion:"no-preference"});
 await frame.locator(".profile-button").click();
 await frame.locator('#profile-popover button[data-motion="normal"]').click();
 assert.equal(await frame.locator("html").getAttribute("data-motion"),"normal");
 assert.equal(await page.evaluate(()=>localStorage.getItem("joyfulnest-motion")),"normal");
 await frame.locator('#profile-popover button[data-motion="cinematic"]').click();
 await frame.locator(".profile-button").click();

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
 assert.deepEqual(errors,[]);console.log("PASS approved source, motion modes, saved preference, chevrons, indicators, reduced motion, real control bridge, theme/language, responsive restoration, private event filtering, guest isolation (offline fixture)");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
