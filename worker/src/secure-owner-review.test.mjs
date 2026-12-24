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
 raw.exec(readFileSync(new URL('../migrations/0026_owner_review_staging_intents.sql',import.meta.url),'utf8'));

 raw.exec(`
  CREATE TRIGGER test_owner_review_attached_intent
  AFTER INSERT ON owner_review_requests
  BEGIN
   INSERT INTO owner_review_staging_intents (
    request_id,
    family_id,
    requester_user_id,
    archive_sha256,
    archive_bytes,
    identity_hash,
    state,
    created_at,
    updated_at
   ) VALUES (
    NEW.request_id,
    NEW.family_id,
    NEW.requester_user_id,
    NEW.archive_sha256,
    NEW.archive_bytes,
    lower(hex(zeroblob(32))),
    'writing',
    NEW.created_at,
    NEW.created_at
   );

   UPDATE owner_review_staging_intents
   SET state='verified'
   WHERE request_id=NEW.request_id;

   UPDATE owner_review_staging_intents
   SET state='attached'
   WHERE request_id=NEW.request_id;
  END;
 `);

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
 const x=setup();await createOwnerReviewRequest({db:x.db,session:x.parent,input:base,clock});const decided=await decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'approved',decisionId:'decision-1',decisionHash:'d'.repeat(64),clock});assert.equal(decided.request.status,'approved');const retry=await decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'approved',decisionId:'decision-1',decisionHash:'d'.repeat(64),clock});assert.equal(retry.reused,true);await assertOwnerReviewApproval({db:x.db,session:x.parent,requestId:base.requestId,identity:base,clock});await assert.rejects(()=>assertOwnerReviewApproval({db:x.db,session:x.parent,requestId:base.requestId,identity:{...base,archiveSha256:'b'.repeat(64)},clock}),e=>e.code==='owner-review-identity-mismatch');
});
test('conflicting decision and owner revocation fail closed',async()=>{
 const x=setup();await createOwnerReviewRequest({db:x.db,session:x.parent,input:base,clock});await decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'rejected',decisionId:'decision-2',decisionHash:'e'.repeat(64),clock});await assert.rejects(()=>decideOwnerReview({db:x.db,session:x.owner,requestId:base.requestId,decision:'approved',decisionId:'decision-3',decisionHash:'f'.repeat(64),clock}),e=>e.code==='owner-review-decision-conflict');x.raw.prepare("UPDATE family_members SET status='removed' WHERE user_id='owner'").run();await assert.rejects(()=>listOwnerReviewRequests({db:x.db,session:x.owner}),e=>e.code==='owner-review-forbidden');
});
test('expiry and cleanup are bounded and retryable',async()=>{
 const x=setup();const old={...base,requestId:'review-old'};await createOwnerReviewRequest({db:x.db,session:x.parent,input:old,clock:()=>Date.parse('2026-01-01T00:00:00.000Z'),ttlMs:60000});assert.equal((await expireOwnerReviewRequests({db:x.db,clock:()=>Date.parse('2026-01-02T00:00:00.000Z')})).expired,1);
 const cleanupStatus=()=>x.db.prepare(
  'SELECT status FROM owner_review_requests WHERE request_id=?'
 ).bind(old.requestId).first();

 const cleanupArgs={
  db:x.db,requestId:old.requestId,clock
 };

 // No storage adapter: cleanup must fail closed.
 await assert.rejects(
  cleanupOwnerReviewRequest(cleanupArgs),
  /owner-review-cleanup-storage-required/
 );

 assert.equal((await cleanupStatus()).status,'expired');

 // Failed removal verification must preserve the terminal status.
 await assert.rejects(
  cleanupOwnerReviewRequest({
   ...cleanupArgs,
   staging:{remove:async()=>({verified:false})}
  }),
  /owner-review-cleanup-not-verified/
 );

 assert.equal((await cleanupStatus()).status,'expired');

 // Simulate verified storage removal.
 let cleanupCalls=0;

 const cleanupStaging={
  remove:async identity=>{
   cleanupCalls++;

   assert.equal(identity.familyId,'family');
   assert.equal(identity.requestId,old.requestId);
   assert.equal(identity.sha256,old.archiveSha256);
   assert.equal(identity.size,old.archiveBytes);

   return {verified:true,alreadyAbsent:false};
  }
 };

 const cleanupResult=await cleanupOwnerReviewRequest({
  ...cleanupArgs,staging:cleanupStaging
 });

 assert.equal(cleanupResult.cleaned,true);
 assert.match(cleanupResult.receiptHash,/^[a-f0-9]{64}$/);
 assert.equal((await cleanupStatus()).status,'cleaned');

 // MOD-003G.11B: completed cleanup replay.
 {
  let unexpectedDeletes=0;

  const replay=await cleanupOwnerReviewRequest({
   ...cleanupArgs,
   staging:{
    remove:async()=>{
     unexpectedDeletes++;
     throw Error('unexpected-storage-deletion');
    }
   }
  });

  assert.equal(replay.cleaned,false);
  assert.equal(replay.recovered,false);
  assert.equal(unexpectedDeletes,0);
  assert.equal((await cleanupStatus()).status,'cleaned');
 }


 // Repeated cleanup must not remove storage again.
 assert.equal((await cleanupOwnerReviewRequest({
  ...cleanupArgs,staging:cleanupStaging
 })).cleaned,false);

 assert.equal(cleanupCalls,1);

});

test('approval cannot be reused by another same-family uploader',async()=>{
 const x=setup();
 await createOwnerReviewRequest({
  db:x.db,session:x.parent,input:base,clock
 });
 await decideOwnerReview({
  db:x.db,session:x.owner,requestId:base.requestId,
  decision:'approved',decisionId:'decision-binding',
  decisionHash:'d'.repeat(64),clock
 });
 await assertOwnerReviewApproval({
  db:x.db,session:x.parent,
  requestId:base.requestId,identity:base,clock
 });
 for(const session of [x.owner,x.foreign]){
  await assert.rejects(()=>assertOwnerReviewApproval({
   db:x.db,session,requestId:base.requestId,
   identity:base,clock
  }),e=>e.code==='owner-review-not-approved');
 }
});

test('MOD-003G cleanup never removes pending or approved media',async()=>{
 const x=setup();

 const input={
  ...base,
  requestId:'review-cleanup-protected'
 };

 await createOwnerReviewRequest({
  db:x.db,
  session:x.parent,
  input,
  clock
 });

 let removalCalls=0;

 const staging={
  remove:async()=>{
   removalCalls++;
   return {verified:true};
  }
 };

 const args={
  db:x.db,
  requestId:input.requestId,
  staging,
  clock
 };

 // Pending media must remain available for review.
 assert.equal(
  (await cleanupOwnerReviewRequest(args)).cleaned,
  false
 );

 assert.equal(removalCalls,0);

 await decideOwnerReview({
  db:x.db,
  session:x.owner,
  requestId:input.requestId,
  decision:'approved',
  decisionId:'cleanup-protection-decision',
  decisionHash:'a'.repeat(64),
  clock
 });

 // Approved media must remain available for publication retry.
 assert.equal(
  (await cleanupOwnerReviewRequest(args)).cleaned,
  false
 );

 assert.equal(removalCalls,0);

 // Unknown review must never trigger storage removal.
 assert.equal(
  (await cleanupOwnerReviewRequest({
   ...args,requestId:'review-not-found'
  })).cleaned,
  false
 );

 assert.equal(removalCalls,0);
});

test('MOD-003G restaging permits new and matching pending requests only',async()=>{
 const {assertOwnerReviewStagingAllowed:guard}=
  await import('./secure-owner-review.mjs');

 const x=setup();
 const input={...base,requestId:'review-restaging-1'};
 const args={db:x.db,session:x.parent,input,clock};

 assert.deepEqual(await guard(args),{
  allowed:true,existing:false
 });

 await createOwnerReviewRequest(args);

 assert.deepEqual(await guard(args),{
  allowed:true,existing:true
 });

 await assert.rejects(
  guard({
   ...args,
   input:{...input,archiveSha256:'b'.repeat(64)}
  }),
  /owner-review-identity-mismatch/
 );

 await assert.rejects(
  guard({...args,session:x.owner}),
  /owner-review-identity-mismatch/
 );

 await assert.rejects(
  guard({
   ...args,
   clock:()=>clock()+8*86400000
  }),
  /owner-review-restaging-denied/
 );
});

for(const verdict of ['approved','rejected']){
 test('MOD-003G restaging denies '+verdict+' review',async()=>{
  const {assertOwnerReviewStagingAllowed:guard}=
   await import('./secure-owner-review.mjs');

  const x=setup();
  const input={...base,requestId:'review-restaging-'+verdict};
  const args={db:x.db,session:x.parent,input,clock};

  await createOwnerReviewRequest(args);

  await decideOwnerReview({
   db:x.db,session:x.owner,
   requestId:input.requestId,
   decision:verdict,
   decisionId:'decision-restaging-'+verdict,
   decisionHash:'a'.repeat(64),
   clock
  });

  await assert.rejects(
   guard(args),
   /owner-review-restaging-denied/
  );
 });
}

test('MOD-003G restaging denies expired and cleaned reviews',async()=>{
 const {assertOwnerReviewStagingAllowed:guard}=
  await import('./secure-owner-review.mjs');

 const x=setup();
 const input={...base,requestId:'review-restaging-expired'};
 const args={db:x.db,session:x.parent,input,clock};

 await createOwnerReviewRequest({
  ...args,ttlMs:60000
 });

 const later=()=>clock()+120000;

 await expireOwnerReviewRequests({
  db:x.db,clock:later
 });

 await assert.rejects(
  guard({...args,clock:later}),
  /owner-review-restaging-denied/
 );

 await cleanupOwnerReviewRequest({
  db:x.db,
  requestId:input.requestId,
  clock:later,
  staging:{remove:async()=>({verified:true})}
 });

 await assert.rejects(
  guard({...args,clock:later}),
  /owner-review-restaging-denied/
 );
});

test('MOD-003G.11C interrupted cleanup recovers without repeated deletion',async()=>{
 const x=setup();
 const old={
  ...base,
  requestId:'review-cleanup-interrupted'
 };

 await createOwnerReviewRequest({
  db:x.db,
  session:x.parent,
  input:old,
  clock:()=>Date.parse('2026-01-01T00:00:00.000Z'),
  ttlMs:60000
 });

 await expireOwnerReviewRequests({
  db:x.db,
  clock:()=>Date.parse('2026-01-02T00:00:00.000Z')
 });

 const review=()=>x.raw.prepare(`
  SELECT status,cleanup_receipt_hash
  FROM owner_review_requests
  WHERE request_id=?
 `).get(old.requestId);

 const intent=()=>x.raw.prepare(`
  SELECT state,writer_token
  FROM owner_review_staging_intents
  WHERE request_id=?
 `).get(old.requestId);

 x.raw.exec(`
  CREATE TRIGGER test_interrupt_cleanup_completion
  BEFORE UPDATE OF state
  ON owner_review_staging_intents
  WHEN NEW.state='cleaned'
  BEGIN
   SELECT RAISE(ABORT,'synthetic-cleanup-interruption');
  END;
 `);

 let deletions=0;

 const args={
  db:x.db,
  requestId:old.requestId,
  clock,
  staging:{
   remove:async()=>{
    deletions++;
    return {verified:true};
   }
  }
 };

 await assert.rejects(
  cleanupOwnerReviewRequest(args),
  /synthetic-cleanup-interruption/
 );

 assert.equal(deletions,1);
 assert.equal(review().status,'cleaned');
 assert.match(
  review().cleanup_receipt_hash,
  /^[a-f0-9]{64}$/
 );
 assert.equal(intent().state,'cleanup_pending');
 assert.equal(intent().writer_token,null);

 x.raw.exec(`
  DROP TRIGGER test_interrupt_cleanup_completion
 `);

 const recovered=await cleanupOwnerReviewRequest(args);

 assert.equal(recovered.cleaned,false);
 assert.equal(recovered.recovered,true);
 assert.equal(intent().state,'cleaned');
 assert.equal(deletions,1);

 const replay=await cleanupOwnerReviewRequest(args);

 assert.equal(replay.cleaned,false);
 assert.equal(replay.recovered,false);
 assert.equal(deletions,1);
});

const {inspectOwnerReviewRecovery:inspectRecovery}=
 await import('./owner-review-staging-intents.mjs');

test('MOD-003G.12B recovery inventory is bounded and read-only',async()=>{
 const x=setup();

 for(const id of [
  'inventory-attached',
  'inventory-writer',
  'inventory-orphan',
  'inventory-mismatch',
  'inventory-cleanup'
 ]){
  await createOwnerReviewRequest({
   db:x.db,
   session:x.parent,
   input:{...base,requestId:id,stagedBatchId:id},
   clock
  });
 }

 x.raw.prepare(`
  UPDATE owner_review_staging_intents
  SET writer_token=?,writer_started_at=?
  WHERE request_id='inventory-writer'
 `).run(crypto.randomUUID(),new Date(clock()).toISOString());

 // Simulate orphan and identity mismatch in inventory reads
 // without changing the immutable production records.

 x.raw.exec(`
  UPDATE owner_review_staging_intents
  SET state='cleanup_pending'
  WHERE request_id='inventory-cleanup'
 `);

 const snapshot=()=>JSON.stringify(x.raw.prepare(`
  SELECT * FROM owner_review_staging_intents
  ORDER BY request_id
 `).all());

 const before=snapshot();

 const inventoryDb={
  prepare(query){
   return {
    bind(...args){
     return {
      async all(){
       const rows=x.raw.prepare(query).all(...args);

       return {
        results:rows.map(row=>{
         if(row.request_id==='inventory-orphan')
          return {...row,review_identity:'missing',
           review_status:null};

         if(row.request_id==='inventory-mismatch')
          return {...row,review_identity:'mismatched'};

         return row;
        })
       };
      }
     };
    }
   };
  }
 };

 const result=await inspectRecovery({
  db:inventoryDb,limit:100,clock
 });

 assert.equal(result.readOnly,true);
 assert.equal(result.truncated,false);
 assert.equal(result.items.length,5);

 const items=Object.fromEntries(
  result.items.map(item=>[item.requestId,item])
 );

 assert.equal(
  items['inventory-attached'].disposition,
  'attached-review'
 );

 assert.equal(
  items['inventory-writer'].disposition,
  'quarantine-active-writer'
 );

 assert.equal(
  items['inventory-orphan'].disposition,
  'orphan-inspection-required'
 );

 assert.equal(
  items['inventory-mismatch'].disposition,
  'quarantine-identity'
 );

 assert.equal(
  items['inventory-cleanup'].disposition,
  'cleanup-recovery-required'
 );

 assert.equal(
  JSON.stringify(result).includes('writer_token'),
  false
 );

 const bounded=await inspectRecovery({
  db:inventoryDb,limit:2,clock
 });

 assert.equal(bounded.items.length,2);
 assert.equal(bounded.truncated,true);

 for(const limit of [0,501,-1,1.5]){
  await assert.rejects(
   inspectRecovery({db:inventoryDb,limit,clock}),
   /invalid-recovery-limit/
  );
 }

 assert.equal(snapshot(),before);
});
