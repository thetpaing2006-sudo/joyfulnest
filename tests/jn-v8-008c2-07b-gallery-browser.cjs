/* Offline Chromium fixture: only the shared gallery module is loaded. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:8789',base='/api/family/hub/device',root=path.resolve(__dirname,'..');
const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1200,height:1000}}),errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 let mode='success',release;
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin)return r.abort();
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en"><body><main id="room"><div id="legacy"><p>Legacy content</p></div></main><script type="module">
   import {mountSharedAlbumGallery as mount} from '/assets/js/v8/hub-shared-gallery.mjs';
   window.currentJoyfulnestUser={id:'u',familyId:'f',role:'owner'};
   window.openAlbum=(id='album',guest=false)=>mount({anchor:document.getElementById('legacy'),albumId:id,isActive:()=>!document.getElementById('room').hidden,guest});
   window.ready=true;</script></body></html>`});
  if(u.pathname==='/assets/js/v8/hub-shared-gallery.mjs')return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,u.pathname.slice(1)))});
  if(u.pathname===base+'/album'){
   requests.push(u.pathname+u.search);
   if(mode==='denied')return r.fulfill({status:404,body:'{}'});
   if(mode==='failure')return r.fulfill({status:503,body:'{}'});
   if(mode==='slow'){await new Promise(resolve=>release=resolve);try{return await r.fulfill({json:{photos:[{photoId:'stale',caption:'Stale private photo'}],hasMore:false}})}catch{return;}}
   if(u.searchParams.get('offset')==='0')return r.fulfill({json:{photos:[{photoId:'p1',caption:'<literal> caption'}],hasMore:true}});
   return r.fulfill({json:{photos:[{photoId:'p2',caption:'Second'}],hasMore:false}});
  }
  if(u.pathname===base+'/album-media'){requests.push(u.pathname+u.search);return r.fulfill({contentType:'image/webp',body:webp});}
  return r.abort();
 });
 const wait=()=>page.waitForFunction(()=>window.ready);
 await page.goto(origin);await wait();await page.evaluate(()=>openAlbum());assert.equal(requests.length,0);
 await page.goto(origin+'/?jngallery=1');await wait();await page.evaluate(()=>openAlbum());
 await page.getByText('<literal> caption',{exact:true}).waitFor();
 await page.locator('.jn-shared-album-gallery img').first().waitFor({state:'visible'});
 assert.equal(await page.locator('#legacy').textContent(),'Legacy content');
 assert.equal(await page.locator('.jn-shared-album-gallery img').first().getAttribute('src').then(x=>x.startsWith('blob:')),true);
 await page.getByRole('button',{name:'<literal> caption',exact:true}).click();
 await page.locator('dialog[open]').waitFor();await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByRole('button',{name:'Load more'}).click();await page.getByText('Second',{exact:true}).waitFor();
 await page.evaluate(()=>document.documentElement.lang='my');await page.getByText('မိသားစုဆုံစည်းရာမှ ဓာတ်ပုံများ',{exact:true}).waitFor();
 assert.equal(await page.locator('.jn-shared-album-gallery img').count(),2);
 // Session change tears down rendered pictures and modal immediately.
 await page.evaluate(()=>{window.currentJoyfulnestUser={id:'u2',familyId:'other',role:'guest'};window.dispatchEvent(new Event('jn-session-change'));});
 await page.locator('.jn-shared-album-gallery').waitFor({state:'detached'});
 mode='denied';await page.evaluate(()=>openAlbum('private',true));await page.waitForFunction(()=>!document.querySelector('.jn-shared-album-gallery'));
 mode='failure';await page.evaluate(()=>openAlbum('failed',true));await page.getByText('မျှဝေထားသော ပုံများ ရယူ၍မရပါ။').waitFor();
 mode='success';await page.getByRole('button',{name:'ပြန်ကြိုးစားရန်'}).click();await page.getByText('<literal> caption',{exact:true}).waitFor();
 assert.equal(await page.locator('.jn-shared-album-gallery .jn-guest-album-photo-grid').count(),1);
 await page.evaluate(()=>document.getElementById('room').hidden=true);await page.locator('.jn-shared-album-gallery').waitFor({state:'detached'});
 mode='slow';await page.evaluate(()=>{document.getElementById('room').hidden=false;openAlbum('slow',true)});
 for(let i=0;!release&&i<100;i++)await new Promise(r=>setTimeout(r,10));assert.ok(release);
 await page.evaluate(()=>{window.currentJoyfulnestUser={id:'new',familyId:'new',role:'owner'};window.dispatchEvent(new Event('jn-session-change'));});release();
 await page.locator('.jn-shared-album-gallery').waitFor({state:'detached'});
 assert.equal(await page.getByText('Stale private photo').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS pilot opt-in, legacy preservation, shared list/media, pagination, viewer, EN/MM, guest denial/retry, navigation and stale session isolation');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
