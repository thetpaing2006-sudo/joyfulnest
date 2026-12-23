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
 let lost=true,saveCalls=0,uiAllowed=false,writes=true,legacyBatch=0;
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
   function renderMemoryDrafts(){}function resetMemoryDrafts(){memoryDrafts=[];}function closeMemoryComposer(){}function settingsNotice(){}function openUploadedMemoryAlbum(){}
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
   if(input.destination==='memory'&&!globalThis.jnMemoryDuplicateSent){
    globalThis.jnMemoryDuplicateSent=true;
    globalThis.jnRetiredMemoryRequest=input.requestId;
    return r.fulfill({status:409,json:{
     error:'Duplicate photos detected.',
     code:'duplicate-publication-archive',
     duplicateIndices:[0],
     draftUnlockAllowed:true
    }});
   }

   if(input.destination==='memory'&&globalThis.jnRetiredMemoryRequest){
    assert.notEqual(input.requestId,globalThis.jnRetiredMemoryRequest);
    console.log('PASS: Memory retry uses new request ID');
   }

   uploads.push({input,body});let record=records.get(input.requestId);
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
 await page.locator('.jn8-photo-thumb').click();await page.locator('dialog textarea').fill('Living caption');await page.getByRole('button',{name:'Done',exact:true}).click();
 assert.equal(await page.evaluate(async()=>{try{await JNHubPhotos.publish('','family');return false;}catch{return true;}}),true);
 assert.equal(await page.evaluate(()=>JNHubPhotos.reset()),false);
 assert.equal(await page.evaluate(async()=>{try{await JNHubPhotos.publish('','guests');return false;}catch{return true;}}),true);
 await page.evaluate(async()=>{const r=await JNHubPhotos.publish('','family');document.querySelector('#feed').append(JNHubPhotos.render(r.post));});
 assert.ok(requests.some(x=>x.startsWith('post?')));assert.equal(uploads.length,2);assert.equal(uploads[0].input.requestId,uploads[1].input.requestId);assert.equal(uploads[1].body,'');assert.equal(uploads[1].input.audience,'family');assert.equal(uploads[1].input.photos[0].caption,'Living caption');
 await page.waitForFunction(()=>document.querySelector('.jn8-photo-tile img')?.naturalWidth>0);
 assert.ok(requests.some(x=>x.includes('scope=post')&&x.includes('kind=thumbnail')));
 await page.locator('.jn8-photo-tile').click();await page.waitForFunction(()=>document.querySelector('.jn8-photo-stage img')?.naturalWidth>0);
 assert.ok(requests.some(x=>x.includes('scope=post')&&x.includes('kind=viewer')));
 await page.getByRole('button',{name:'Save to Memories',exact:true}).click();await page.getByRole('button',{name:'Save to selected album',exact:true}).click();await page.getByText('Saved to Memories',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Save to selected album',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.jn8-photo-details button').disabled);
 assert.equal(saveCalls,2);assert.equal(uploads.length,2);assert.equal(albumPhotos.size,1);
 await page.getByRole('button',{name:'Close gallery',exact:true}).click();
 await page.evaluate(async()=>{await setDraft();await uploadMemory();});

 assert.equal(await page.evaluate(()=>drafts().length),1);
 assert.equal(await page.evaluate(()=>drafts()[0].duplicateConfirmed),true);
 assert.equal(await page.evaluate(()=>drafts()[0].caption),'Memory caption');
 assert.equal(await page.evaluate(()=>JNPhotoV2UI.memory.locked),false);

 console.log('PASS: Memory duplicate draft preserved and unlocked');

 await page.evaluate(async()=>{await setDraft('green');await uploadMemory();});
 assert.equal(uploads.length,3);assert.equal(uploads[2].input.destination,'memory');assert.equal(uploads[2].input.albumId,'album');assert.equal(await page.evaluate(()=>drafts().length),0);
 await page.evaluate(async()=>{setVideo();await uploadMemory();});assert.deepEqual(await page.evaluate(()=>legacyTransfers),['video/mp4']);assert.equal(legacyBatch,1);assert.equal(uploads.length,3);
 writes=false;await page.evaluate(()=>JNPhotoV2UI.capability(null,{refresh:true}));
 try{
  await page.evaluate(()=>mount());
  await page.locator('#legacy .memory-photo-card[data-jn-v2-card="1"]').first().waitFor({timeout:5000});
 }catch(error){
  console.log('GALLERY DIAGNOSTIC',JSON.stringify({
   albumPhotoIds:[...albumPhotos],
   recordCount:records.size,
   browserErrors:errors,
   recentRequests:requests.slice(-15),
   dom:await page.evaluate(()=>({
    galleryExists:!!document.querySelector('.jn-shared-album-gallery'),
    cards:document.querySelectorAll('#legacy .memory-photo-card[data-jn-v2-card="1"]').length,
    galleryText:document.querySelector('.jn-shared-album-gallery')?.innerText,
    legacyText:document.querySelector('#legacy')?.innerText
   }))
  },null,2));
  throw error;
 }
 await page.waitForFunction(()=>[...document.querySelectorAll('#legacy [data-jn-v2-card="1"] img')].every(x=>x.naturalWidth>0));
 assert.equal(await page.locator('#legacy .memory-photo-card[data-jn-v2-card="1"]').count(),2);
 await page.locator('#legacy [data-jn-v2-card="1"] button[aria-label="Living caption"]').click();
 await page.waitForFunction(()=>document.querySelector('dialog.jn-v2-readonly-viewer[open] img.memory-viewer-frame')?.naturalWidth>0);
 assert.ok(requests.some(x=>x.includes('scope=album')&&x.includes('kind=viewer')));
 await page.evaluate(()=>{document.documentElement.lang='my';});
 await page.waitForFunction(()=>{
 const close=document.querySelector('dialog.jn-v2-readonly-viewer[open] .memory-lightbox-close');
 return close&&/[\u1000-\u109f]/.test(close.getAttribute('aria-label')||'');
});
 await page.evaluate(()=>{window.currentJoyfulnestUser={id:'other',familyId:'other',role:'guest'};window.dispatchEvent(new Event('jn-session-change'));});
 await page.locator('.jn-shared-album-gallery').waitFor({state:'detached'});assert.equal(await page.locator('dialog[open]').count(),0);
 await page.evaluate(()=>JNHubPhotos.refresh());assert.equal(await page.locator('.jn8-photo-composer').isHidden(),true);
 assert.equal(await page.evaluate(()=>JNHubPhotos.has()),false);assert.equal(requests.filter(x=>x.startsWith('unexpected:')).length,0);
 assert.deepEqual(errors,[]);
 console.log('PASS 08H885 offline production-shaped Chromium: default OFF, Living V2 stable retry, primary-only, gallery, Save to Memories, Memory JPEG, legacy video entrypoint, reads with writes OFF, EN/MM and identity isolation');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
