import test from 'node:test';
import assert from 'node:assert/strict';
import {findDuplicateArchiveIndices as lookup}
 from './photo-v2-publication.mjs';

const A='a'.repeat(64);
const B='b'.repeat(64);
const C='c'.repeat(64);

function fixture(){
 const calls=[];
 const rows=new Set([
  `family-a:${A}`,
  `family-b:${B}`
 ]);
 const db={
  prepare(sql){
   assert.equal(sql,
    'SELECT 1 FROM photo_v2_photos WHERE family_id=? AND archive_sha256=?');
   return {
    bind(family,sha){
     calls.push([family,sha]);
     return {
      async first(){
       return rows.has(`${family}:${sha}`)?{ok:1}:null;
      }
     };
    }
   };
  }
 };
 return {db,calls};
}

test('returns exact duplicate indices',async()=>{
 const {db}=fixture();
 assert.deepEqual(await lookup(db,'family-a',[B,A,C,A]),[1,3]);
});

test('isolates families',async()=>{
 const {db}=fixture();
 assert.deepEqual(await lookup(db,'family-a',[B]),[]);
 assert.deepEqual(await lookup(db,'family-b',[B]),[0]);
});

test('returns empty list when no match',async()=>{
 const {db}=fixture();
 assert.deepEqual(await lookup(db,'family-a',[C]),[]);
});

test('preserves input order',async()=>{
 const {db,calls}=fixture();
 await lookup(db,'family-a',[C,A,B]);
 assert.deepEqual(calls,[
  ['family-a',C],['family-a',A],['family-a',B]
 ]);
});

test('rejects malformed inputs before DB reads',async()=>{
 const {db,calls}=fixture();
 for(const [family,hashes] of [
  ['', [A]],
  ['family-a', []],
  ['family-a', ['invalid']],
  ['family-a', Array(10).fill(A)],
  ['family-a', null]
 ]){
  await assert.rejects(
   lookup(db,family,hashes),
   {code:'invalid-duplicate-lookup'}
  );
 }
 assert.equal(calls.length,0);
});

test('database failure propagates',async()=>{
 const db={prepare(){throw Error('database unavailable')}};
 await assert.rejects(
  lookup(db,'family-a',[A]),
  /database unavailable/
 );
});
