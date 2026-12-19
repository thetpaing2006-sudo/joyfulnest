const {chromium}=require('playwright');const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),origin='http://127.0.0.1:8779',webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8'),start=app.indexOf('document.getElementById("openPostComposer").addEventListener'),end=app.indexOf('document.getElementById("backToDashboard").addEventListener',start);
assert(start>=0&&end>start);const hooks=app.slice(start,end);
(async()=>{
 let browser;try{browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});}catch{try{browser=await chromium.launch({headless:true,args:['--no-sandbox']});}catch{browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});}}
 try{
 for(const [width,lang,dark] of [[390,'en',false],[539,'my',true],[1280,'en',false]]){
 const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
 let prepares=0,publishes=0,plain=0,capability=true;const errors=[];
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const fixture=`<!doctype html><html lang="${lang}"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/css/hub-device-ui.css"><style>body{margin:12px;font:16px sans-serif;background:${dark?'#202630':'#efebe1'};color:${dark?'#eee':'#25252a'}}#hubComposeEditor[hidden]{display:none}#hubPostDraft{width:95%}</style></head><body><button id="openPostComposer">Open</button><section id="hubComposeEditor" hidden><textarea id="hubPostDraft"></textarea><select id="hubPostAudience"><option value="family">Family</option><option value="guests">Guests</option></select><p id="hubPostStatus"></p><button id="cancelPostComposer">Cancel</button><button class="hub-submit-post">Post</button></section><section id="familyHubPage"><div id="hubFeed"></div></section><script>window.currentJoyfulnestUser={id:'u',familyId:'f',role:'owner'};let language=${JSON.stringify(lang)},hubVersion=0,hubTarget=null;function hubIdentity(){return 'fixture'};function hubSyncStatus(){};function mergeHubPosts(){};async function loadFamilyHubPosts(){const grid=window.JNHubPhotos.render({id:'p',body:'Family story',photos:[{photoId:'a',caption:'First photo',source:'device'},{photoId:'b',caption:'Second photo',source:'device'}]});document.querySelector('#hubFeed').replaceChildren(grid);};window.JoyfulnestAPI={createFamilyHubPost:async()=>{await fetch('/api/plain',{method:'POST'});return {}}};${hooks}</script><script src="/assets/js/v8/v726-photo.js"></script><script type="module" src="/assets/js/v8/hub-device-ui.mjs"></script></body></html>`;
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:fixture});
  if(u.pathname.endsWith('/capability'))return route.fulfill({json:{enabled:capability}});
  if(u.pathname.endsWith('/prepare')){prepares++;const body=route.request().postDataBuffer();assert.ok(body.includes(Buffer.from('image/webp')));assert.ok(body.includes(Buffer.from('First caption')));return route.fulfill({json:{batchId:'fixture-batch'}});}
  if(u.pathname.endsWith('/publish')){publishes++;assert.equal(route.request().postDataJSON().batchId,'fixture-batch');return route.fulfill({status:201,json:{postId:'p'}});}
  if(u.pathname.endsWith('/media'))return route.fulfill({contentType:'image/webp',body:webp});
  if(u.pathname==='/api/plain'){plain++;return route.fulfill({json:{}});}
  if(!/^\/assets\/(js\/v8\/[a-zA-Z0-9_.-]+|css\/hub-device-ui.css)$/.test(u.pathname))return route.abort();
  const file=path.join(root,u.pathname.slice(1));return route.fulfill({contentType:file.endsWith('.css')?'text/css':'application/javascript',body:fs.readFileSync(file)});
 });
 await page.goto(origin);await page.waitForFunction(()=>!!window.JNHubPhotos);await page.click('#openPostComposer');await page.locator('.jn8-photo-composer').waitFor({state:'visible'});
 await page.locator('.jn8-photo-composer input[type=file]').setInputFiles([{name:'one.webp',mimeType:'image/webp',buffer:webp},{name:'two.webp',mimeType:'image/webp',buffer:webp}]);
 await page.waitForFunction(()=>document.querySelectorAll('.jn8-photo-thumb img').length===2&&window.JNHubPhotos.ready());
 await page.locator('.jn8-photo-caption').first().fill('First caption');await page.locator('.jn8-photo-caption').nth(1).fill('Second caption');
 await page.click('.hub-submit-post');try{await page.locator('.jn8-photo-tile').first().waitFor({timeout:15000});}catch(e){console.error('Composer diagnostics',JSON.stringify({width,lang,prepares,publishes,plain,errors,status:await page.locator('#hubPostStatus').textContent()}));throw e;}
 assert.equal(prepares,1);assert.equal(publishes,1);assert.equal(plain,0);
 await page.locator('.jn8-photo-tile').first().click();await page.locator('.jn8-photo-gallery[open]').waitFor();assert.equal(await page.locator('.jn8-photo-view-caption').textContent(),'First photo');
 await page.locator('.jn8-gallery-next').click();assert.equal(await page.locator('.jn8-photo-view-caption').textContent(),'Second photo');assert.equal(await page.locator('.jn8-photo-counter').textContent(),'2 / 2');
 await page.locator('.jn8-gallery-prev').click();assert.equal(await page.locator('.jn8-photo-counter').textContent(),'1 / 2');await page.locator('.jn8-gallery-close').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 capability=false;await page.click('#openPostComposer');await page.waitForTimeout(150);assert.equal(await page.locator('.jn8-photo-composer').isVisible(),false);
 assert.deepEqual(errors,[]);console.log('PASS',width,lang,dark?'dark':'light','actual composer handlers and gallery (mock API)');
 await context.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
