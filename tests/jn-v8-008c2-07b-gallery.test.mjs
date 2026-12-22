// Deterministic DOM-contract fixture, no real browser/network or data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
class El extends EventTarget{
 constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attributes={};this.hidden=false;this.isConnected=true;this.parentElement=null;this.textContent='';}
 setAttribute(k,v){this.attributes[k]=v;}
 append(...items){for(const n of items){n.parentElement=this;this.children.push(n);}}
 after(n){n.parentElement=this.parentElement;const list=this.parentElement.children;list.splice(list.indexOf(this)+1,0,n);}
 replaceChildren(...items){this.children=[];this.append(...items);}
 remove(){this.isConnected=false;this.parentElement?.children.splice(this.parentElement.children.indexOf(this),1);}
 closest(selector){for(let n=this;n;n=n.parentElement)if(selector==='[hidden]'&&n.hidden)return n;return null;}
 querySelectorAll(){return [];}
 close(){this.open=false;this.dispatchEvent(new Event('close'));}
 showModal(){this.open=true;}
}
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
test('gallery uses explicit opt-in, bounded list and private media endpoints, with session cancellation',async()=>{
 const w=new EventTarget();globalThis.window=w;const html=new El('html'),body=new El('body'),room=new El('main'),anchor=new El('div');html.lang='en';html.append(body);body.append(room);room.append(anchor);
 globalThis.document={documentElement:html,body,createElement:t=>new El(t)};
 globalThis.location={search:''};globalThis.MutationObserver=class{observe(){}disconnect(){}};
 globalThis.IntersectionObserver=class{observe(n){this.target=n;}disconnect(){}unobserve(){}};
 w.currentJoyfulnestUser={id:'o',familyId:'f',role:'owner'};
 const requests=[];let delayedResolve,mode='ok';
 globalThis.fetch=async(url,opts)=>{requests.push([url,opts]);if(mode==='slow')return new Promise(resolve=>delayedResolve=resolve);if(mode==='denied')return new Response('{}',{status:404});return Response.json({photos:[{photoId:'p',caption:'Caption'}],hasMore:false});};
 const {mountSharedAlbumGallery:mount,unmountSharedAlbumGallery:unmount}=await import('../assets/js/v8/hub-shared-gallery.mjs');
 const args={anchor,albumId:'a',isActive:()=>true};
 mount(args);assert.equal(requests.length,0);
 location.search='?jngallery=1';mount(args);await flush();assert.equal(requests.length,1);assert.equal(requests[0][0],'/api/family/hub/device/album?albumId=a&offset=0');assert.equal(requests[0][1].cache,'no-store');
 const gallery=room.children[1];assert.equal(gallery.hidden,false);assert.equal(gallery.children[1].children.length,1);
 // Repeated render of the same identity and album should not request again.
 mount(args);await flush();assert.equal(requests.length,1);
 mode='slow';mount({...args,albumId:'b'});await flush();assert.equal(gallery.isConnected,false);assert.equal(requests.length,2);
 w.currentJoyfulnestUser={id:'g',familyId:'other',role:'guest'};w.dispatchEvent(new Event('jn-session-change'));
 assert.equal(requests[1][1].signal.aborted,true);delayedResolve(Response.json({photos:[{photoId:'stale',caption:'Private'}],hasMore:false}));await flush();assert.deepEqual(room.children,[anchor]);
 mode='denied';mount({...args,guest:true});await flush();assert.deepEqual(room.children,[anchor]);
 unmount();
});
test('primary and guest entrypoints use the separate gallery adapter; legacy mutation paths are not invoked',()=>{
 for(const f of ['app.js','assets/js/registration.js']){
  const source=readFileSync(new URL('../'+f,import.meta.url),'utf8');
  assert.match(source,/get\("jngallery"\)==="1"/);assert.match(source,/mountSharedAlbumGallery\(\{anchor/);
 }
 const adapter=readFileSync(new URL('../assets/js/v8/hub-shared-gallery.mjs',import.meta.url),'utf8');
 assert.match(adapter,/\/album-media\?/);assert.doesNotMatch(adapter,/\/api\/memories|method:\s*['"](?:DELETE|POST|PATCH)/);
});
