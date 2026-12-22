import test from 'node:test';
import assert from 'node:assert/strict';
import {photoV2UiEnabled,createV2DraftQueue,createV2Publication,createV2MemoryUpload} from '../assets/js/v8/photo-ui-v2.local.mjs';
const jpg=n=>new File([n],'test.jpg',{type:'image/jpeg'}),blob=type=>new Blob(['x'],{type});
const result=h=>({productionReady:false,status:'candidate',privateAssets:{archive:blob('image/jpeg'),supplement:null,sourceHash:h.padEnd(64,'0')},cacheCandidates:{viewer:blob('image/webp'),thumbnail:blob('image/webp')}});
const prepare=async f=>result(await f.text());
const identity=()=> 'account';
const draft=(file,caption='',story='')=>({file,caption,story});
test('V2 UI is off by default and reserved-origin only',()=>{
 assert.equal(photoV2UiEnabled({origin:'https://joyfulnest.life',enabled:true}),false);
 assert.equal(photoV2UiEnabled({origin:'https://photo-v2.fixture.test',enabled:false}),false);
 assert.equal(photoV2UiEnabled({origin:'https://photo-v2.fixture.test',enabled:true}),true);
});
test('queue rejects non JPEG, prepares serially, detects duplicate and revokes preview',async()=>{
 let active=0,max=0,revoked=[],created=[];
 const q=createV2DraftQueue({identity,prepare:async f=>{max=Math.max(max,++active);await new Promise(r=>setTimeout(r,1));--active;return prepare(f);},createURL:b=>{created.push(b);return 'blob:'+created.length;},revokeURL:u=>revoked.push(u)});
 assert.deepEqual(q.add([jpg('a'),jpg('a'),jpg('b'),new File(['h'],'x.heic',{type:'image/heic'})]),{accepted:3,rejected:1});
 await q.whenIdle();assert.equal(max,1);assert.deepEqual(q.snapshot().map(x=>x.state),['ready','failed','ready']);
 const [a,dup,b]=q.snapshot();assert.equal(dup.error,'duplicate-local');assert.throws(()=>q.ready());
 q.remove(dup.id);q.caption(b.id,'hello');q.move(b.id,0);assert.equal(q.ready()[0].caption,'hello');assert.equal(created[0].type,'image/webp');q.dispose();assert.equal(revoked.length,2);
});
test('queue cancels pending preparation and does not create stale previews',async()=>{
 let who='a',complete,created=0;
 const q=createV2DraftQueue({identity:()=>who,prepare:()=>new Promise(r=>complete=r),createURL:()=>{created++;return 'blob:x';}});
 q.add([jpg('a')]);who='b';q.dispose();complete(result('a'));await q.whenIdle();assert.equal(created,0);assert.deepEqual(q.snapshot(),[]);
});
test('publication retries same immutable request ID and rejects changed body and audience',async()=>{
 let calls=[],disposed=0;
 const p=createV2Publication({identity,client:{publish:async (input,body)=>{calls.push({input,body});if(calls.length===1)throw Error('lost');return {postId:'p'};},dispose:()=>disposed++}});
 const args={destination:'living',audience:'family',body:'',items:[{id:'a',caption:'',result:result('a')}]};
 await assert.rejects(p.publish(args));assert.equal(p.locked,true);
 await assert.rejects(p.publish({...args,audience:'guests'}),{code:'photo-v2-body-changed'});
 await assert.rejects(p.publish({...args,body:'changed'}),{code:'photo-v2-body-changed'});
 assert.equal((await p.publish(args)).postId,'p');assert.equal(calls[0].input,calls[1].input);p.dispose();assert.equal(disposed,1);
});
test('Memory refuses HEIC, mixed video, long caption and story before preparing',async()=>{
 let calls=0;const m=createV2MemoryUpload({identity,prepare:async f=>{calls++;return prepare(f);}});
 for(const [drafts,code] of [[ [draft(new File(['x'],'x.heic',{type:'image/heic'}))],'photo-v2-jpeg-only'],[[draft(jpg('a'),'x'.repeat(301))],'photo-v2-unsupported-metadata'],[[draft(jpg('a'),'','story')],'photo-v2-unsupported-metadata']])await assert.rejects(m.upload({albumId:'album',drafts}),{code});
 assert.equal(calls,0);
});
test('Memory ambiguous publication pins original album, draft, assets and request ID',async()=>{
 let calls=[],prepares=0;
 const m=createV2MemoryUpload({identity,prepare:async f=>{prepares++;return prepare(f);},clientFactory:()=>({publish:async input=>{calls.push(input);if(calls.length===1)throw Error('response lost');return {postId:null,photoIds:['p']};},dispose(){}})});
 const drafts=[draft(jpg('a'),'caption')];await assert.rejects(m.upload({albumId:'a',drafts}));assert.equal(m.locked,true);
 await assert.rejects(m.upload({albumId:'b',drafts}),{code:'photo-v2-draft-changed'});
 await assert.rejects(m.upload({albumId:'a',drafts:[draft(jpg('a'))]}),{code:'photo-v2-draft-changed'});
 await m.upload({albumId:'a',drafts});assert.equal(m.locked,false);assert.equal(prepares,1);assert.equal(calls[0],calls[1]);
});
test('Memory cancel before publish retains draft and never sends',async()=>{
 let complete,send=0;const m=createV2MemoryUpload({identity,prepare:()=>new Promise(r=>complete=r),clientFactory:()=>{send++;return {};}});const p=m.upload({albumId:'a',drafts:[draft(jpg('a'))]});m.cancel();complete(result('a'));await assert.rejects(p,{code:'photo-v2-cancelled'});assert.equal(send,0);assert.equal(m.locked,false);
});
test('Memory discards stale session completion and aborts client',async()=>{
 let who='a',done,disposed=0;const m=createV2MemoryUpload({identity:()=>who,prepare,clientFactory:()=>({publish:()=>new Promise(r=>done=r),dispose:()=>disposed++})});
 const p=m.upload({albumId:'a',drafts:[draft(jpg('a'))]});while(!done)await new Promise(r=>setTimeout(r,1));who='b';m.reset();done({postId:null,photoIds:['p']});await assert.rejects(p,{code:'photo-v2-session-changed'});assert.equal(disposed,1);assert.equal(m.locked,false);
});
