/* Offline route/layout contract with synthetic data. No authenticated or production requests. */
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,".."),origin="http://127.0.0.1:8788";
const read=f=>fs.readFileSync(path.join(root,f),"utf8");
const setup=`
const $=id=>document.getElementById(id);
document.body.classList.remove("app-auth-pending");
document.documentElement.lang="en";document.documentElement.dataset.theme="dark";
for(const id of ["appStartup","publicContent","loginPage","dashboard","memoriesPage","familyFinancePage","familyRoomPage"])if($(id))$(id).hidden=true;
$("familyHubPage").hidden=false;
window.currentJoyfulnestUser={id:"fixture-u",familyId:"fixture-family",role:"owner",familyName:"Fixture Family"};
window.originalColumn=document.querySelector(".hub-feed-column");
window.originalFeed=$("hubFeed");window.originalDraft=$("hubPostDraft");
window.originalFeed.textContent="Authorized fixture post";
if(new URLSearchParams(location.search).get("jnphotos")==="1"){
 const editor=$("hubComposeEditor");
 const note=document.createElement("p");note.className="jn8-fixture-note";note.textContent="Offline photo preview — publishing and saving are disabled.";editor.append(note);
 document.querySelector(".hub-submit-post").disabled=true;
 const label=document.createElement("label"),check=document.createElement("input");check.type="checkbox";check.setAttribute("role","switch");label.className="jn8-memory-toggle";label.append(check," Save to Memories (preview only)");
 const album=document.createElement("select");album.hidden=true;album.setAttribute("aria-label","Memory album");for(const name of ["Select album", "Fixture Family Album", "Create new album"]){const option=document.createElement("option");option.textContent=name;album.append(option)}
 const title=document.createElement("input");title.placeholder="New album name";title.setAttribute("aria-label","New album name");title.hidden=true;
 check.onchange=()=>{album.hidden=!check.checked;title.hidden=!check.checked||album.selectedIndex!==2};album.onchange=()=>{title.hidden=!check.checked||album.selectedIndex!==2};
 const memories=document.createElement("div");memories.className="jn8-memory-options";memories.hidden=true;memories.append(label,album,title);editor.querySelector(".hub-compose-editor-actions").before(memories);
 const sync=()=>{const has=!!window.JNHubPhotos?.has();memories.hidden=!has;if(!has){check.checked=false;album.selectedIndex=0;title.value="";check.onchange();}};
 new MutationObserver(sync).observe(editor,{childList:true,subtree:true});
 window.updateHubPostButton=()=>{document.querySelector(".hub-submit-post").disabled=true};
 const originalFetch=window.fetch.bind(window);window.fetch=(url,opts)=>{if(String(url)==="/api/family/hub/device/capability")return Promise.resolve(new Response(JSON.stringify({enabled:true}),{headers:{"Content-Type":"application/json"}}));if(String(url).startsWith("/api/"))return Promise.reject(Error("Offline fixture: API blocked"));return originalFetch(url,opts)};
}
// Fixture does not load app.js: mirror its language contract without API calls.
const fixtureCopy={hubComposerHint:["Share something with your family.","မိသားစုနဲ့ မျှဝေချင်တဲ့ အကြောင်းအရာလေး ရှိပါသလား။"],hubAddPost:["Add Post","ပို့စ်တင်ရန်"],hubPostPlaceholder:["Share a moment with your family…","မိသားစုနဲ့ မျှဝေချင်တာလေး ရေးပါ..."],hubPostPreviewNote:["Offline preview — publishing is disabled.","အော့ဖ်လိုင်း အစမ်းကြည့်ရှုမှု — မျှဝေ၍မရပါ။"],hubCancel:["Cancel","မလုပ်တော့ပါ"],hubPost:["Post","မျှဝေရန်"],hubLatest:["Latest moments","နောက်ဆုံး အမှတ်တရများ"]};
function fixtureLanguage(){const my=document.documentElement.lang==="my",t=(en,mm)=>my?mm:en;const page=$("familyHubPage");for(const el of page.querySelectorAll("[data-jn-en]"))el.textContent=t(el.dataset.jnEn,el.dataset.jnMy);for(const el of page.querySelectorAll("[data-i18n],[data-i18n-placeholder]")){const pair=fixtureCopy[el.dataset.i18n||el.dataset.i18nPlaceholder];if(pair){if(el.dataset.i18nPlaceholder)el.placeholder=t(...pair);else el.textContent=t(...pair);}}$("hubComposerName").textContent=t("Share a moment","အမှတ်တရမျှဝေပါ");const label=page.querySelector(".jn8-memory-toggle");if(label){label.lastChild.nodeValue=t(" Save to Memories (preview only)"," အမှတ်တရအဖြစ် သိမ်းရန် (အစမ်းသာ)");const box=label.parentElement,album=box.querySelector("select"),title=box.querySelector("input:not([type=checkbox])");album.options[0].textContent=t("Select album","အယ်လ်ဘမ်ရွေးရန်");album.options[2].textContent=t("Create new album","အယ်လ်ဘမ်အသစ်ဖန်တီးရန်");album.setAttribute("aria-label",t("Memory album","အမှတ်တရအယ်လ်ဘမ်"));title.placeholder=t("New album name","အယ်လ်ဘမ်အသစ် အမည်");title.setAttribute("aria-label",title.placeholder);const note=page.querySelector(".jn8-fixture-note");if(note)note.textContent=t("Offline photo preview — publishing and saving are disabled.","အော့ဖ်လိုင်း ဓာတ်ပုံအစမ်း — မျှဝေခြင်းနှင့် သိမ်းဆည်းခြင်း မရနိုင်ပါ။");}}
new MutationObserver(fixtureLanguage).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});fixtureLanguage();
for(const b of document.querySelectorAll("[data-language]"))b.addEventListener("click",()=>{document.documentElement.lang=b.dataset.language;});
window.clicks=0;$("openPostComposer").onclick=()=>{$("hubComposeEditor").hidden=false;window.clicks++;if(new URLSearchParams(location.search).get("jnphotos")==="1")window.JNHubPhotos?.refresh()};
$("backToDashboard").onclick=()=>{$("familyHubPage").hidden=true;$("dashboard").hidden=false};
`;
function fixture(photos=false){
 return read("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link\b[^>]*(?:https?:|\/\/)[^>]*>/gi,"").replace("</body>","<script>"+setup+"</script><script>"+read("assets/js/v8-approved-living-room.js").replace('new URL(document.currentScript.src)','new URL("/assets/js/v8-approved-living-room.js",location.origin)')+"</script>"+(photos?'<script src="/assets/js/v8/v726-photo.js"></script><script type="module" src="/assets/js/v8/hub-device-ui.mjs"></script>':'')+"</body>");
}
const types={".css":"text/css",".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".png":"image/png",".webp":"image/webp",".ttf":"font/ttf",".svg":"image/svg+xml"};
function response(u){
 if(u.pathname==="/")return {contentType:"text/html",body:fixture(u.searchParams.get("jnphotos")==="1")};
 const filename=path.resolve(root,"."+u.pathname);
 if(!filename.startsWith(root+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile())return null;
 return {contentType:types[path.extname(filename)]||"application/octet-stream",body:fs.readFileSync(filename)};
}
if(process.argv[2]==="--serve"){
 require("node:http").createServer((req,res)=>{
  const u=new URL(req.url,origin),r=response(u);if(!r){res.statusCode=404;res.end();return}
  res.setHeader("Content-Type",r.contentType);res.end(r.body);
 }).listen(8788,"127.0.0.1",()=>console.log("Offline layout fixture: "+origin+"/?jnv8=2&jnliving=1"));return;
}
(async()=>{
 const {chromium}=require("playwright");
 const browser=await chromium.launch({channel:"chrome",headless:true,args:["--no-sandbox"]});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:"block"});
  const page=await context.newPage(),errors=[],api=[];
  page.on("pageerror",e=>errors.push(e.message));
  await context.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(u.pathname.startsWith("/api/")){api.push(u.pathname);return r.abort()}const data=response(u);return data?r.fulfill(data):r.abort()});
  const pilot=origin+"/?jnv8=2&jnliving=1";
  await page.goto(pilot);
  await page.locator("#familyHubPage[data-jn-approved-living]").waitFor();
  assert.equal(await page.locator("#jn-approved-living-room #feed-title").textContent(),"Living Room");
  assert.equal(await page.locator("#jn-approved-living-room .jn721-family").textContent(),"Fixture Family");
  const geometry=await page.evaluate(()=>{
   const s=document.getElementById("jn-approved-living-room").shadowRoot;
   const a=s.querySelector(".jn721-stream").getBoundingClientRect(),b=s.querySelector(".jn721-context").getBoundingClientRect();
   return {width:s.querySelector("#feed").getBoundingClientRect().width,right:b.width,gap:b.left-a.right,same:document.getElementById("hubFeed")===window.originalFeed&&document.getElementById("hubPostDraft")===window.originalDraft};
  });
  assert(geometry.width<=1101&&geometry.right>=279&&geometry.right<=281&&geometry.gap>=23&&geometry.gap<=25&&geometry.same,JSON.stringify(geometry));
  await page.locator("#openPostComposer").click();assert.equal(await page.evaluate(()=>window.clicks),1);
  await page.locator("#hubPostDraft").fill("Native draft");
  await page.evaluate(()=>{document.documentElement.lang="my";document.documentElement.dataset.theme="light"});
  await page.waitForFunction(()=>document.querySelector("#jn-approved-living-room").shadowRoot.querySelector("#feed-title").textContent==="ဧည့်ခန်း");
  assert.equal(await page.locator("#jn-approved-living-room").getAttribute("data-theme"),"light");
  await page.setViewportSize({width:390,height:844});
  await page.locator("#jn-approved-living-room").waitFor({state:"detached"});
  assert.equal(await page.evaluate(()=>document.querySelector(".hub-layout>.hub-feed-column")===window.originalColumn&&document.getElementById("hubPostDraft").value==="Native draft"),true);
  await page.setViewportSize({width:1440,height:1000});
  await page.locator("#familyHubPage[data-jn-approved-living]").waitFor();
  await page.locator("#jn-approved-living-room #jn-context-back").click();
  await page.locator("#jn-approved-living-room").waitFor({state:"detached"});
  assert.equal(await page.locator("#dashboard").isVisible(),true);
  await page.evaluate(()=>{document.getElementById("dashboard").hidden=true;document.getElementById("familyHubPage").hidden=false});
  await page.locator("#familyHubPage[data-jn-approved-living]").waitFor();
  await page.evaluate(()=>{window.currentJoyfulnestUser={id:"fixture-g",familyId:"other",role:"guest"};window.dispatchEvent(new Event("jn-session-change"))});
  await page.locator("#jn-approved-living-room").waitFor({state:"detached"});
  assert.equal(await page.locator("#familyHubPage[data-jn-approved-living]").count(),0);
  await page.goto(origin+"/?jnv8=2");
  assert.equal(await page.locator("#jn-approved-living-room").count(),0);
  assert.deepEqual(api,[]);assert.deepEqual(errors,[]);
  console.log("PASS approved layout geometry, real native DOM identity, composer click, draft preservation, Myanmar/Light, mobile fallback, native back, guest fallback, opt-in gate, zero API requests");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
