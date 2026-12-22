// Offline schema-only snapshot from approved 08G-R2 production baseline + 0022.
// No production rows, calls, account credentials or filesystem DB.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {verifyPhotoV2Schema,verifyPhotoV2CleanupBaseline} from '../worker/src/photo-v2-schema-readiness.mjs';
import {createPhotoV2Publication} from '../worker/src/photo-v2-publication.mjs';
export function migratedFixture(t,{history=true}={}){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec('PRAGMA foreign_keys=ON');
 for(const r of JSON.parse(readFileSync(new URL('./fixtures/photo-v2-0022-schema.json',import.meta.url),'utf8')))db.exec(r.sql);
 if(history)db.exec(readFileSync(new URL('../worker/reviews/08h887-r2a-0023.review.sql',import.meta.url),'utf8'));
 db.exec("INSERT INTO shard_registry(id,binding_name,status) VALUES('shard_001','DB','active')");
 const calls={schema:0,batch:0,publicationBatch:0};
 let beforeBatch=null;
 const bound=new WeakMap();
 const wrap={prepare(sql){
  if(sql.includes('FROM sqlite_schema'))calls.schema++;
  return {bind(...args){
   const run=()=>({success:true,meta:{changes:Number(db.prepare(sql).run(...args).changes)}});
   const s={first:async()=>db.prepare(sql).get(...args)??null,all:async()=>({success:true,results:db.prepare(sql).all(...args)}),run:async()=>run()};
   bound.set(s,{run,sql});return s;
  }};
 },async batch(stmts){
  calls.batch++;
  if(stmts.length&&bound.get(stmts[0])?.sql.startsWith('INSERT INTO photo_v2_batches')){calls.publicationBatch++;if(beforeBatch)beforeBatch();}
  db.exec('BEGIN IMMEDIATE');
  try{const result=stmts.map(s=>bound.get(s).run());db.exec('COMMIT');return result;}
  catch(e){db.exec('ROLLBACK');throw e;}
 }};
 return {db,wrap,calls,async verify(){assert.equal(await (history?verifyPhotoV2Schema:verifyPhotoV2CleanupBaseline)(wrap),true);},
  setBeforeBatch(fn){beforeBatch=fn;},publication:opts=>createPhotoV2Publication({enabled:true,db:wrap,...opts})};
}
