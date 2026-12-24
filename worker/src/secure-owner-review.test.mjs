import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createOwnerReviewRequest,decideOwnerReview,assertOwnerReviewApproval,expireOwnerReviewRequests,cleanupOwnerReviewRequest,listOwnerReviewRequests} from './secure-owner-review.mjs';

function setup(){
 const raw=new DatabaseSync(':memory:');
 raw.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 raw.exec('CREATE TABLE photo_v2_recovery_locks(family_id TEXT PRIMARY KEY);');
 raw.exec(readFileSync(new URL('../migrations/0025_secure_owner_review.sql',import.meta.url),'utf8'));
 for(const [id,email] of [['owner','owner@example.test'],['parent','parent@example.test'],['foreign','foreign@example.test']])raw.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,status,created_at) VALUES(?,?,?,?,?,'active',?)").run(id,email,id,'x','x','2026-01-01T00:00:00.000Z');
 raw.prepare("INSERT INTO families(id,name,created_at) VALUES('family','Family','2026-01-01T00:00:00.000Z'),('other','Other','2026-01-01T00:00:00.000Z')").run();
 raw.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES('mo','family','owner','owner','active','2026-01-01T00:00:00.000Z'),('mp','family','parent','parent','active','2026-01-01T00:00:00.000Z'),('mf','other','foreign','owner','active','2026-01-01T00:00:00.000Z')").run();
 for(const [id,user,family] of [['so','owner','family'],['sp','parent','family'],['sf','foreign','other']])raw.prepare("INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)").run(id,user,family,id,'2099-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z');
 const db={prepare(sql){return {bind(...args){return {first:async()=>raw.prepare(sql).get(...args),all:async()=>({success:true,results:raw.prepare(sql).all(...args)}),run:async()=>({success:true,meta:{changes:Number(raw.prepare(sql).run(...args).changes)}})}}}}};
 return {raw,db,owner:{family_id:'family',user_id:'owner',session_id:'so',role:'owner'},parent:{family_id:'family',user_id:'parent',session_id:'sp',role:'parent'},foreign:{family_id:'other',user_id:'foreign',session_id:'sf',role:'owner'}};
}
const base={requestId:'review-1',destination:'photo-v2',stagedBatchId:'batch-1',stagedPhotoId:'photo-1',position:0,archiveSha256:'a'.repeat(64),archiveBytes:1000,mimeType:'image/jpeg',policyVersion:'photo-v2-policy-1',moderationReason:'uncertain-content',routeHash:'r'.repeat(64),manifestHash:'m'.repeat(64),payloadHash:'p'.repeat(64)};
const clock=()=>Date.parse('2026-12-24T00:00:00.000Z');

test('creates privately, allows same-family parent request, and is idempotent',async()=>{
 const x=setup();const first=await createOwnerReviewRequest({db:x.db,session:x.parent,input:base,clock});assert.equal(first.created,true);const retry=await createOwnerReviewRequest({db:x.db,session:x.parent,input:base,clock});assert.equal(retry.reused,true);assert.equal((await listOwnerReviewRequests({db:x.db,session:x.owner})).length,1);
 await assert.rejects(()=>createOwnerReviewRequest({db:x.db,session:{...x.foreign,family_id:'family'},input:{...base,requestId:'review-foreign'} ,clock}),e=>e.code==='owner-review-forbidden');
});
test('owner decision is same-family, idempotent, and exact identity is required at publication',async()=>{
 const x=setup();await createOwnerReviewRequest({db:x.db,session:x.parent,input:base,clock});const decided=await decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'approved',decisionId:'decision-1',decisionHash:'d'.repeat(64),clock});assert.equal(decided.request.status,'approved');const retry=await decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'approved',decisionId:'decision-1',decisionHash:'d'.repeat(64),clock});assert.equal(retry.reused,true);await assertOwnerReviewApproval({db:x.db,session:x.owner,requestId:base.requestId,identity:base,clock});await assert.rejects(()=>assertOwnerReviewApproval({db:x.db,session:x.owner,requestId:base.requestId,identity:{...base,archiveSha256:'b'.repeat(64)},clock}),e=>e.code==='owner-review-identity-mismatch');
});
test('conflicting decision and owner revocation fail closed',async()=>{
 const x=setup();await createOwnerReviewRequest({db:x.db,session:x.parent,input:base,clock});await decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'rejected',decisionId:'decision-2',decisionHash:'e'.repeat(64),clock});await assert.rejects(()=>decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'approved',decisionId:'decision-3',decisionHash:'f'.repeat(64),clock}),e=>e.code==='owner-review-decision-conflict');x.raw.prepare("UPDATE family_members SET status='removed' WHERE user_id='owner'").run();await assert.rejects(()=>listOwnerReviewRequests({db:x.db,session:x.owner}),e=>e.code==='owner-review-forbidden');
});
test('expiry and cleanup are bounded and retryable',async()=>{
 const x=setup();const old={...base,requestId:'review-old'};await createOwnerReviewRequest({db:x.db,session:x.parent,input:old,clock:()=>Date.parse('2026-01-01T00:00:00.000Z'),ttlMs:60000});assert.equal((await expireOwnerReviewRequests({db:x.db,clock:()=>Date.parse('2026-01-02T00:00:00.000Z')})).expired,1);assert.equal((await cleanupOwnerReviewRequest({db:x.db,requestId:old.requestId,clock})).cleaned,true);assert.equal((await cleanupOwnerReviewRequest({db:x.db,requestId:old.requestId,clock})).cleaned,false);
});
