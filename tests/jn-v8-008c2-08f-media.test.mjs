import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseVideoRange,serveDriveVideo} from '../worker/src/video-range.mjs';
import {createPhotoV2EdgeReader} from '../worker/src/photo-v2-edge-cache.mjs';
import {createExactV2RegenerationPlanner} from '../worker/src/photo-v2-cache-lifecycle.mjs';
import {probePhotoDevice} from '../assets/js/v8/photo-device-probe.mjs';
import {photoKey} from '../worker/src/photo-r2-pilot.js';
const media={mime_type:'video/mp4',file_name:'clip.mp4'},request=range=>new Request('https://fixture.test/video',{headers:range===undefined?{}:{Range:range}});
const sha=b=>createHash('sha256').update(b).digest('hex');
const response=(start,end,total=100)=>new Response(new Uint8Array(end-start+1),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':`bytes ${start}-${end}/${total}`,'Content-Length':String(end-start+1)}});
test('08F strict single-range parser supports open, closed and suffix; rejects multiple and invalid ranges',()=>{
 for(const r of ['bytes=0-','bytes=0-1','bytes=-10'])assert.equal(parseVideoRange(r).header,r);
 for(const r of ['bytes=0-1,4-8','bytes=10-1','bytes=-0','bytes=-','items=0-1','bytes=9999999999999999-'])assert.equal(parseVideoRange(r),false);
});
test('08F Drive video streams exact Range, no cache, same-origin and no provider headers',async()=>{
 for(const [range,start,end] of [['bytes=0-1',0,1],['bytes=20-',20,99],['bytes=-8',92,99]]){
  const r=await serveDriveVideo({request:request(range),media,fetchDrive:async sent=>{assert.equal(sent,range);return response(start,end);},revalidate:async()=>true});
  assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),`bytes ${start}-${end}/100`);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal((await r.arrayBuffer()).byteLength,end-start+1);
 }
});
test('08F invalid range no provider call; 416 valid Content-Range propagated without provider error body',async()=>{
 let calls=0;const args={media,fetchDrive:async()=>{calls++;return new Response('private provider error',{status:416,headers:{'Content-Range':'bytes */100'}});},revalidate:async()=>true};
 assert.equal((await serveDriveVideo({...args,request:request('bytes=0-1,2-3')})).status,416);assert.equal(calls,0);
 const r=await serveDriveVideo({...args,request:request('bytes=101-')});assert.equal(r.status,416);assert.equal(r.headers.get('Content-Range'),'bytes */100');assert.ok(!(await r.text()).includes('private provider error'));
});
test('08F upstream ignored range, wrong partial bounds, foreign content or encoding denied',async()=>{
 for(const upstream of [new Response(new Uint8Array(100),{headers:{'Content-Type':'video/mp4'}}),response(1,2),new Response('html',{status:206,headers:{'Content-Type':'text/html','Content-Range':'bytes 0-1/100'}}),new Response(new Uint8Array(2),{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-1/100','Content-Encoding':'gzip'}})]){
  assert.equal((await serveDriveVideo({request:request('bytes=0-1'),media,fetchDrive:async()=>upstream,revalidate:async()=>true})).status,502);
 }
});
test('08F video scope revocation after provider response cancels body and returns no media',async()=>{
 let cancelled=0;const stream=new ReadableStream({cancel(){cancelled++;}});
 const r=await serveDriveVideo({request:request('bytes=0-1'),media,fetchDrive:async()=>new Response(stream,{status:206,headers:{'Content-Type':'video/mp4','Content-Range':'bytes 0-1/100'}}),revalidate:async()=>false});
 assert.equal(r.status,404);assert.equal(cancelled,1);
});
test('08F full video and provider throttling remain streaming/no-store',async()=>{
 const r=await serveDriveVideo({request:request(),media,fetchDrive:async range=>{assert.equal(range,null);return new Response(new Uint8Array(3),{headers:{'Content-Type':'video/mp4'}});},revalidate:async()=>true});
 assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
 const limited=await serveDriveVideo({request:request('bytes=0-1'),media,fetchDrive:async()=>new Response('provider',{status:429,headers:{'Retry-After':'7'}}),revalidate:async()=>true});
 assert.equal(limited.status,429);assert.equal(limited.headers.get('Retry-After'),'7');
});
const jpg=Buffer.from(readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8').match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const webp=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
webp.writeUInt16LE(32,26);webp.writeUInt16LE(24,28);
const makeProof=(kind='viewer',bytes=webp,expiresAt=Date.now()+600000)=>({familyId:'f',photoId:'p',driveFileId:'d',kind,mime:'image/webp',size:bytes.length,sha256:sha(bytes),expiresAt,key:photoKey('f','p',kind,'d')});
test('08F private Edge cache default off, separate viewer/thumb, hit avoids R2, expiry fails closed',async()=>{
 const entries=new Map(),calls=[];let now=1000;
 const cache={match:async req=>entries.get(req.url)?.clone(),put:async(req,res)=>entries.set(req.url,res.clone()),delete:async req=>entries.delete(req.url)};
 const readR2=async p=>{calls.push(p.kind);return new Blob([webp],{type:'image/webp'});};
 assert.throws(()=>createPhotoV2EdgeReader({enabled:true,origin:'https://joyfulnest.life',cache,readR2}),/disabled/);
 const read=createPhotoV2EdgeReader({enabled:true,origin:'https://photo-v2.fixture.test',cache,readR2,clock:()=>now});
 const p=makeProof('viewer',webp,601000);assert.ok(await read(p));assert.ok(await read(p));assert.deepEqual(calls,['viewer']);
 assert.ok(await read(makeProof('thumbnail',webp,601000)));assert.equal(entries.size,2);assert.ok([...entries.keys()].every(k=>!k.includes('/f/p/')));
 now=302000;assert.ok(await read(p));assert.equal(calls.length,3);
 now=601000;assert.equal(await read(p),null);assert.equal(calls.length,3);
});
test('08F corrupted cache falls back to independently validated R2, rejects forged keys/raw roles',async()=>{
 let n=0,removed=0;const p=makeProof();
 const cache={match:async()=>new Response(new Uint8Array(p.size),{headers:{'Content-Type':p.mime,'Content-Length':String(p.size),'X-JN-Internal-Expires':String(p.expiresAt)}}),put:async()=>{},delete:async()=>{removed++;}};
 const read=createPhotoV2EdgeReader({enabled:true,origin:'https://photo-v2.fixture.test',cache,readR2:async()=>{n++;return new Blob([webp],{type:p.mime});}});
 assert.ok(await read(p));assert.equal(removed,1);assert.equal(n,1);
 assert.equal(await read({...p,kind:'archive'}),null);assert.equal(await read({...p,key:'families/other/p/viewer/d'}),null);assert.equal(n,1);
});
test('08F regeneration returns only exact canonical derivative, never changed archive/hash or raw bytes',async()=>{
 const proof=makeProof(),archive={familyId:'f',photoId:'p',driveFileId:'d',mime:'image/jpeg',size:jpg.length,sha256:sha(jpg)},source=new Blob([jpg],{type:'image/jpeg'});
 const planner=createExactV2RegenerationPlanner({enabled:true,readArchive:async()=>source,renderCandidate:async(b,options)=>{assert.equal(b,source);assert.equal(options.kind,'viewer');return new Blob([webp],{type:'image/webp'});}});
 const out=await planner({proof,archive,revalidate:async()=>true});assert.equal(out.status,'verified-exact-candidate');assert.equal(out.blob.type,'image/webp');assert.equal(out.blob.size,webp.length);
 const changed=await planner({proof:{...proof,sha256:'a'.repeat(64)},archive,revalidate:async()=>true});assert.equal(changed.status,'requires-version-review');assert.equal(changed.blob,undefined);
 assert.equal(await planner({proof,archive:{...archive,sha256:'b'.repeat(64)},revalidate:async()=>true}),null);
 assert.equal(await planner({proof,archive,revalidate:async()=>false}),null);
});
test('08F device probe JPEG verifies actual dimensions without claiming upload readiness; HEIF remains held',async()=>{
 let closed=0;
 const result=await probePhotoDevice(new Blob([jpg]),{bitmapFactory:async()=>({width:32,height:24,close(){closed++;}})});
 assert.equal(result.orientationVerified,true);assert.equal(result.publishSupported,false);assert.equal(closed,1);
 const heif=new Blob([Buffer.from('0000ftypheic')]);const h=await probePhotoDevice(heif,{bitmapFactory:async()=>({width:32,height:24,close(){closed++;}})});
 assert.equal(h.format,'heif');assert.equal(h.orientationVerified,false);assert.equal(h.publishSupported,false);assert.equal(closed,2);
});
test('08F Living Room video card uses post-scoped route, native inline controls and session disposal',()=>{
 const code=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const block=code.slice(code.indexOf('const hubVideos=new Set();'),code.indexOf('function renderFamilyHubPosts('));
 assert.match(block,/\/api\/family\/hub\/post-media\?postId=/);assert.match(block,/video\.playsInline=true/);assert.match(block,/video\.preload="none"/);
 assert.match(block,/removeAttribute\("src"\)/);assert.match(block,/jn-session-expired/);
 assert.doesNotMatch(block,/\/api\/memories\//);
});
test('08F orientation probe checks all EXIF axis cases, rejects unrotated dimensions for orientation six',async()=>{
 function orient(n){
  const t=Buffer.alloc(26);t.write('II');t.writeUInt16LE(42,2);t.writeUInt32LE(8,4);t.writeUInt16LE(1,8);t.writeUInt16LE(0x112,10);t.writeUInt16LE(3,12);t.writeUInt32LE(1,14);t.writeUInt16LE(n,18);
  const exif=Buffer.concat([Buffer.from('Exif\0\0'),t]),length=Buffer.alloc(2);length.writeUInt16BE(exif.length+2);
  return new Blob([jpg.subarray(0,2),Buffer.from([255,225]),length,exif,jpg.subarray(2)],{type:'image/jpeg'});
 }
 for(let n=1;n<=8;n++){
  const swap=n>=5;const r=await probePhotoDevice(orient(n),{bitmapFactory:async(_,opts)=>{assert.equal(opts.imageOrientation,'from-image');return {width:swap?24:32,height:swap?32:24,close(){}};}});
  assert.equal(r.orientation,n);assert.equal(r.orientationVerified,true);assert.equal(r.publishSupported,false);
 }
 const bad=await probePhotoDevice(orient(6),{bitmapFactory:async()=>({width:32,height:24,close(){}})});
 assert.equal(bad.orientationVerified,false);
});
