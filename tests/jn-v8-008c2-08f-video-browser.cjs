// Mac/Chromium synthetic video playback fixture. No live Drive or private data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://photo-v2.fixture.test';
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const actual=app.slice(app.indexOf('const hubVideos=new Set();'),app.indexOf('function renderFamilyHubPosts('));
const bytes=fs.readFileSync(path.join(__dirname,'jn-v8-008c2-08f-synthetic-video.mp4'));
(async()=>{
 const {parseVideoRange}=await import('../worker/src/video-range.mjs');
 const browser=await chromium.launch({...(fs.existsSync('/usr/lib/chromium/chromium')?{executablePath:'/usr/lib/chromium/chromium'}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage(),requests=[],errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="en"><head><meta charset="UTF-8"></head><body><main id="familyHubPage"><div id="hubFeed"></div></main><script>
   window.currentJoyfulnestUser={id:'guest',familyId:'family',role:'guest'};
   const hubIdentity=()=>JSON.stringify([currentJoyfulnestUser.id,currentJoyfulnestUser.familyId,currentJoyfulnestUser.role]);
   const homeText=(en,my)=>document.documentElement.lang==='my'?my:en;
   ${actual}
   window.newVideo=()=>{const a=document.createElement('article');const v=createHubPostVideo({id:'fixture-post'},a);a.append(v);document.querySelector('#hubFeed').append(a);return v;};
   newVideo();
   </script></body></html>`});
   if(url.pathname!=='/api/family/hub/post-media'||url.searchParams.get('postId')!=='fixture-post')return route.abort();
   const value=req.headers().range??null,range=parseVideoRange(value);requests.push({path:url.pathname,range:value});
   const common={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'private, no-store'};
   if(range===false)return route.fulfill({status:416,headers:common});
   if(!range)return route.fulfill({status:200,headers:{...common,'Content-Length':String(bytes.length)},body:bytes});
   const start=range.start===null?Math.max(0,bytes.length-range.end):range.start,end=range.start===null?bytes.length-1:Math.min(bytes.length-1,range.end??bytes.length-1);
   if(start>end)return route.fulfill({status:416,headers:{...common,'Content-Range':'bytes */'+bytes.length}});
   return route.fulfill({status:206,headers:{...common,'Content-Length':String(end-start+1),'Content-Range':`bytes ${start}-${end}/${bytes.length}`},body:bytes.subarray(start,end+1)});
  });
  await page.goto(origin);
  assert.equal(await page.evaluate(()=>document.characterSet),'UTF-8','Fixture must decode the actual EN/MM app source as UTF-8');
  const initial=await page.locator('video').evaluate(v=>({controls:v.controls,preload:v.preload,inline:v.playsInline,src:v.getAttribute('src')}));
  assert.deepEqual(initial,{controls:true,preload:'none',inline:true,src:'/api/family/hub/post-media?postId=fixture-post'});
  await page.locator('video').evaluate(async v=>{v.muted=true;await v.play();});
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v.videoWidth===160&&v.currentTime>0;});
  await page.locator('video').evaluate(v=>{v.pause();v.currentTime=1.25;});
  await page.waitForFunction(()=>{const v=document.querySelector('video');return !v.seeking&&v.currentTime>1.1&&v.readyState>=2;});
  assert.ok(requests.length>0);assert.ok(requests.every(r=>r.path==='/api/family/hub/post-media'));
  await page.locator('video').first().evaluate(v=>v.dispatchEvent(new Event('error')));
  const englishStatus=page.locator('article').first().locator('.jn-hub-video-status');
  await englishStatus.waitFor({state:'visible'});
  assert.equal(await englishStatus.textContent(),'Video unavailable or unsupported on this device.');
  await page.evaluate(()=>{currentJoyfulnestUser={id:'new',familyId:'other',role:'guest'};dispatchEvent(new Event('jn-session-change'));});
  assert.equal(await page.locator('video').first().getAttribute('src'),null);
  await page.evaluate(()=>{document.documentElement.lang='my';newVideo().dispatchEvent(new Event('error'));});
  const myStatus=page.locator('article').last().locator('.jn-hub-video-status');
  await myStatus.waitFor({state:'visible'});
  assert.equal(await myStatus.textContent(),'ဤစက်တွင် ဗီဒီယိုဖွင့်၍ မရပါ။','Myanmar video error must be exact Unicode text');
  await page.getByText('ဤစက်တွင် ဗီဒီယိုဖွင့်၍ မရပါ။',{exact:true}).waitFor();
  await page.evaluate(()=>dispatchEvent(new Event('jn-session-expired')));
  assert.equal(await page.locator('video').last().getAttribute('src'),null);
  assert.deepEqual(errors,[]);
  console.log('PASS 08F offline Chromium: actual Living Room video element, synthetic H264 playback and seek, post-scoped media, session cleanup, EN/MM error');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
