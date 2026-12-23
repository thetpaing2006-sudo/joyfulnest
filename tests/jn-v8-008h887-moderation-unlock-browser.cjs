// 08H885 offline production-origin-shaped browser fixture. All requests intercepted.
// No real account, D1, Drive, R2 or production requests.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://joyfulnest.life';
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
const memoryUpload=app.slice(app.indexOf('async function uploadAlbumMedia('),app.indexOf('document.getElementById("uploadMemoryNow").addEventListener("click",()=>uploadAlbumMedia());'));
(async()=>{
 const {decodePhotoTransportWireV2}=await import('../assets/js/v8/photo-transport-wire-v2.mjs');
 const browser=await chromium.launch({...(fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({serviceWorkers:"block"}),errors=[],requests=[],uploads=[],records=new Map(),albumPhotos=new Set();
 page.on('pageerror',e=>errors.push(e.message));
 let lost=false,saveCalls=0,uiAllowed=false,writes=true,legacyBatch=0;
 await page.route('**/*',async r=>{
  const rq=r.request(),u=new URL(rq.url());
  if(u.origin!==origin)return r.abort();
  if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><html lang="en"><body>
   <div id="hubComposeEditor"><textarea id="hubPostDraft"></textarea></div><div id="feed"></div>
   <div id="memory"><select id="memoryAlbumSelect"><option value="Album" data-album-id="album">Album</option></select><input id="newMemoryAlbumName" hidden><button id="uploadMemoryNow">Upload</button><div><span id="memoryUploadStatus"></span></div></div>
   <div id="legacy">Legacy gallery</div><div id="approvedMemoryGallery"></div>
   <script>window.JN_PHOTO_V2_UI_FIXTURE=true;/* must NOT activate the production uploader */window.currentJoyfulnestUser={id:'u',familyId:'f',role:'owner',name:'Owner'};
   window.JoyfulnestAPI={request:async()=>({albums:[{id:'album',name:'Album'}]})};
   let memoryDrafts=[],memoryComposerAlbum=null,memoryPhotoSession=null,activeMemoryAlbumId=null;
   const homeText=(en,my)=>document.documentElement.lang==='my'?my:en;
   function resetMemoryDrafts(){memoryDrafts=[];}function closeMemoryComposer(){}function settingsNotice(){}function openUploadedMemoryAlbum(){}
   const memoryFileMime=f=>f.type;
   window.legacyTransfers=[];
   async function createMemoryThumbnail(){return null;}async function createMemoryViewerImage(){return null;}
   async function createDriveUploadSession(file){window.legacyTransfers.push(file.type);return {sessionId:'legacy-session'};}
   async function uploadDirectToDrive(file,session,progress){progress(file.size);return 'legacy-drive-id';}
   async function finalizeDriveUpload(){}async function loadApprovedMemories(){}async function loadMemoryAlbums(){}
   window.setVideo=()=>{memoryDrafts=[{file:new File(['video'],'video.mp4',{type:'video/mp4'}),caption:'',story:''}];};
   ${memoryUpload}
   window.uploadMemory=()=>uploadAlbumMedia();window.drafts=()=>memoryDrafts;
   window.makePhoto=async(color='red')=>{const c=document.createElement('canvas');c.width=1200;c.height=800;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,c.width,c.height);return new File([await new Promise(r=>c.toBlob(r,'image/jpeg',.9))],'photo.jpg',{type:'image/jpeg'});};
   window.setDraft=async(color='blue')=>{memoryDrafts=[{file:await makePhoto(color),caption:'Memory caption',story:''}];};
   </script><script type="module">
    import '/assets/js/v8/hub-device-ui.mjs';import {mountSharedAlbumGallery} from '/assets/js/v8/hub-shared-gallery.mjs';
    window.mount=()=>mountSharedAlbumGallery({anchor:document.querySelector('#legacy'),albumId:'album',isActive:()=>true,v2Client:window.JNPhotoV2UI.client()});
    window.testReady=true;
   </script></body></html>`});
  if(u.pathname.startsWith('/assets/js/v8/')&&u.pathname.endsWith('.mjs'))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,u.pathname.slice(1)))});
  if(u.pathname==='/api/memories/upload-batch/complete'){legacyBatch++;return r.fulfill({json:{ok:true}});}
  if(!u.pathname.startsWith('/api/family/photo-v2/')){requests.push('unexpected:'+u.pathname);return r.fulfill({status:404,body:'{}'});}
  const action=u.pathname.split('/').pop();requests.push(action+u.search);
  if(action==='ui-capability')return uiAllowed?r.fulfill({json:{earlyAccess:true,productionReady:false,reads:true,livingUpload:writes,memoryUpload:writes&&u.searchParams.get('albumId')==='album',save:writes}}):r.fulfill({status:404,body:'{}'});
  if(action==='publish'){
   const {input,body}=await decodePhotoTransportWireV2(new Request(rq.url(),{method:'POST',headers:rq.headers(),body:rq.postDataBuffer()}),{publication:true});
   uploads.push({input,body});

   if(uploads.length>1){
    assert.notEqual(
     input.requestId,
     uploads[0].input.requestId
    );
   }

   if(uploads.length===1)
   return r.fulfill({
    status:422,
    json:{
     error:'Photo moderation review required.',
     code:'photo-moderation-rejected',
     photoIndex:1,
     reason:'graphic-violence',
     draftUnlockAllowed:true
    }
   });
   let record=records.get(input.requestId);
   if(!record){const photoIds=input.photos.map((_,i)=>'p'+records.size+'_'+i);record={input,photoIds,postId:input.destination==='living'?'post1':null};records.set(input.requestId,record);if(input.destination==='memory')for(const id of photoIds)albumPhotos.add(id);}
   if(lost){lost=false;return r.fulfill({status:503,json:{error:'response lost'}});}
   return r.fulfill({json:{published:true,earlyAccess:true,productionReady:false,batchId:'b'+records.size,postId:record.postId,photoIds:record.photoIds}});
  }
  if(action==='save'){saveCalls++;const data=JSON.parse(rq.postData());let added=0;for(const id of data.photoIds)if(!albumPhotos.has(id)){albumPhotos.add(id);added++;}return r.fulfill({json:{saved:true,earlyAccess:true,productionReady:false,added,reused:data.photoIds.length-added,photoIds:data.photoIds}});}
  const all=[...records.values()].flatMap(v=>v.photoIds.map((id,i)=>({id,p:v.input.photos[i],postId:v.postId,position:i})));
  if(action==='album'||action==='post')return r.fulfill({json:{earlyAccess:true,productionReady:false,hasMore:false,photos:all.filter(p=>action==='album'?albumPhotos.has(p.id):p.postId===u.searchParams.get('postId')).map(p=>({photoId:p.id,caption:p.p.caption,position:p.position,version:2}))}});
  if(action==='media'){const record=all.find(p=>p.id===u.searchParams.get('photoId'));const b=record?.p[u.searchParams.get('kind')];if(!b)return r.fulfill({status:404,body:'{}'});return r.fulfill({contentType:b.type,body:Buffer.from(await b.arrayBuffer())});}
  return r.abort();
 });
 await page.goto(origin);await page.waitForFunction(()=>window.testReady&&window.JNPhotoV2UI);
 await page.evaluate(()=>JNHubPhotos.refresh());assert.equal(await page.locator('.jn8-photo-composer').isHidden(),true);assert.equal(uploads.length,0);
 uiAllowed=true;
 await page.evaluate(async()=>{await JNHubPhotos.refresh();const f=await makePhoto();const dt=new DataTransfer();dt.items.add(f);const input=document.querySelector('.jn8-photo-composer input');input.files=dt.files;input.dispatchEvent(new Event('change'));});
 try{
  await page.waitForFunction(()=>JNHubPhotos.ready()||!!document.querySelector('.jn8-photo-draft button[aria-label="Retry photo"]'),null,{timeout:15000});
  assert.equal(await page.evaluate(()=>JNHubPhotos.ready()),true,'Living Room JPEG preparation failed');
 }catch(error){
  const detail=await page.evaluate(async()=>{
   const notice=document.querySelector('.jn8-photo-notice')?.textContent;
   try{const {prepareLocalPhoto}=await import('/assets/js/v8/photo-local-pipeline.mjs');const result=await prepareLocalPhoto(await makePhoto(),{allowMetadataReview:true,allowJpegFallback:true});return {notice,pipeline:'PASS',display:result.summary.display};}
   catch(e){
     // Synthetic sample only: report encoder compatibility without dumping the
     // profile bytes, real photos or other private information.
     const {inspectDisplayEncoderProfile}=await import('/assets/js/v8/photo-display-encoder-profile.mjs');
     const encode=async(size,mime,draw)=>{const c=document.createElement('canvas');c.width=size;c.height=size;const ctx=c.getContext('2d',{colorSpace:'srgb',alpha:false});draw(ctx);const blob=await new Promise(r=>c.toBlob(r,mime,.90));const b=new Uint8Array(await blob.arrayBuffer()),info=inspectDisplayEncoderProfile(b,mime);return {b,info,color:ctx.getContextAttributes?.().colorSpace,mime:blob.type};};
     const bitmap=await createImageBitmap(await makePhoto());
     const encoders={};
     try{for(const mime of ['image/webp','image/jpeg']){
      const a=await encode(320,mime,ctx=>ctx.drawImage(bitmap,0,0,320,320)),r=await encode(8,mime,ctx=>{ctx.fillStyle='#696969';ctx.fillRect(0,0,8,8);});
      const p=a.info?.profile,q=r.info?.profile;
      encoders[mime]={color:a.color,actualMime:a.mime,profileBytes:p?.length||0,referenceProfileBytes:q?.length||0,profileMatch:!!p&&!!q&&p.length===q.length&&p.every((v,i)=>v===q[i]),...(mime==='image/webp'?{extendedFlags:String.fromCharCode(...a.b.subarray(12,16))==='VP8X'?a.b[20]:null}:{})};
     }}finally{bitmap.close();}
     return {notice,code:e.code,message:e.message,encoders};
    }
  });
  console.error('PHOTO PREPARATION DIAGNOSTIC',detail);throw error;
 }
 // 7M.66E.4 dedicated moderation warning verification.
 await page.evaluate(async()=>{
  const dt=new DataTransfer();
  dt.items.add(await makePhoto('green'));
  dt.items.add(await makePhoto('blue'));
  const pick=document.querySelector('.jn8-photo-composer input[type=file]');
  pick.files=dt.files;
  pick.dispatchEvent(new Event('change',{bubbles:true}));
 });

 await page.waitForFunction(()=>{
  const thumbs=[...document.querySelectorAll('.jn8-photo-thumb')];
  return thumbs.length===3&&thumbs.every(x=>!x.disabled&&x.querySelector('img')?.naturalWidth>0);
 });

 const cards=page.locator('.jn8-photo-draft');
 assert.equal(await cards.count(),3);

 for(let i=0;i<3;i++){
  await page.locator('.jn8-photo-thumb').nth(i).click();
  await page.locator('dialog textarea').fill('Caption '+(i+1));
  await page.getByRole('button',{name:'Done',exact:true}).click();
 }

 const rejected=await page.evaluate(async()=>{
  try{
   await JNHubPhotos.publish('Moderation fixture','family');
   return false;
  }catch{return true;}
 });

 assert.equal(rejected,true);
 assert.equal(uploads.length,1);
 assert.equal(uploads[0].input.photos.length,3);
 assert.deepEqual(
  uploads[0].input.photos.map(p=>p.caption),
  ['Caption 1','Caption 2','Caption 3']
 );
 assert.equal(records.size,0);

 const warnings=page.locator('.jn8-photo-moderation-warning');
 await warnings.first().waitFor();
 assert.equal(await warnings.count(),1);

 assert.equal(await cards.nth(0).locator('.jn8-photo-moderation-warning').count(),0);
 assert.equal(await cards.nth(1).locator('.jn8-photo-moderation-warning').count(),1);
 assert.equal(await cards.nth(2).locator('.jn8-photo-moderation-warning').count(),0);

 assert.equal(
  await warnings.first().textContent(),
  'This photo may contain graphic violence.'
 );

 console.log('PASS: Second photo warning only');

 assert.equal(await cards.count(),3);
 assert.equal(await page.locator('.jn8-story-caption-mark:not([hidden])').count(),3);
 assert.equal(await page.locator('.jn8-story-remove:disabled').count(),0);
 assert.equal(await page.locator('.jn8-story-remove').count(),3);
 // Preserve the unlocked draft for manual retry.

 console.log('PASS: Draft and captions preserved; editing unlocked');

 await page.evaluate(()=>{document.documentElement.lang='my';});

 await page.getByText(
  'ပြင်းထန်သော အကြမ်းဖက်မှု ပါဝင်နိုင်ပါသည်။',
  {exact:true}
 ).waitFor({timeout:5000});

 console.log('PASS: EN/MM warning switch');

 // 7M.67E: manually remove only the rejected photo.
 await page.locator('.jn8-story-remove').nth(1).click();

 await page.waitForFunction(
  ()=>document.querySelectorAll('.jn8-story-remove').length===2
 );

 assert.equal(
  await page.locator('.jn8-story-caption-mark:not([hidden])').count(),
  2
 );

 assert.equal(
  await page.locator('.jn8-photo-moderation-warning').count(),
  0
 );

 assert.equal(uploads.length,1);
 assert.equal(records.size,0);

 console.log('PASS: Rejected photo removed; no automatic publication');

 await page.waitForFunction(()=>JNHubPhotos.ready());

 const published=await page.evaluate(
  ()=>JNHubPhotos.publish('Moderation fixture','family')
 );

 assert.equal(published.post.id,'post1');
 assert.equal(uploads.length,2);
 assert.equal(records.size,1);

 assert.notEqual(
  uploads[0].input.requestId,
  uploads[1].input.requestId
 );

 assert.equal(uploads[1].input.photos.length,2);

 assert.deepEqual(
  uploads[1].input.photos.map(p=>p.caption),
  ['Caption 1','Caption 3']
 );

 assert.equal(uploads[1].body,uploads[0].body);
 assert.equal(
  uploads[1].input.audience,
  uploads[0].input.audience
 );

 console.log('PASS: New request ID and remaining captions');
 console.log('PASS: Original post text and audience preserved');
 console.log('PASS: Exactly one publication');

 assert.equal(await page.evaluate(()=>JNHubPhotos.has()),false);

 console.log('PASS: Draft cleared only after successful publication');

 await page.evaluate(()=>{
  window.currentJoyfulnestUser={id:'other',familyId:'other',role:'guest'};
  window.dispatchEvent(new Event('jn-session-change'));
 });

 await page.waitForFunction(
  ()=>!document.querySelector('.jn8-photo-moderation-warning')
 );

 console.log('PASS: Session warning cleanup');
 assert.deepEqual(errors,[]);
 console.log('PASS 7M.67E.3 safe unlock and manual republish browser');

}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
