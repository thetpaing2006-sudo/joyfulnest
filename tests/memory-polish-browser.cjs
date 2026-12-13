const { chromium }=require("playwright"),fs=require("node:fs"),assert=require("node:assert/strict");
(async()=>{const browser=await chromium.launch({args:["--no-sandbox"]});try{
 const source=fs.readFileSync("index.html","utf8"),app=fs.readFileSync("app.js","utf8");
 assert.ok(app.includes('gridAutoRows:"1fr"'));assert.ok(app.includes('getElementById("albumDetailAddMedia")'));
 for(const width of [360,1280])for(const lang of ["my","en"]){
 const page=await browser.newPage({viewport:{width,height:900}});
 await page.route("**/*",r=>r.abort());
 await page.setContent(source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<link\b[^>]*>/gi,""));
 for(const path of ["styles.css","assets/css/family-space-home.css","assets/css/archive-story.css","assets/css/mobile-viewport.css","assets/css/portal-shared-controls.css"])await page.addStyleTag({content:fs.readFileSync(path,"utf8")});
 await page.evaluate(lang=>{document.body.classList.remove("app-auth-pending");document.getElementById("appStartup").hidden=true;document.documentElement.lang=lang;document.documentElement.dataset.theme="dark";document.getElementById("publicContent").hidden=true;document.getElementById("memoriesPage").hidden=false;document.body.append(document.getElementById("memoryUploadNote"));document.getElementById("memoryUploadNote").hidden=false;document.querySelectorAll("[data-jn-en]").forEach(e=>e.textContent=lang==="my"?e.dataset.jnMy:e.dataset.jnEn);document.getElementById("memorySelectedPreview").innerHTML='<div class="memory-selected-item"><div style="aspect-ratio:1"></div><small>1 MB</small><button class="memory-draft-info">Info</button></div><button class="memory-draft-add">+</button>';},lang);
 assert.equal(await page.locator("#memoryComposerTitle").textContent(),lang==="my"?"အမှတ်တရ ထည့်ရန်":"Add memory");
 const size=await page.locator("#memorySelectedPreview>*").evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));assert.ok(size[0]>0&&Math.abs(size[0]-size[1])<2,JSON.stringify(size));
 assert.equal(await page.locator("#albumDetailAddMedia").evaluate(e=>e.closest("#memoryAlbumPhotoGrid")===null),true);
 await page.evaluate(()=>{const g=document.getElementById("memorySelectedPreview"),tile=g.firstElementChild;for(let i=0;i<5;i++)g.insertBefore(tile.cloneNode(true),g.lastElementChild);const d=g.closest(".memory-composer-dialog");d.scrollTop=d.scrollHeight;});
 const bounds=await page.evaluate(()=>{const g=document.getElementById("memorySelectedPreview"),a=g.lastElementChild.getBoundingClientRect(),f=document.querySelector("#memoryUploadNote .memory-composer-footer").getBoundingClientRect(),d=g.closest(".memory-composer-dialog");return {addBottom:a.bottom,footerTop:f.top,footerBottom:f.bottom,dialogBottom:d.getBoundingClientRect().bottom,overflow:getComputedStyle(g).overflowY};});assert.ok(bounds.addBottom<=bounds.footerTop+1&&bounds.footerBottom<=bounds.dialogBottom+1&&bounds.overflow==="visible",JSON.stringify(bounds));
 await page.close();
 }
 console.log("Memory composer localization and equal-height fixtures passed");
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
