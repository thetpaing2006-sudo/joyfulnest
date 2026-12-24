const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');

(async()=>{
 const source=fs.readFileSync(
  'assets/js/registration.js','utf8'
 );
 const start=source.indexOf('const settingsTabs=');
 const end=source.indexOf('// Fixed version 6-L QR',start);

 assert.ok(start>=0&&end>start);

 const controller=source.slice(start,end);
 const client=fs.readFileSync(
  'assets/js/v8/owner-review-client.mjs','utf8'
 );
 const html=fs.readFileSync('index.html','utf8');
 const css=html.match(
  /<style id="jn-owner-review-settings">([\s\S]*?)<\/style>/
 );

 assert.ok(css);

 const browser=await chromium.launch({
  channel:'chrome',headless:true
 });

 try{
  const page=await browser.newPage();
  let requests=0;
  let previewRequests=0;
  const decisionCalls=[];
  let failNextDecision=false;
  let loseNextDecisionResponse=false;
  let savedDecision=null;
  let jpeg=null;

  await page.addInitScript(()=>{
   window.previewUrls=new Set();

   const create=URL.createObjectURL.bind(URL);
   const revoke=URL.revokeObjectURL.bind(URL);

   URL.createObjectURL=blob=>{
    const url=create(blob);
    window.previewUrls.add(url);
    return url;
   };

   URL.revokeObjectURL=url=>{
    window.previewUrls.delete(url);
    revoke(url);
   };
  });
  let records=[{
   requestId:'review-1',
   familyId:'family1',
   status:'pending',
   destination:'living-room'
  }];

  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());

   if(url.origin!=='https://fixture.invalid')
    return route.abort();

   if(url.pathname==='/'){
    return route.fulfill({
     contentType:'text/html',
     body:`<!doctype html>
     <style>${css[1]}</style>
     <section id="familySettingsPage">
      <nav id="familySettingsTabs"></nav>
      <div class="family-settings-grid">
       <section id="existingCard">Existing settings</section>
      </div>
     </section>
     <script type="module" src="/assets/js/controller.mjs"></script>`
    });
   }

   if(url.pathname==='/assets/js/controller.mjs'){
    return route.fulfill({
     contentType:'text/javascript',
     body:`
      function E(tag,cls,text){
       const el=document.createElement(tag);
       el.className=cls;
       if(text!==undefined)el.textContent=text;
       return el;
      }
      const T=(en,my)=>window.fixtureLanguage==='my'?my:en;
      function waiting(){}
      window.currentJoyfulnestUser={
       id:'owner1',familyId:'family1',role:'owner'
      };
      window.openFamilySettings=tab=>
       window.JoyfulnestRegistration.selectSettingsTab(tab);
      ${controller}
      window.openFamilySettings('general');
     `
    });
   }

   if(url.pathname==='/assets/js/v8/owner-review-client.mjs')
    return route.fulfill({
     contentType:'text/javascript',body:client
    });

   if(url.pathname==='/assets/js/v8/owner-review-preview.mjs'){
    return route.fulfill({
     contentType:'text/javascript',
     body:fs.readFileSync(
      'assets/js/v8/owner-review-preview.mjs','utf8'
     )
    });
   }

   if(url.pathname==='/api/family/owner-review/review-1/preview'){
    previewRequests++;
    assert.ok(jpeg);
    return route.fulfill({
     contentType:'image/jpeg',
     body:jpeg
    });
   }

   if(url.pathname==='/api/family/owner-review/review-1'&&
      route.request().method()==='GET'&&savedDecision){
    return route.fulfill({
     json:{request:savedDecision}
    });
   }

   if(url.pathname==='/api/family/owner-review/review-1'&&
      route.request().method()==='PATCH'){
    const body=route.request().postDataJSON();
    decisionCalls.push(body);

    assert.ok(['approved','rejected'].includes(body.decision));
    assert.ok(body.decisionId);

    if(failNextDecision){
     failNextDecision=false;
     return route.fulfill({status:503,json:{error:'Unavailable'}});
    }

    records=[];

    savedDecision={
     requestId:'review-1',
     familyId:'family1',
     status:body.decision,
     decisionId:body.decisionId
    };

    if(loseNextDecisionResponse){
     loseNextDecisionResponse=false;
     return route.abort('failed');
    }

    return route.fulfill({
     json:{
      reused:false,
      request:{
       requestId:'review-1',
       familyId:'family1',
       status:body.decision,
       decisionId:body.decisionId
      }
     }
    });
   }

   if(url.pathname==='/api/family/owner-review'){
    requests++;
    return route.fulfill({json:{requests:records}});
   }

   return route.abort();
  });

  await page.goto('https://fixture.invalid/');
  await page.waitForFunction(
   ()=>!!window.JoyfulnestRegistration
  );

  await page.getByRole('button',{
   name:'Owner Review',exact:true
  }).click();

  await page.getByText('Pending reviews: 1',{
   exact:true
  }).waitFor();

  assert.equal(await page.locator('#existingCard').isVisible(),false);
  assert.equal(await page.locator('#jnOwnerReviewCard').isVisible(),true);

  console.log('PASS: Owner queue and layout isolation');

  const encoded=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');
   canvas.width=32;
   canvas.height=32;
   const ctx=canvas.getContext('2d');
   ctx.fillRect(0,0,32,32);
   return canvas.toDataURL('image/jpeg').split(',')[1];
  });

  jpeg=Buffer.from(encoded,'base64');

  await page.getByRole('button',{
   name:'Preview',exact:true
  }).click();

  const dialog=page.locator('dialog.jn-owner-review-preview');
  const image=dialog.locator('img');

  await image.waitFor({state:'visible'});

  assert.equal(await image.evaluate(el=>el.naturalWidth),32);
  assert.equal(previewRequests,1);
  assert.equal(await page.evaluate(()=>window.previewUrls.size),1);

  console.log('PASS: Secure JPEG preview decoded');

  await dialog.getByRole('button',{
   name:'Close',exact:true
  }).click();

  await dialog.waitFor({state:'detached'});

  assert.equal(await page.evaluate(()=>window.previewUrls.size),0);

  console.log('PASS: Preview closed and Blob URL revoked');

  await page.getByRole('button',{
   name:'Preview',exact:true
  }).click();

  await image.waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});

  assert.equal(await page.evaluate(()=>window.previewUrls.size),0);

  console.log('PASS: Escape closes preview and revokes Blob URL');

  await page.getByRole('button',{
   name:'Preview',exact:true
  }).click();

  await image.waitFor({state:'visible'});

  await page.evaluate(()=>window.openFamilySettings('general'));

  await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>window.previewUrls.size),0);

  console.log('PASS: Settings tab change clears preview');

  await page.evaluate(()=>window.openFamilySettings('owner-review'));

  await page.getByRole('button',{
   name:'Preview',exact:true
  }).waitFor();

  for(const scenario of [
   'family-switch',
   'logout',
   'role-change',
   'settings-exit'
  ]){
   await page.getByRole('button',{
    name:'Preview',exact:true
   }).click();

   await image.waitFor({state:'visible'});

   assert.equal(
    await page.evaluate(()=>window.previewUrls.size),1
   );

   await page.evaluate(scenario=>{
    switch(scenario){
     case 'family-switch':
      window.currentJoyfulnestUser={
       id:'owner1',familyId:'family2',role:'owner'
      };
      break;
     case 'logout':
      window.currentJoyfulnestUser=null;
      break;
     case 'role-change':
      window.currentJoyfulnestUser={
       id:'owner1',familyId:'family1',role:'family_admin'
      };
      break;
     case 'settings-exit':
      document.getElementById('familySettingsPage').hidden=true;
      break;
    }
   },scenario);

   await dialog.waitFor({
    state:'detached',timeout:2000
   });

   assert.equal(
    await page.evaluate(()=>window.previewUrls.size),0
   );

   console.log('PASS: Preview cleared on '+scenario);

   await page.evaluate(()=>{
    window.currentJoyfulnestUser={
     id:'owner1',familyId:'family1',role:'owner'
    };
    document.getElementById('familySettingsPage').hidden=false;
    window.openFamilySettings('owner-review');
   });

   await page.getByRole('button',{
    name:'Preview',exact:true
   }).waitFor();
  }

  const cancellation=await page.evaluate(async()=>{
   const {createOwnerReviewPreview}=await import(
    '/assets/js/v8/owner-review-preview.mjs'
   );

   let resolvePreview;
   let capturedSignal;
   let calls=0;

   const preview=createOwnerReviewPreview({
    active:()=>true,
    client:{
     preview(id,{signal}){
      calls++;
      capturedSignal=signal;
      return new Promise(resolve=>{
       resolvePreview=resolve;
      });
     }
    }
   });

   const pending=preview.open('review-1');

   const loading=!!document.querySelector(
    'dialog.jn-owner-review-preview[open]'
   );

   preview.close();

   const aborted=capturedSignal?.aborted===true;

   // Simulate a transport that delivers a late response
   // even after receiving the abort signal.
   resolvePreview(new Blob(
    [new Uint8Array([255,216,255,217])],
    {type:'image/jpeg'}
   ));

   const result=await pending;

   return {
    calls,
    loading,
    aborted,
    result,
    remainingDialogs:document.querySelectorAll(
     'dialog.jn-owner-review-preview'
    ).length,
    remainingUrls:window.previewUrls.size
   };
  });

  assert.deepEqual(cancellation,{
   calls:1,
   loading:true,
   aborted:true,
   result:false,
   remainingDialogs:0,
   remainingUrls:0
  });

  console.log('PASS: In-flight preview cancelled and late response discarded');

  async function restorePending(){
   savedDecision=null;
   records=[{
    requestId:'review-1',
    familyId:'family1',
    status:'pending',
    destination:'living-room'
   }];

   await page.evaluate(()=>
    window.openFamilySettings('owner-review')
   );

   await page.getByRole('button',{
    name:'Preview',exact:true
   }).waitFor();
  }

  async function openDecisionPreview(){
   await page.getByRole('button',{
    name:'Preview',exact:true
   }).click();

   await image.waitFor({state:'visible'});
  }

  async function chooseDecision(name,accept=true){
   page.once('dialog',confirmation=>
    accept?confirmation.accept():confirmation.dismiss()
   );

   await dialog.getByRole('button',{
    name,exact:true
   }).click();
  }

  await openDecisionPreview();

  const beforeCancel=decisionCalls.length;
  await chooseDecision('Approve',false);

  assert.equal(decisionCalls.length,beforeCancel);
  assert.equal(await dialog.isVisible(),true);

  console.log('PASS: Cancelled confirmation sends no decision');

  await chooseDecision('Approve');

  await page.getByText('No pending reviews.',{
   exact:true
  }).waitFor();

  assert.equal(decisionCalls.at(-1).decision,'approved');
  assert.equal(await dialog.count(),0);
  assert.equal(await page.evaluate(()=>window.previewUrls.size),0);

  console.log('PASS: Approval submitted and queue refreshed');

  await restorePending();
  await openDecisionPreview();
  await chooseDecision('Reject');

  await page.getByText('No pending reviews.',{
   exact:true
  }).waitFor();

  assert.equal(decisionCalls.at(-1).decision,'rejected');

  console.log('PASS: Rejection submitted and queue refreshed');

  await restorePending();
  await openDecisionPreview();

  failNextDecision=true;
  await chooseDecision('Approve');

  await dialog.getByText(
   'Decision not confirmed. Retry the same decision.',
   {exact:true}
  ).waitFor();

  const failedDecision=decisionCalls.at(-1);

  assert.equal(await dialog.getByRole('button',{
   name:'Reject',exact:true
  }).isDisabled(),true);

  assert.equal(await dialog.getByRole('button',{
   name:'Approve',exact:true
  }).isEnabled(),true);

  console.log('PASS: Failed decision prevents opposite decision');

  await chooseDecision('Approve');

  await page.getByText('No pending reviews.',{
   exact:true
  }).waitFor();

  assert.deepEqual(decisionCalls.at(-1),failedDecision);

  console.log('PASS: Decision retry preserves exact decision ID');

  await restorePending();
  await openDecisionPreview();

  const beforeLostResponse=decisionCalls.length;

  loseNextDecisionResponse=true;

  await chooseDecision('Approve');

  await page.getByText('No pending reviews.',{
   exact:true
  }).waitFor();

  assert.equal(decisionCalls.length,beforeLostResponse+1);
  assert.equal(savedDecision.status,'approved');
  assert.equal(await dialog.count(),0);

  console.log('PASS: Lost decision response reconciled by GET without duplicate PATCH');

  records=[];
  await page.getByRole('button',{name:'Refresh',exact:true}).click();
  await page.getByText('No pending reviews.',{exact:true}).waitFor();

  console.log('PASS: Refresh and empty state');

  for(const role of ['family_admin','parent','child','guest']){
   const before=requests;

   await page.evaluate(role=>{
    window.currentJoyfulnestUser.role=role;
    window.openFamilySettings('owner-review');
   },role);

   assert.equal(await page.locator('#jnOwnerReviewCard').count(),0);
   assert.equal(await page.getByRole('button',{
    name:'Owner Review',exact:true
   }).count(),0);

   assert.equal(await page.locator('#familySettingsPage')
    .getAttribute('data-settings-tab'),'general');

   assert.equal(requests,before);
  }

  console.log('PASS: All non-owner roles denied');

  await page.evaluate(()=>{
   window.currentJoyfulnestUser.role='owner';
   window.fixtureLanguage='my';
   window.openFamilySettings('owner-review');
  });

  await page.getByText('စစ်ဆေးရန် မရှိသေးပါ။',{
   exact:true
  }).waitFor();

  console.log('PASS: Myanmar queue labels');

  await page.evaluate(()=>window.openFamilySettings('general'));

  assert.equal(await page.locator('#jnOwnerReviewCard').count(),0);
  assert.equal(await page.locator('#existingCard').isVisible(),true);

  console.log('PASS: Existing settings restored');
  console.log('===== OWNER REVIEW BROWSER PASS =====');

 }finally{
  await browser.close();
 }
})().catch(error=>{
 console.error(error);
 process.exitCode=1;
});
