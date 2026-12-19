import test from 'node:test';
import assert from 'node:assert/strict';
import {validateHubPhoto,validateHubPhotoBatch,HUB_PHOTO_LIMITS as L} from '../assets/js/v8/hub-photo-policy.mjs';
import {createHubPhotoQueue} from '../assets/js/v8/hub-photo-queue.mjs';
const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const b=()=>new Blob([webp],{type:'image/webp'});
const file=(name='photo.jpg')=>new File([webp],name,{type:'image/jpeg'});
function addChunk(tag,data){const chunk=Buffer.alloc(8+data.length+(data.length%2));chunk.write(tag);chunk.writeUInt32LE(data.length,4);data.copy(chunk,8);const newBytes=Buffer.concat([webp,chunk]);newBytes.writeUInt32LE(newBytes.length-8,4);return newBytes;}
test('approved Balanced policy and real WebP header',()=>{
 assert.deepEqual(L,{count:9,dimension:1280,targetBytes:200000,maxBytes:250000,totalBytes:2250000,concurrency:2,captionLength:300,sourceBytes:20*1024*1024});
 assert.deepEqual(validateHubPhoto(webp),{mime:'image/webp',width:8,height:6,bytes:webp.length});
});
test('rejects wrong mime, metadata, animated and malformed containers, oversize/overdimension',()=>{
 assert.throws(()=>validateHubPhoto(webp,'image/jpeg'));
 for(const k of ['EXIF','ICCP','XMP ','ANIM','ANMF','JUNK'])assert.throws(()=>validateHubPhoto(addChunk(k,Buffer.from([1,2]))));
 assert.throws(()=>validateHubPhoto(webp.subarray(0,-1)));
 assert.throws(()=>validateHubPhoto(Buffer.alloc(250001)));
 const wide=Buffer.from(webp);wide.writeUInt16LE(1281,26);assert.throws(()=>validateHubPhoto(wide));
 const duplicate=Buffer.concat([webp,webp.subarray(12)]);duplicate.writeUInt32LE(duplicate.length-8,4);assert.throws(()=>validateHubPhoto(duplicate));
});
test('batch count, caption, MIME, ordered results',()=>{
 const p={mime:'image/webp',bytes:webp,caption:'one'};
 assert.equal(validateHubPhotoBatch([p,{...p,caption:'two'}]).photos[1].caption,'two');
 assert.throws(()=>validateHubPhotoBatch([]));
 assert.throws(()=>validateHubPhotoBatch(Array(10).fill(p)));
 assert.throws(()=>validateHubPhotoBatch([{...p,caption:'x'.repeat(301)}]));
 assert.throws(()=>validateHubPhotoBatch([{...p,mime:undefined}]));
});
test('queue concurrency 2; nine max; removal/reordering/caption; compressed output only',async()=>{
 let active=0,peak=0,ids=0,revoked=[];
 const q=createHubPhotoQueue({compress:async()=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,5));active--;return b()},id:()=>String(++ids),createURL:()=> 'blob:'+ids+':'+Math.random(),revokeURL:u=>revoked.push(u)});
 assert.deepEqual(q.add(Array.from({length:10},()=>file())),{accepted:9,rejected:1});
 await q.whenIdle();assert.equal(peak,2);assert.equal(q.snapshot().length,9);
 const first=q.snapshot()[0].id;q.caption(first,'Caption');q.move(first,8);
 const result=q.ready();assert.equal(result[8].caption,'Caption');assert.equal(result[8].id,first);assert.equal(result[8].blob.type,'image/webp');assert.equal('file' in result[8],false);
 assert.equal(q.remove(first),true);assert.equal(revoked.length,1);
 q.dispose();assert.equal(revoked.length,9);assert.throws(()=>q.ready());
});
test('retry, invalid result, clear while compression running',async()=>{
 let calls=0,finish;
 const q=createHubPhotoQueue({compress:async()=>{calls++;if(calls===1)throw Error('failed');if(calls===2)return b();return new Promise(r=>{finish=r;})},createURL:()=> 'blob:retry',revokeURL:()=>{}});
 q.add([file()]);await q.whenIdle();const key=q.snapshot()[0].id;assert.equal(q.snapshot()[0].state,'failed');assert.throws(()=>q.ready());assert.equal(q.retry(key),true);await q.whenIdle();assert.equal(q.ready().length,1);
 q.add([file()]);q.clear();finish(b());await q.whenIdle();assert.equal(q.ready().length,0);
 const wrong=createHubPhotoQueue({compress:async()=>new Blob(['fake'],{type:'image/webp'})});wrong.add([file()]);await wrong.whenIdle();assert.equal(wrong.snapshot()[0].state,'failed');
});
