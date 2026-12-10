import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {validateTypography,TYPOGRAPHY_DEFAULT} from './platform-appearance.js';

test('all browser typography choices are accepted by server and local faces exist',()=>{
 const root=new URL('../../',import.meta.url);
 const src=readFileSync(new URL('assets/js/portal-appearance.js',root),'utf8');
 const css=readFileSync(new URL('assets/css/portal-font-faces.css',root),'utf8');
 const portalCSS=readFileSync(new URL('assets/css/portal-typography.css',root),'utf8');
 const links=[],style=new Map(),target={style:{setProperty:(k,v)=>style.set(k,v)}};
 const context={window:{},document:{documentElement:target,createElement:()=>({addEventListener(){}}),head:{append:l=>links.push(l)}}};
 runInNewContext(src,context);
 const a=context.window.JoyfulnestAppearance;
 assert.equal(a.myanmarFonts.length,81);
 assert.equal(a.headingChoices.length,50);
 assert.equal(a.bodyChoices.length,50);
 for(const f of a.myanmarFonts){
  assert.ok(validateTypography({...TYPOGRAPHY_DEFAULT,myanmarHeading:f.id,myanmarBody:f.id}),f.id);
  assert.ok(css.includes('font-family:"'+f.family+'"'),f.id);
  assert.ok(portalCSS.includes('font-family:"'+f.family+'"'),f.id);
 }
 for(const f of a.headingChoices)assert.ok(validateTypography({...TYPOGRAPHY_DEFAULT,englishHeading:f.id,englishBody:f.id}),f.id);
 assert.equal(links.length,0);
 assert.equal(a.presets.length,10);assert.equal(a.lightPresets.length,8);
 for(const p of a.lightPresets)assert.equal(a.getLight(p.id).id,p.id);
 const preview={style:{setProperty:(k,v)=>style.set(k,v)}};
 a.previewPalette('rose','light',preview);assert.equal(style.get('--dark-paper'),'#f9efee');
 assert.equal(a.normalizeTypography({...a.typeDefaults,headingScale:45}).headingScale,45);
 assert.equal(a.normalizeTypography({...a.typeDefaults,headingScale:140}).headingScale,140);
 a.applyTypography({...a.typeDefaults,headingScale:45},target);
 assert.equal(style.get('--jn-type-heading-scale'),'0.45');
 assert.ok(!portalCSS.match(/#memoryAlbumStoryTitle\{[^}]*--jn-type-body-scale/));
 
 const setting={...TYPOGRAPHY_DEFAULT,englishHeading:'cormorant-garamond',englishBody:'manrope',myanmarHeading:'my-myanmarsabae--myanmarsabae'};
 a.applyTypography(setting,target);
 assert.equal(links.length,2);
 assert.ok(links[0].href.includes('Cormorant+Garamond'));
 assert.ok(links[1].href.includes('Manrope'));
 assert.match(style.get('--jn-type-heading'),/^"JN MyanmarSabae--MyanmarSabae", "Cormorant Garamond"/);
 a.applyTypography(setting,target);assert.equal(links.length,2);
});
