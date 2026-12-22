import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('./jn-v8-008c2-08a3-archive-browser.html',import.meta.url),'utf8');
const js=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^import .*;$/gm,'');
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';}
 append(...children){this.children.push(...children);}
 replaceChildren(...children){this.children=children;}
 setAttribute(){}
 addEventListener(){}
}
function harness({displayError,sidecarError,cancelled=false}={}){
 const ids=new Map(),get=id=>{if(!ids.has(id))ids.set(id,new Element(id));return ids.get(id);};
 const blob=new Blob(['stub'],{type:'image/jpeg'}),webp=new Blob(['stub'],{type:'image/webp'});
 const source={sourceFormat:'jpeg',sourceBytes:1199000,bytes:635341,width:1440,height:2560,quality:.92,status:'review',hasExif:true,preservedTags:47,encoderExifRemoved:true,omitted:[{directory:'exif',tag:37500}],reviewReasons:['approved-metadata-omissions'],attempts:[],timings:{total:131},blob};
 const context={document:{getElementById:get,createElement:tag=>new Element(tag),documentElement:{}},window:{addEventListener(){}},URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL(){}},AbortController,Uint8Array,performance:{now:()=>123},createPhotoPickerTiming:()=>({}),prepareArchivePhoto:async()=>source,
 inspectPrivateJpegSupplement(){if(sidecarError)throw Object.assign(new Error('private details must not appear'),{code:sidecarError});return {hasExif:true,payloadBytes:3456,copyVerified:true};},
 prepareDisplayDerivatives:async(_,opts)=>{if(cancelled){get('cancel').onclick();throw Object.assign(new Error('cancelled'),{code:'cancelled'});}if(displayError)throw Object.assign(new Error('private raw details'),{code:displayError});return {status:'target',memoryCard:'viewer',totalMs:45,viewer:{width:900,height:1600,bytes:200000,quality:.90,status:'target',removedMetadata:{exif:false,xmp:false},blob:webp},thumbnail:{width:180,height:320,bytes:20000,quality:.84,status:'target',removedMetadata:{exif:false,xmp:false},blob:webp}};}};
 const run=runInNewContext(js+'\nprocess',context);
 return {run:()=>run([blob],500),get};
}
function summary(h){const a=h.get('results').children[0];assert.equal(a.children[1].tag,'pre');assert.equal(a.children[2].tag,'div');return JSON.parse(a.children[1].textContent);}
test('08A5R1 combined status and viewer/thumbnail sizes appear before preview images',async()=>{
 const h=harness();await h.run();const s=summary(h);
 assert.equal(s.fixture,'08A.6-local');assert.equal(s.archiveKB,635);assert.equal(s.archiveMs,131);
 assert.equal(s.sidecarStatus,'capture-only-secure-sha256-unavailable');
 assert.equal(s.displayStatus,'target');assert.equal(s.viewer.width,900);assert.equal(s.thumbnail.width,180);
 assert.equal(s.memoryCard,'viewer');assert.match(h.get('status').textContent,/Benchmark complete/);
});
test('08A5R1 reports WebP failure prominently without losing archive and sidecar results',async()=>{
 const h=harness({displayError:'webp-encoder-unavailable-or-invalid'});await h.run();const s=summary(h);
 assert.equal(s.archiveStatus,'review');assert.equal(s.displayStatus,'error');assert.equal(s.displayError,'webp-encoder-unavailable-or-invalid');assert.equal(s.viewer,undefined);assert.equal(s.sidecarStatus,'capture-only-secure-sha256-unavailable');
});
test('08A5R1 sidecar error does not block derivative result',async()=>{
 const h=harness({sidecarError:'private-sidecar-jpeg-only'});await h.run();const s=summary(h);
 assert.equal(s.sidecarStatus,'error');assert.equal(s.sidecarError,'private-sidecar-jpeg-only');assert.equal(s.displayStatus,'target');assert.ok(s.viewer);assert.ok(!JSON.stringify(s).includes('private details'));
});
test('08A5R1 cancellation never appears as successful pending cache output',async()=>{
 const h=harness({cancelled:true});await h.run();const s=summary(h);
 assert.equal(s.displayStatus,'cancelled');assert.match(h.get('status').textContent,/Cancelled/);
});
