import test from 'node:test';import assert from 'node:assert/strict';import {readPersistentMetadata as run} from '../worker/src/photo-v2-metadata-cache.mjs';
const row={iso:100,place_name:'Yangon',place_source:'automatic',location_hidden:0,geo_dataset_version:'1.0.0'};
const call=(r,allowed,read=()=>assert.fail())=>run({enabled:true,session:{role:'owner'},query:{},gallery:{persistedMetadata:async()=>r},placeAllowed:allowed,read});
test('geo cache hit skips Drive',async()=>assert.deepEqual(await call(row,async()=>true),{iso:100,placeName:'Yangon'}));
test('disabled permission hides cached place',async()=>assert.deepEqual(await call(row,async()=>false),{iso:100}));
test('hidden location never refreshes or displays',async()=>assert.deepEqual(await call({...row,location_hidden:1},async()=>true),{iso:100}));
test('manual place survives dataset change',async()=>assert.deepEqual(await call({...row,place_source:'manual',geo_dataset_version:null},async()=>true),{iso:100,placeName:'Yangon'}));
test('revoked permission suppresses response',async()=>{let n=0;assert.deepEqual(await call(row,async()=>n++===0),{iso:100});});
test('missing place persists and rereads',async()=>{let r={...row,place_name:null};const out=await run({enabled:true,session:{role:'owner'},query:{},placeAllowed:async()=>true,gallery:{persistedMetadata:async()=>r,persistMetadata:async()=>true,persistPlace:async(p,q,proof,place)=>{r={...row,place_name:place};return true;}},read:async(meta,place)=>{await meta({},{});await place({},'Mandalay');return {};}});assert.equal(out.placeName,'Mandalay');});
