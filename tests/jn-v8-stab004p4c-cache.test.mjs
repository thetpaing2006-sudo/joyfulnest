import test from 'node:test';import assert from 'node:assert/strict';import {readPersistentMetadata as run} from '../worker/src/photo-v2-metadata-cache.mjs';
const session={role:'owner'},query={};const row={captured_at:'2020-01-01T12:00:00',iso:100,place_name:'private'};
test('disabled delegates unchanged',async()=>assert.equal(await run({enabled:false,read:()=>42}),42));
test('hit skips archive and excludes place',async()=>assert.deepEqual(await run({enabled:true,session,query,gallery:{persistedMetadata:async()=>row},read:()=>assert.fail()}),{photoDate:'2020-01-01',photoTime:'12:00:00',iso:100}));
test('miss writes and rereads',async()=>{let saved=false;assert.equal((await run({enabled:true,session,query,gallery:{persistedMetadata:async()=>saved?row:null,persistMetadata:async()=>saved=true},read:async cb=>{await cb({},{});return {};}})).iso,100);});
test('revoked after hit fails closed',async()=>{let n=0;assert.equal(await run({enabled:true,session,query,gallery:{persistedMetadata:async()=>n++?null:row}}),null);});
test('guest never reads',async()=>assert.equal(await run({enabled:true,session:{role:'guest'},gallery:{persistedMetadata:()=>assert.fail()}}),null));
test('missing schema fails closed',async()=>assert.equal(await run({enabled:true,session,gallery:{persistedMetadata:()=>{throw Error();}}}),null));
