import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

import {
 beginOwnerReviewStagingIntent as begin
} from './owner-review-staging-intents.mjs';

function setup(t){
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());

 sql.exec(readFileSync(new URL(
  '../migrations/0026_owner_review_staging_intents.sql',
  import.meta.url
 ),'utf8'));

 const db={
  prepare(query){
   return {
    bind(...args){
     return {
      async run(){
       const r=sql.prepare(query).run(...args);
       return {meta:{changes:Number(r.changes)}};
      },
      async first(){
       return sql.prepare(query).get(...args)||null;
      }
     };
    }
   };
  }
 };

 return {sql,db};
}

const identity={
 requestId:'review1',
 familyId:'family1',
 requesterUserId:'user1',
 sha256:'a'.repeat(64),
 identityHash:'b'.repeat(64),
 size:1000
};

test('durable intent is created before storage access',async t=>{
 const {db,sql}=setup(t);

 assert.deepEqual(await begin({db,identity}),{
  requestId:'review1',state:'writing'
 });

 const row=sql.prepare(
  'SELECT * FROM owner_review_staging_intents'
 ).get();

 assert.equal(row.family_id,identity.familyId);
 assert.equal(row.requester_user_id,identity.requesterUserId);
 assert.equal(row.archive_sha256,identity.sha256);
 assert.equal(row.archive_bytes,identity.size);
 assert.equal(row.identity_hash,identity.identityHash);
});

test('identical retry preserves durable intent',async t=>{
 const {db,sql}=setup(t);

 await begin({db,identity});

 const query='SELECT * FROM owner_review_staging_intents';
 const before=sql.prepare(query).get();

 await begin({db,identity});

 assert.deepEqual(sql.prepare(query).get(),before);
 assert.equal(sql.prepare(
  'SELECT count(*) AS n FROM owner_review_staging_intents'
 ).get().n,1);
});

for(const [field,value] of Object.entries({
 familyId:'family2',
 requesterUserId:'user2',
 sha256:'c'.repeat(64),
 identityHash:'d'.repeat(64),
 size:2000
})){
 test('intent denies changed '+field,async t=>{
  const {db}=setup(t);

  await begin({db,identity});

  await assert.rejects(
   begin({db,identity:{...identity,[field]:value}}),
   /staging-intent-identity-mismatch/
  );
 });
}

for(const state of ['cleanup_pending','cleaned']){
 test('intent denies terminal state '+state,async t=>{
  const {db,sql}=setup(t);

  await begin({db,identity});

  sql.exec(`
   UPDATE owner_review_staging_intents
   SET state='cleanup_pending'
  `);

  if(state==='cleaned'){
   sql.exec(`
    UPDATE owner_review_staging_intents
    SET state='cleaned'
   `);
  }

  await assert.rejects(
   begin({db,identity}),
   /staging-intent-terminal/
  );
 });
}

test('invalid identity creates no durable record',async t=>{
 const {db,sql}=setup(t);

 await assert.rejects(
  begin({db,identity:{...identity,size:0}}),
  /invalid-staging-intent/
 );

 assert.equal(sql.prepare(
  'SELECT count(*) AS n FROM owner_review_staging_intents'
 ).get().n,0);
});

const {
 acquireOwnerReviewWriter:acquire,
 releaseOwnerReviewWriter:release
}=await import('./owner-review-staging-intents.mjs');

test('concurrent writers allow exactly one acquisition',async t=>{
 const {db,sql}=setup(t);

 const results=await Promise.allSettled(
  Array.from({length:8},()=>acquire({db,identity}))
 );

 const winners=results.filter(x=>x.status==='fulfilled');
 const denied=results.filter(x=>x.status==='rejected');

 assert.equal(winners.length,1);
 assert.equal(denied.length,7);

 for(const item of denied){
  assert.equal(item.reason.code,'staging-writer-unavailable');
 }

 const row=sql.prepare(
  'SELECT writer_token FROM owner_review_staging_intents'
 ).get();

 assert.equal(row.writer_token,winners[0].value.token);
});

test('wrong token cannot release active writer',async t=>{
 const {db,sql}=setup(t);

 const writer=await acquire({db,identity});

 assert.equal((await release({
  db,requestId:identity.requestId,
  token:crypto.randomUUID()
 })).released,false);

 assert.equal(sql.prepare(
  'SELECT writer_token FROM owner_review_staging_intents'
 ).get().writer_token,writer.token);
});

test('correct release permits a new writer',async t=>{
 const {db}=setup(t);

 const first=await acquire({db,identity});

 assert.equal((await release({
  db,requestId:identity.requestId,
  token:first.token
 })).released,true);

 const second=await acquire({db,identity});

 assert.notEqual(second.token,first.token);

 assert.equal((await release({
  db,requestId:identity.requestId,
  token:first.token
 })).released,false);

 await assert.rejects(
  acquire({db,identity}),
  /staging-writer-unavailable/
 );
});

test('active writer prevents cleanup transition',async t=>{
 const {db,sql}=setup(t);

 const writer=await acquire({db,identity});

 assert.throws(()=>sql.exec(`
  UPDATE owner_review_staging_intents
  SET state='cleanup_pending'
 `),/active staging writer/);

 assert.equal((await release({
  db,requestId:identity.requestId,
  token:writer.token
 })).released,true);

 sql.exec(`
  UPDATE owner_review_staging_intents
  SET state='cleanup_pending'
 `);

 await assert.rejects(
  acquire({db,identity}),
  /staging-intent-terminal/
 );
});

test('attached intent denies new writer',async t=>{
 const {db,sql}=setup(t);

 await begin({db,identity});

 sql.exec(`
  UPDATE owner_review_staging_intents SET state='verified';
  UPDATE owner_review_staging_intents SET state='attached';
 `);

 await assert.rejects(
  acquire({db,identity}),
  /staging-writer-unavailable/
 );
});

const {advanceOwnerReviewStaging:advance}=
 await import('./owner-review-staging-intents.mjs');

test('writer advances verified and attached states in order',async t=>{
 const {db,sql}=setup(t);
 const writer=await acquire({db,identity});

 const args={
  db,requestId:identity.requestId,token:writer.token
 };

 assert.deepEqual(await advance({
  ...args,from:'writing',to:'verified'
 }),{advanced:true,state:'verified'});

 assert.deepEqual(await advance({
  ...args,from:'verified',to:'attached'
 }),{advanced:true,state:'attached'});

 assert.equal((await release(args)).released,true);

 const row=sql.prepare(
  'SELECT state,writer_token FROM owner_review_staging_intents'
 ).get();

 assert.equal(row.state,'attached');
 assert.equal(row.writer_token,null);
});

test('wrong writer token cannot advance state',async t=>{
 const {db,sql}=setup(t);

 await acquire({db,identity});

 await assert.rejects(
  advance({
   db,requestId:identity.requestId,
   token:crypto.randomUUID(),
   from:'writing',to:'verified'
  }),
  /staging-transition-denied/
 );

 assert.equal(sql.prepare(
  'SELECT state FROM owner_review_staging_intents'
 ).get().state,'writing');
});

test('writer cannot skip verification or use stale state',async t=>{
 const {db}=setup(t);
 const writer=await acquire({db,identity});

 const args={
  db,requestId:identity.requestId,token:writer.token
 };

 await assert.rejects(
  advance({...args,from:'writing',to:'attached'}),
  /invalid-staging-transition/
 );

 await assert.rejects(
  advance({...args,from:'verified',to:'attached'}),
  /staging-transition-denied/
 );

 await advance({
  ...args,from:'writing',to:'verified'
 });

 await assert.rejects(
  advance({...args,from:'writing',to:'verified'}),
  /staging-transition-denied/
 );
});

test('released writer cannot advance staging',async t=>{
 const {db}=setup(t);
 const writer=await acquire({db,identity});

 const args={
  db,requestId:identity.requestId,token:writer.token
 };

 await release(args);

 await assert.rejects(
  advance({...args,from:'writing',to:'verified'}),
  /staging-transition-denied/
 );
});

const {runOwnerReviewStaging:runStaging}=
 await import('./owner-review-staging-intents.mjs');

function stagingState(sql){
 return sql.prepare(`
  SELECT state,writer_token
  FROM owner_review_staging_intents
 `).get();
}

test('coordinated staging verifies before attachment',async t=>{
 const {db,sql}=setup(t);
 const calls=[];

 const result=await runStaging({
  db,identity,

  stage:async()=>{
   calls.push('stage');
   const row=stagingState(sql);
   assert.equal(row.state,'writing');
   assert.ok(row.writer_token);
   return {verified:true};
  },

  attach:async()=>{
   calls.push('attach');
   const row=stagingState(sql);
   assert.equal(row.state,'verified');
   assert.ok(row.writer_token);
   return {attached:true};
  }
 });

 assert.equal(result.verified,true);
 assert.equal(result.attached,true);
 assert.deepEqual(calls,['stage','attach']);
 assert.equal(stagingState(sql).state,'attached');
 assert.equal(stagingState(sql).writer_token,null);
});

test('failed storage verification prevents attachment',async t=>{
 const {db,sql}=setup(t);
 let attachments=0;

 await assert.rejects(
  runStaging({
   db,identity,
   stage:async()=>({verified:false}),
   attach:async()=>{
    attachments++;
    return {attached:true};
   }
  }),
  /staging-verification-required/
 );

 assert.equal(attachments,0);
 assert.equal(stagingState(sql).state,'writing');
 assert.equal(stagingState(sql).writer_token,null);
});

test('storage exception preserves recoverable intent',async t=>{
 const {db,sql}=setup(t);

 await assert.rejects(
  runStaging({
   db,identity,
   stage:async()=>{throw Error('synthetic-r2-failure');},
   attach:async()=>assert.fail('unexpected attachment')
  }),
  /synthetic-r2-failure/
 );

 assert.equal(stagingState(sql).state,'writing');
 assert.equal(stagingState(sql).writer_token,null);
});

test('failed attachment preserves verified staging',async t=>{
 const {db,sql}=setup(t);

 await assert.rejects(
  runStaging({
   db,identity,
   stage:async()=>({verified:true}),
   attach:async()=>({attached:false})
  }),
  /staging-attachment-required/
 );

 assert.equal(stagingState(sql).state,'verified');
 assert.equal(stagingState(sql).writer_token,null);
});

test('verified intent can retry failed attachment',async t=>{
 const {db,sql}=setup(t);

 await assert.rejects(
  runStaging({
   db,identity,
   stage:async()=>({verified:true}),
   attach:async()=>{throw Error('synthetic-d1-failure');}
  }),
  /synthetic-d1-failure/
 );

 let verifications=0;

 const result=await runStaging({
  db,identity,
  stage:async()=>{
   verifications++;
   assert.equal(stagingState(sql).state,'verified');
   return {verified:true};
  },
  attach:async()=>({attached:true})
 });

 assert.equal(verifications,1);
 assert.equal(result.attached,true);
 assert.equal(stagingState(sql).state,'attached');
 assert.equal(stagingState(sql).writer_token,null);
});

test('attached replay never repeats staging or attachment',async t=>{
 const {db,sql}=setup(t);

 let writes=0;
 let attachments=0;
 let replays=0;

 const args={
  db,identity,
  stage:async()=>{
   writes++;
   return {verified:true};
  },
  attach:async()=>{
   attachments++;
   return {attached:true};
  },
  replay:async()=>{
   replays++;
   return {verified:true,attached:true};
  }
 };

 await runStaging(args);

 const result=await runStaging(args);

 assert.equal(result.reused,true);
 assert.equal(result.verified,true);
 assert.equal(result.attached,true);
 assert.equal(writes,1);
 assert.equal(attachments,1);
 assert.equal(replays,1);
 assert.equal(stagingState(sql).state,'attached');
 assert.equal(stagingState(sql).writer_token,null);
});

test('attached replay fails closed without verification',async t=>{
 const {db}=setup(t);

 const args={
  db,identity,
  stage:async()=>({verified:true}),
  attach:async()=>({attached:true})
 };

 await runStaging(args);

 await assert.rejects(
  runStaging(args),
  /staging-replay-required/
 );

 await assert.rejects(
  runStaging({
   ...args,
   replay:async()=>({
    verified:false,attached:true
   })
  }),
  /staging-replay-not-verified/
 );
});

test('attached replay denies concurrent cleanup transition',async t=>{
 const {db,sql}=setup(t);

 const args={
  db,identity,
  stage:async()=>({verified:true}),
  attach:async()=>({attached:true})
 };

 await runStaging(args);

 await assert.rejects(
  runStaging({
   ...args,
   replay:async()=>{
    sql.exec(`
     UPDATE owner_review_staging_intents
     SET state='cleanup_pending'
    `);
    return {verified:true,attached:true};
   }
  }),
  /staging-replay-unavailable/
 );

 assert.equal(
  stagingState(sql).state,'cleanup_pending'
 );
});

const {reserveOwnerReviewCleanup:reserveCleanup}=
 await import('./owner-review-staging-intents.mjs');

async function cleanupFixture(t,status='rejected'){
 const {db,sql}=setup(t);

 sql.exec(`
  CREATE TABLE owner_review_requests (
   request_id TEXT PRIMARY KEY,
   family_id TEXT,
   requester_user_id TEXT,
   archive_sha256 TEXT,
   archive_bytes INTEGER,
   status TEXT
  )
 `);

 await begin({db,identity});

 sql.exec(`
  UPDATE owner_review_staging_intents
  SET state='verified';

  UPDATE owner_review_staging_intents
  SET state='attached';
 `);

 sql.prepare(`
  INSERT INTO owner_review_requests
  VALUES (?,?,?,?,?,?)
 `).run(
  identity.requestId,
  identity.familyId,
  identity.requesterUserId,
  identity.sha256,
  identity.size,
  status
 );

 return {db,sql};
}

for(const status of ['rejected','expired']){
 test('cleanup reserves '+status+' review exactly once',async t=>{
  const {db,sql}=await cleanupFixture(t,status);
  const args={db,requestId:identity.requestId};

  const results=await Promise.all(
   Array.from({length:8},()=>reserveCleanup(args))
  );

  assert.equal(
   results.filter(x=>x.reserved).length,1
  );

  assert.equal(
   stagingState(sql).state,'cleanup_pending'
  );

  await assert.rejects(
   acquire({db,identity}),
   /staging-intent-terminal/
  );
 });
}

for(const status of ['pending','approved','cleaned']){
 test('cleanup denies '+status+' review',async t=>{
  const {db,sql}=await cleanupFixture(t,status);

  assert.equal((await reserveCleanup({
   db,requestId:identity.requestId
  })).reserved,false);

  assert.equal(stagingState(sql).state,'attached');
 });
}

test('cleanup denies active writer',async t=>{
 const {db,sql}=await cleanupFixture(t);

 sql.prepare(`
  UPDATE owner_review_staging_intents
  SET writer_token=?,writer_started_at=?
 `).run(
  crypto.randomUUID(),
  new Date().toISOString()
 );

 assert.equal((await reserveCleanup({
  db,requestId:identity.requestId
 })).reserved,false);

 assert.equal(stagingState(sql).state,'attached');
});

test('cleanup denies mismatched archive identity',async t=>{
 const {db,sql}=await cleanupFixture(t);

 sql.exec(`
  UPDATE owner_review_requests
  SET archive_bytes=archive_bytes+1
 `);

 assert.equal((await reserveCleanup({
  db,requestId:identity.requestId
 })).reserved,false);

 assert.equal(stagingState(sql).state,'attached');
});

test('cleanup denies missing review record',async t=>{
 const {db,sql}=await cleanupFixture(t);

 sql.exec('DELETE FROM owner_review_requests');

 assert.equal((await reserveCleanup({
  db,requestId:identity.requestId
 })).reserved,false);

 assert.equal(stagingState(sql).state,'attached');
});
