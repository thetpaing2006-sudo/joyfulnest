// Isolated landing browser regression. No requests reach production or Cloudflare.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
const root = process.cwd();
const origin = 'http://joyfulnest.test';
const types = { '.html':'text/html', '.js':'application/javascript', '.mjs':'application/javascript', '.css':'text/css', '.json':'application/json', '.webmanifest':'application/manifest+json', '.woff2':'font/woff2', '.woff':'font/woff', '.ttf':'font/ttf', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.svg':'image/svg+xml', '.ico':'image/x-icon' };
const out = 'artifacts/landing';
await mkdir(out, {recursive:true});
const browser = await chromium.launch({headless:true});
let failures = 0;
try {
  for (const [width,height] of [[320,568],[360,800],[390,844],[414,896],[768,1024],[1366,900]]) {
    for (const lang of ['my','en']) {
      for (const theme of ['light','dark']) {
        const label = width+'-'+lang+'-'+theme;
        let fixturePrimary=true,fixtureSwitched=false,fixtureSwitches=[];
        const ctx = await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'});
        await ctx.route('**/*', async route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin) return route.abort();
          if (url.pathname.startsWith('/api/')) {
            if (url.pathname === '/api/auth/families' && route.request().method()==='GET') return route.fulfill({status:200,json:{currentFamilyId:fixturePrimary?'home':'visit',families:[{id:'visit',name:'Fixture guest family',role:'guest',relationshipKind:'spouse_parents',relationshipOverride:'auto',suggestedRelationshipKind:'spouse_parents',nickname:'Fixture grandparents'},...(fixturePrimary?[{id:'home',name:'Fixture home',role:'owner'}]:[])]}});
            if(url.pathname==='/api/auth/families'&&route.request().method()==='POST'){const body=route.request().postDataJSON();fixtureSwitches.push(body.familyId);if(!fixturePrimary||body.familyId!=='home')return route.fulfill({status:403,json:{error:'Forbidden'}});fixtureSwitched=true;return route.fulfill({status:200,json:{ok:true}});}
            if(url.pathname==='/api/auth/me'&&fixtureSwitched)return route.fulfill({status:200,json:{authenticated:true,user:{id:'dad',familyId:'home',familyName:'Fixture Home',displayName:'Fixture Dad',role:'owner'}}});
            if(url.pathname==='/api/auth/google/status')return route.fulfill({status:200,json:{linked:true}});
            if (route.request().method()==='GET') {
              const people=[{id:'member:dad',user_id:'dad',display_name:'Fixture Dad'},{id:'member:mom',user_id:'mom',display_name:'Fixture Mom'}];
              const edges=[{person_id:'member:dad',related_person_id:'member:mom',relation:'spouse'},{person_id:'member:mom',related_person_id:'member:dad',relation:'spouse'}];
              if(url.pathname==='/api/family/persons')return route.fulfill({status:200,json:{people,relationships:edges}});
              if(url.pathname==='/api/family/relations')return route.fulfill({status:200,json:{viewerId:'member:dad',edges,people:[{id:'member:dad',userId:'dad',displayName:'Fixture Dad',relation:'self'},{id:'member:mom',userId:'mom',displayName:'Fixture Mom',relation:'spouse'}]}});
              if(url.pathname==='/api/auth/members')return route.fulfill({status:200,json:{members:[{id:'dad',userId:'dad',name:'Fixture Dad',email:'dad@example.test',role:'owner',status:'active'},{id:'mom',userId:'mom',name:'Fixture Mom',email:'mom@example.test',role:'parent',status:'active'}]}});
              if(url.pathname==='/api/auth/invitations')return route.fulfill({status:200,json:{requests:[],invitations:[]}});
              if(url.pathname==='/api/auth/ownership-request')return route.fulfill({status:200,json:{requests:[]}});
              if(url.pathname==='/api/family/members')return route.fulfill({status:200,json:{members:[]}});
              if(url.pathname==='/api/family/appearance')return route.fulfill({status:200,json:{family:{},member:{},canManage:true}});
            }
            if (!['GET','HEAD'].includes(route.request().method())) return route.fulfill({status:403,body:'Fixture writes forbidden'});
            return route.fulfill({status:200,json:{authenticated:false}});
          }
          if (url.pathname === '/downloads/Joyfulnest-UAT.apk') return route.fulfill({status:200,contentType:'application/vnd.android.package-archive',body:''});
          const file = path.resolve(root,'.'+decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
          if (!file.startsWith(root+path.sep)) return route.fulfill({status:403,body:''});
          try {
            if (!(await stat(file)).isFile()) throw new Error('not a file');
            return route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await readFile(file)});
          } catch { return route.fulfill({status:404,body:''}); }
        });
        const page = await ctx.newPage();
        await page.addInitScript(({lang,theme})=>{localStorage.setItem('joyfulnest-language',lang);localStorage.setItem('joyfulnest-theme',theme);},{lang,theme});
        try {
          await page.goto(origin);
          await page.locator('body:not(.app-auth-pending)').waitFor();
          await page.locator('#publicContent .public-hero').waitFor({state:'visible'});
          await page.evaluate(()=>document.fonts.ready);
          if(width<=650){
            const host=page.locator('#publicContent');
            const explore=host.locator('.public-nav a[href="#our-space"]');
            const about=host.locator('.public-nav a[href="#about"]');
            await explore.waitFor({state:'visible',timeout:5000});
            await about.waitFor({state:'visible',timeout:5000});
            assert.ok(!(await host.locator('#install-joyfulnest').isVisible()),'Home excludes install');
            await explore.click();
            await host.locator('#our-space .feature-card').first().waitFor({state:'visible',timeout:5000});
            assert.ok(!(await host.locator('#about').isVisible()),'Explore excludes About');
            await about.click();
            await host.locator('#install-joyfulnest').waitFor({state:'visible',timeout:5000});
            assert.ok(!(await host.locator('#our-space').isVisible()),'About excludes Explore');
            const android=host.locator('#install-joyfulnest details[data-platform="android"]');
            if(!(await android.evaluate(el=>el.open)))await android.locator('summary').click();
            await host.locator('#jnAndroidDownload').waitFor({state:'visible',timeout:5000});
            await host.locator('.brand').click();
            await host.locator('.public-hero').waitFor({state:'visible',timeout:5000});
          }else await page.locator('#jnAndroidDownload').waitFor({state:'visible',timeout:5000});
          const bounds = await page.evaluate(()=>{
            const host=document.querySelector('#publicContent');
            const boxes=[...host.querySelectorAll('.topbar,.hero-visual,.hero-copy,.jn-landing-join,.jn-landing-login,.language-switch,#themeToggle')].map(e=>{const r=e.getBoundingClientRect();return {name:e.className||e.id,left:r.left,right:r.right,height:r.height};});
            const join=host.querySelector('.jn-landing-join'),login=host.querySelector('.jn-landing-login');
            return {lang:document.documentElement.lang,theme:document.documentElement.dataset.theme,viewport:innerWidth,scroll:Math.max(document.documentElement.scrollWidth,host.scrollWidth),boxes,joinBg:getComputedStyle(join).backgroundColor,loginBg:getComputedStyle(login).backgroundColor};
          });
          assert.equal(bounds.lang,lang); assert.equal(bounds.theme,theme);
          assert.ok(bounds.scroll<=width+2, 'Horizontal overflow: '+JSON.stringify(bounds));
          for(const box of bounds.boxes) assert.ok(box.left>=-2&&box.right<=width+2, 'Out of bounds: '+JSON.stringify(box));
          assert.ok(bounds.boxes.filter(b=>String(b.name).includes('jn-landing-')).every(b=>b.height>=44),'CTA touch target');
          assert.notEqual(bounds.joinBg,bounds.loginBg,'Primary and secondary action hierarchy');
          if(width<=650){const icon=await page.locator('#themeToggle').evaluate(el=>{const s=getComputedStyle(el,'::after');return {content:s.content,display:s.display};});assert.ok(icon.display!=='none'&&icon.content.includes(theme==='dark'?'☀':'☾'),'Visible mobile theme glyph: '+JSON.stringify(icon));}
          await page.screenshot({path:out+'/'+label+'.png'});
          // UX-002: exercise actual registration navigation without submitting account creation.
          await page.locator('.jn-landing-login').click();
          await page.locator('#loginPage').waitFor({state:'visible'});
          const fieldHeight = async id => (await page.locator(id).boundingBox()).height;
          assert.ok(Math.abs(await fieldHeight('#email')-await fieldHeight('#password'))<=1,'Login input heights match');
          assert.ok(await fieldHeight('#password')>=48,'Login input touch height');
          await page.locator('#showPassword').click();
          assert.equal(await page.locator('#password').getAttribute('type'),'text');
          assert.ok(Math.abs(await fieldHeight('#email')-await fieldHeight('#password'))<=1,'Revealed password maintains input height');
          await page.locator('#showPassword').click();
          await page.locator('#openRegistration').click();
          const registration=page.locator('dialog.jn-auth-registration[open]');
          await registration.waitFor();
          const account=registration.locator('fieldset').nth(0),profile=registration.locator('fieldset').nth(1);
          assert.ok(await account.isVisible());
          assert.equal(await account.locator('a.auth-google svg').count(),1,'Registration Google action retains brand icon');
          assert.ok(!(await profile.isVisible()));
          await account.locator('input[name="displayName"]').fill('Fixture Name');
          await account.locator('input[name="email"]').fill('fixture@example.test');
          await account.locator('input[name="password"]').fill('Fixture-password-123');
          await account.locator('input[name="confirmPassword"]').fill('Different-password-123');
          await account.locator('button[type="submit"]').click();
          assert.ok(await account.isVisible(),'Mismatch must not advance registration');
          assert.equal(await account.locator('input[name="confirmPassword"]').evaluate(e=>e.validity.customError),true);
          await account.locator('input[name="confirmPassword"]').fill('Fixture-password-123');
          await account.locator('button[aria-controls="jnRegistrationPassword"]').click();
          assert.equal(await account.locator('input[name="password"]').getAttribute('type'),'text');
          assert.equal(await account.locator('input[name="confirmPassword"]').getAttribute('type'),'password');
          assert.equal(await account.locator('button[aria-controls="jnRegistrationPassword"]').evaluate(el=>el.parentElement.classList.contains('jn-auth-password-wrap')),true);
          await account.locator('button[aria-controls="jnRegistrationPassword"]').click();
          await page.screenshot({path:out+'/'+label+'-registration-account.png'});
          await account.locator('button[type="submit"]').click();
          await profile.waitFor({state:'visible'});
          assert.equal(await profile.locator('input[name="displayName"]').inputValue(),'Fixture Name');
          assert.ok(!(await account.isVisible()));
          await page.screenshot({path:out+'/'+label+'-registration-profile.png'});
          await profile.locator('button[type="button"]').click();
          await account.waitFor({state:'visible'});
          assert.equal(await account.locator('input[name="email"]').inputValue(),'fixture@example.test');
          await page.keyboard.press('Escape');
          await registration.waitFor({state:'hidden'});
          await page.locator('#backToSite').click();
          await page.locator('#publicContent .public-hero').waitFor({state:'visible'});
          // No registration submission, OAuth, account changes or real API requests.
          if(lang==='en'&&theme==='light'){
            await page.locator('[data-landing-join]').click();
            await page.locator('dialog.registration-dialog[open]').waitFor();
            await page.keyboard.press('Escape');
            await page.locator('dialog.registration-dialog[open]').waitFor({state:'hidden'});
            await page.locator('.jn-landing-login').click();
            await page.locator('#loginPage').waitFor({state:'visible'});
            await page.locator('#backToSite').click();
            await page.locator('#publicContent .public-hero').waitFor({state:'visible'});
            await page.locator('#publicContent .public-nav a[href="#our-space"]').click();
            await page.locator('#our-space .feature-card').first().waitFor({state:'visible'});
            await page.locator('#publicContent .public-nav a[href="#about"]').click();
            await page.locator('#about').waitFor({state:'visible'});
            await page.locator('#publicContent .brand').click();
            await page.locator('#publicContent .public-hero').waitFor({state:'visible'});
            await page.locator('#publicContent [data-language="my"]').click();
            assert.equal(await page.locator('html').getAttribute('lang'),'my');
            await page.locator('#themeToggle').click();
            assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
          }
          // Exercise the real selector dialog with an isolated API fixture, without authenticating or writing.
          await page.locator('.jn-family-switcher').evaluate(el=>el.click());
          const selector=page.locator('dialog.jn-family-selector[open]');
          await selector.waitFor();
          await selector.locator('.jn-family-option').first().waitFor();
          assert.equal(await selector.locator('.jn-family-option').count(),2);
          assert.equal(await selector.locator('.jn-family-option').first().getAttribute('aria-current'),'true');
          assert.ok((await selector.boundingBox()).width<=width);
          assert.equal(await selector.locator('.jn-family-option strong').nth(1).innerText(),'Fixture grandparents');
          await selector.locator('.jn-family-label-edit').nth(1).click();
          const labelForm=selector.locator('.jn-family-label-form');
          assert.ok(await labelForm.isVisible());
          assert.equal(await labelForm.locator('select').inputValue(),'auto');
          assert.equal(await labelForm.locator('input').inputValue(),'Fixture grandparents');
          await labelForm.locator('input').fill('Unsaved edit');
          await labelForm.locator('button').last().click();
          assert.equal(await selector.locator('.jn-family-option strong').nth(1).innerText(),'Fixture grandparents');
          await page.screenshot({path:out+'/'+label+'-family-selector.png'});
          await selector.locator('.jn-family-join').click();
          assert.ok(await selector.locator('input').isVisible());
          assert.equal(await selector.locator('input').evaluate(el=>document.activeElement===el),false);
          assert.ok(!(await selector.locator('.jn-family-options').isVisible()));
          await selector.locator('button').last().click();
          await selector.locator('.jn-family-option[aria-current=true]').click();
          await selector.waitFor({state:'hidden'});
          // Verify the actual settings tab normalization for every existing role.
          const tabPolicy=await page.evaluate(()=>{
            const normalize=window.JoyfulnestRegistration.normalizeSettingsTab;
            return ['owner','family_admin','parent','child','guest'].map(role=>[role,normalize('members',role),normalize('appearance',role),normalize('invitations',role)]);
          });
          assert.deepEqual(tabPolicy,[['owner','members','general','invitations'],['family_admin','members','general','invitations'],['parent','general','general','general'],['child','general','general','general'],['guest','general','general','general']]);
          // Render the actual private-tree component with synthetic people and no backend access.
          const treeSource=await readFile(path.join(root,'app.js'),'utf8');
          const start=treeSource.indexOf(' const treeButton=document.createElement');
          const end=treeSource.indexOf(' const manage=document.createElement',start);
          assert.ok(start>=0&&end>start,'Tree renderer source exists');
          await page.evaluate(({js,lang})=>{
            const memberHost=document.createElement('div');memberHost.id='treeFixture';document.body.append(memberHost);const memberActions=memberHost;
            const rows=[],members={value:[]},isMy=lang==='my',caption=p=>p.relation;
            const rel={viewerId:'dad',people:[{id:'mom',displayName:'Fixture mother',relation:'spouse'},{id:'dad',displayName:'Fixture father',relation:'self'},{id:'child',displayName:'Fixture daughter',relation:'child'}],edges:[{person_id:'dad',related_person_id:'child',relation:'parent'},{person_id:'mom',related_person_id:'child',relation:'parent'},{person_id:'dad',related_person_id:'mom',relation:'spouse'}]};
            eval(js);
          },{js:treeSource.slice(start,end),lang});
          await page.locator('#treeFixture button').evaluate(el=>el.click());
          const tree=page.locator('dialog.jn-visual-tree[open]');
          await tree.waitFor();
          await page.waitForFunction(()=>document.querySelectorAll('.jn-tree-lines path').length===3);
          assert.equal(await tree.locator('.jn-tree-avatar').count(),3);
          assert.ok(await tree.locator('.jn-tree-node').first().evaluate(el=>el.classList.contains('is-viewer')),'Viewer appears before spouse regardless of source order');
          const treeBounds=await tree.boundingBox();
          assert.ok(treeBounds.x>=-1&&treeBounds.x+treeBounds.width<=width+1,'Tree dialog horizontal bounds');
          await page.screenshot({path:out+'/'+label+'-family-tree.png'});
          await tree.locator('button').first().click();
          await tree.waitFor({state:'hidden'});
          await page.locator('#treeFixture').evaluate(el=>el.remove());
          // Actual settings view with a synthetic owner and no production access.
          await page.evaluate(()=>{
            window.currentJoyfulnestUser={id:'dad',familyId:'home',familyName:'Fixture Home',displayName:'Fixture Dad',role:'owner'};
            window.openFamilySettings('general');
          });
          const settings=page.locator('#familySettingsPage');
          await settings.waitFor({state:'visible'});
          assert.equal(await settings.locator('#familySettingsTabs button').count(),4);
          assert.equal(await settings.locator('#familySettingsTabs button[aria-current="page"]').count(),1);
          assert.ok(await settings.locator('#personalPreferencesCard').isVisible());
          assert.ok(await settings.locator('#personalPreferencesCard #personalProfilePreview').isVisible());
          assert.ok(await settings.locator('#personalPreferencesCard #personalSettingsName').isVisible());
          await page.screenshot({path:out+'/'+label+'-settings.png'});
          await page.evaluate(()=>window.openFamilySettings('invitations'));
          const claim=page.locator('#jnInvitationPanel select').filter({has:page.locator('option[value="__new_profile__"]')});
          await claim.waitFor({state:'visible'});await claim.selectOption('__new_profile__');
          const inviteProfileForm=page.locator('#jnInvitationPanel .jn-invite-profile');await inviteProfileForm.waitFor({state:'visible'});
          await inviteProfileForm.locator('input').fill('Fixture child');
          await inviteProfileForm.locator('select').nth(0).selectOption('member:dad');
          await inviteProfileForm.locator('select').nth(1).selectOption('child');
          await inviteProfileForm.locator('select').nth(2).selectOption('member:mom');
          assert.ok(await inviteProfileForm.locator('select').nth(2).isVisible());
          const profileBounds=await inviteProfileForm.boundingBox();
          assert.ok(profileBounds.x>=-2&&profileBounds.x+profileBounds.width<=width+2,'Invitation profile is inside viewport');
          await page.screenshot({path:out+'/'+label+'-invitation-relationship.png'});
          assert.ok(!(await settings.locator('.space-theme-controls').first().isVisible()),'Personal theme remains hidden');
          fixturePrimary=false;
          await page.evaluate(()=>showDashboard({id:'dad',familyId:'visit',familyName:'Fixture guest family',displayName:'Fixture Dad',role:'guest'}));
          await page.evaluate(()=>window.openFamilySettings('members'));
          await settings.waitFor({state:'visible'});
          assert.equal(await settings.getAttribute('data-settings-tab'),'general');
          assert.equal(await settings.getAttribute('data-settings-scope'),'account');
          assert.ok(await settings.locator('#personalPreferencesCard').isVisible());
          assert.ok(await settings.locator('#primaryFamilySetupButton').isVisible());
          assert.ok(!(await settings.locator('#spaceMemberSettings').isVisible()));
          assert.ok(!(await settings.locator('#familyStorageCard').isVisible()));
          assert.ok(!(await settings.locator('#spaceSharedSettings').isVisible()));
          assert.deepEqual(fixtureSwitches,[]);
          fixturePrimary=true;
          await page.evaluate(()=>{showDashboard(window.currentJoyfulnestUser);window.openFamilySettings('members')});
          await page.waitForFunction(()=>window.currentJoyfulnestUser?.role==='owner'&&document.getElementById('familySettingsPage').dataset.settingsScope==='family'&&!document.getElementById('familySettingsPage').hidden);
          assert.deepEqual(fixtureSwitches,['home']);
          assert.equal(await settings.locator('#familySettingsTabs button').count(),4);
          assert.equal(await settings.locator('#familySettingsTabs button[aria-current="page"]').count(),1);
          assert.ok(!(await settings.locator('.space-theme-controls').first().isVisible()));
          console.log('PASS',label);
        } catch (error) {
          failures++;
          console.error('FAIL',label,error);
          await page.screenshot({path:out+'/'+label+'-failure.png'}).catch(()=>{});
        } finally { await ctx.close(); }
      }
    }
  }
} finally {await browser.close();}
assert.equal(failures,0,failures+' landing browser cases failed');
