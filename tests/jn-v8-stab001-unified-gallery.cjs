const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
 const browser = await chromium.launch({
  channel: 'chrome',
  headless: true
 });

 try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  const source = fs.readFileSync(
   'assets/js/v8/hub-shared-gallery.mjs', 'utf8'
  );

  await page.route('**/*', async route => {
   const url = new URL(route.request().url());
   if(url.origin !== 'https://photo-v2.fixture.test')
    return route.abort();

   if(url.pathname === '/gallery.mjs')
    return route.fulfill({
     contentType: 'application/javascript',
     body: source
    });

   if(url.pathname !== '/') return route.abort();

   return route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html>
    <html lang="en"><body>
    <main id="room">
     <div id="grid">
      <article data-media-id="legacy">Legacy</article>
     </div>
    </main>
    <script type="module">
     import {mountSharedAlbumGallery as mount}
      from '/gallery.mjs';

     window.JN_PHOTO_V2_UI_FIXTURE = true;
     window.currentJoyfulnestUser = {
      id:'owner',familyId:'family',role:'owner'
     };

     window.activeAlbum = 'a';
     window.disposed = 0;

     window.openAlbum = (id) => {
      window.activeAlbum = id;
      mount({
       anchor:document.getElementById('grid'),
       albumId:id,
       isActive:()=>window.activeAlbum===id,
       v2Client:{
        listAlbum:async()=>({
         photos:[
          {photoId:id+'1',caption:'First'},
          {photoId:id+'2',caption:'Second'}
         ],
         hasMore:false
        }),
        media:async()=>new Blob(
         ['fixture'],{type:'image/webp'}
        ),
        dispose:()=>window.disposed++
       }
      });
     };
     window.ready = true;
    </script></body></html>`
   });
  });

  await page.goto('https://photo-v2.fixture.test/');
  await page.waitForFunction(()=>window.ready);

  const cards = page.locator('#grid > [data-jn-v2-card]');

  await page.evaluate(()=>openAlbum('a'));
  await page.waitForFunction(()=>
   document.querySelectorAll(
    '#grid > [data-jn-v2-card]'
   ).length===2
  );

  assert.equal(await cards.count(),2);
  assert.equal(
   await page.locator('#grid > [data-media-id]').count(),1
  );
  assert.equal(
   await page.locator('.jn-shared-album-gallery h3').count(),0
  );
  console.log('PASS unified grid and no separate heading');

  await page.evaluate(()=>openAlbum('a'));
  assert.equal(await cards.count(),2);
  console.log('PASS repeated mount without duplicates');

  await page.evaluate(()=>{
   const grid=document.getElementById('grid');
   const legacy=document.createElement('article');
   legacy.dataset.mediaId='legacy';
   grid.replaceChildren(legacy);
  });

  await page.waitForFunction(()=>
   document.querySelectorAll(
    '#grid > [data-jn-v2-card]'
   ).length===2
  );
  console.log('PASS simulated native refresh recovery');

  await page.evaluate(()=>openAlbum('b'));
  await page.waitForFunction(()=>
   document.querySelectorAll(
    '#grid > [data-jn-v2-card]'
   ).length===2
  );
  assert.equal(await cards.count(),2);
  console.log('PASS album switch card count');

  await page.evaluate(()=>{
   window.currentJoyfulnestUser={
    id:'guest',familyId:'other',role:'guest'
   };
   window.dispatchEvent(new Event('jn-session-change'));
  });

  assert.equal(await cards.count(),0);
  assert.equal(
   await page.locator('.jn-shared-album-gallery').count(),0
  );
  assert.equal(
   await page.locator('#grid > [data-media-id]').count(),1
  );
  console.log('PASS session cleanup and legacy preservation');

  await page.evaluate(()=>openAlbum('private'));
  assert.equal(await cards.count(),0);
  console.log('PASS V2 guest denial');

  assert.deepEqual(errors,[]);
  console.log('===== STAB-001C PASS =====');

 } finally {
  await browser.close();
 }
})().catch(e=>{
 console.error(e);
 process.exitCode=1;
});
