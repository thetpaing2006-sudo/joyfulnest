import test from 'node:test';
import {migratedFixture} from './photo-v2-0022-double.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../worker/src/index.js';
import {registerLocalPhotoV2ProviderFixture,handleLocalPhotoV2Fixture,
 PHOTO_V2_FIXTURE_ORIGIN as origin,PHOTO_V2_FIXTURE_BASE as base} from '../worker/src/photo-v2-fixture-bridge.mjs';
import {buildPhotoTransportV2} from '../assets/js/v8/photo-transport-v2.mjs';
import {encodePhotoPublicationWireV2} from '../assets/js/v8/photo-transport-wire-v2.mjs';
import {cleanMetadataFreeDisplayJpeg} from '../assets/js/v8/photo-exif.mjs';
const jpeg=Buffer.from(readFileSync(new URL('./jn-v8-008c2-08a2-exif.test.mjs',import.meta.url),'utf8').match(/const JPEG=Buffer.from\('([^']+)'/)[1],'base64');
const actor={family_id:'family1',user_id:'user1',role:'parent',session_id:'s1'};
async function form(){
 const clean=cleanMetadataFreeDisplayJpeg(jpeg,{width:32,height:24}).bytes;
 const d=new Blob([clean],{type:'image/jpeg'});
 const input=await buildPhotoTransportV2({destination:'living',requestId:'req1',items:[{result:{productionReady:false,status:'review',privateAssets:{archive:new Blob([jpeg],{type:'image/jpeg'}),supplement:null},cacheCandidates:{viewer:d,thumbnail:d}},caption:'photo'}]});
 return encodePhotoPublicationWireV2(input,'Moment');
}
function fixture(){
 const hits={db:0,auth:0,external:0,publish:0,gallery:0};
 const fail=()=>{hits.external++;throw Error('unexpected external call');};
 const env={DB:{prepare(sql){hits.db++;assert.match(sql,/FROM family_members m JOIN users u/);return {bind(){return {first:async()=>({family_id:'family1',role:'parent',status:'active',user_status:'active',primaries:1,permissions:null,locked:1})};}};}},PHOTOS:{get:fail,put:fail}};
 const gallery={albumPage:async()=>{hits.gallery++;return {photos:[],hasMore:false};},postPage:async()=>null,saveToMemories:fail,readMedia:async()=>null};
 const opts={enabled:true,familyId:'family1',journalNamespace:{idFromName:fail,get:fail},decrypt:fail,oauthFetcher:fail,driveFetcher:fail,approveArchive:fail,publishVerified:()=>{hits.publish++;throw Error('unexpected publication');},gallery};
 const req=(path,{host=origin,from=origin,method='POST',body}={})=>new Request(host+base+path,{method,headers:from?{Origin:from}:{},...(body?{body}:{})});
 const send=(path,options,session=actor,target=env)=>handleLocalPhotoV2Fixture(req(path,options),target,async()=>{hits.auth++;return session;});
 return {env,opts,hits,req,send};
}
test('08H.2 explicit registration rejects missing dependencies or duplicate environment',t=>{
 const h=fixture();
 for(const o of [{enabled:false},{oauthFetcher:null},{driveFetcher:null},{journalNamespace:null},{gallery:{}},{publishVerified:null},{familyId:'bad family'}])
  assert.throws(()=>registerLocalPhotoV2ProviderFixture(h.env,{...h.opts,...o}),/Invalid local provider/);
 const uninstall=registerLocalPhotoV2ProviderFixture(h.env,h.opts);t.after(uninstall);
 assert.throws(()=>registerLocalPhotoV2ProviderFixture(h.env,h.opts),/Invalid local provider/);
 assert.deepEqual(h.hits,{db:0,auth:0,external:0,publish:0,gallery:0});
});
test('08H.2 no registration, production/lookalike origins and stage remain unavailable',async t=>{
 const h=fixture();
 const flags={...h.env,PHOTO_V2_ENABLED:'true',PHOTO_V2_FIXTURE:'true'};
 const ctx={waitUntil(){throw Error('unexpected event dispatch');}};
 assert.equal((await worker.fetch(h.req('publish'),flags,ctx)).status,404);
 const uninstall=registerLocalPhotoV2ProviderFixture(h.env,h.opts);t.after(uninstall);
 for(const host of ['https://joyfulnest.life','https://photo-v2.fixture.test.evil.test'])
  assert.equal((await worker.fetch(h.req('publish',{host}),h.env,ctx)).status,404);
 assert.equal((await h.send('stage')).status,404);
 assert.equal((await h.send('publish?debug=1')).status,404);
 assert.equal((await h.send('publish',{},actor,{...h.env})).status,404);
 uninstall();assert.equal((await h.send('publish')).status,404);
 assert.deepEqual(h.hits,{db:0,auth:0,external:0,publish:0,gallery:0});
});
test('08H.2 origin and session scope reject before provider, guest only reads',async t=>{
 const h=fixture(),uninstall=registerLocalPhotoV2ProviderFixture(h.env,h.opts);t.after(uninstall);
 assert.equal((await h.send('publish',{from:'https://other.test'})).status,403);
 assert.equal((await h.send('publish',{},null)).status,401);
 assert.equal((await h.send('publish',{}, {...actor,role:'guest'})).status,403);
 assert.equal((await h.send('publish',{}, {...actor,family_id:'other'})).status,403);
 const response=await h.send('album?albumId=a1',{method:'GET'},{...actor,role:'guest'});
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{photos:[],hasMore:false,productionReady:false});
 assert.equal(h.hits.gallery,1);assert.equal(h.hits.db,0);assert.equal(h.hits.external,0);assert.equal(h.hits.publish,0);
});
test('08H.3 legacy schema fails closed before journal or provider',async t=>{
 const h=fixture(),uninstall=registerLocalPhotoV2ProviderFixture(h.env,h.opts);t.after(uninstall);
 const r=await h.send('publish',{body:await form()});
 assert.equal(r.status,503);assert.equal(h.hits.db,1);
 assert.equal(h.hits.external,0);assert.equal(h.hits.publish,0);
 assert.equal(r.headers.get('cache-control'),'private, no-store');
});

test('08H.3 approved schema reaches actual recovery guard before provider operations',async t=>{
 const h=fixture(),m=migratedFixture(t);
 m.db.exec(`INSERT INTO families(id,name,created_at) VALUES('family1','Family','now'),('other','Other','now');
 INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('user1','fixture@example.test','Parent','fixture','fixture','now');
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('m1','family1','user1','parent','now');
 INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('s1','user1','family1','fixture','2099-01-01','now');
 INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES('r1','i1','user1','family1','other',0,'now','now','now');`);
 h.env.DB=m.wrap;
 const uninstall=registerLocalPhotoV2ProviderFixture(h.env,h.opts);t.after(uninstall);
 const r=await h.send('publish',{body:await form()});
 assert.equal(r.status,403);assert.equal(m.calls.schema,1);
 assert.equal(h.hits.external,0);assert.equal(h.hits.publish,0);assert.equal(m.calls.batch,0);
});
