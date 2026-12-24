const ID=/^[A-Za-z0-9_-]{1,128}$/;
const SHA=/^[a-f0-9]{64}$/;

function check(ok,code){
 if(!ok)throw Object.assign(Error(code),{code});
}

export async function beginOwnerReviewStagingIntent({
 db,identity,clock=Date.now
}={}){
 check(db&&typeof db.prepare==='function',
  'staging-intent-db-required');

 check(
  identity&&
  ID.test(identity.requestId||'')&&
  ID.test(identity.familyId||'')&&
  ID.test(identity.requesterUserId||'')&&
  SHA.test(identity.sha256||'')&&
  SHA.test(identity.identityHash||'')&&
  Number.isSafeInteger(identity.size)&&
  identity.size>0&&identity.size<=8454286,
  'invalid-staging-intent'
 );

 const now=new Date(clock()).toISOString();

 await db.prepare(`
  INSERT INTO owner_review_staging_intents (
   request_id,family_id,requester_user_id,
   archive_sha256,archive_bytes,identity_hash,
   state,created_at,updated_at
  ) VALUES (?,?,?,?,?,?,'writing',?,?)
  ON CONFLICT(request_id) DO NOTHING
 `).bind(
  identity.requestId,
  identity.familyId,
  identity.requesterUserId,
  identity.sha256,
  identity.size,
  identity.identityHash,
  now,now
 ).run();

 const row=await db.prepare(`
  SELECT * FROM owner_review_staging_intents
  WHERE request_id=?
 `).bind(identity.requestId).first();

 check(
  row&&
  row.family_id===identity.familyId&&
  row.requester_user_id===identity.requesterUserId&&
  row.archive_sha256===identity.sha256&&
  row.archive_bytes===identity.size&&
  row.identity_hash===identity.identityHash,
  'staging-intent-identity-mismatch'
 );

 check(
  ['writing','verified','attached'].includes(row.state),
  'staging-intent-terminal'
 );

 return {
  requestId:row.request_id,
  state:row.state
 };
}

export async function acquireOwnerReviewWriter({
 db,identity,clock=Date.now
}={}){
 await beginOwnerReviewStagingIntent({
  db,identity,clock
 });

 const token=crypto.randomUUID();
 const now=new Date(clock()).toISOString();

 const result=await db.prepare(`
  UPDATE owner_review_staging_intents
  SET writer_token=?,writer_started_at=?,updated_at=?
  WHERE request_id=?
   AND family_id=?
   AND requester_user_id=?
   AND identity_hash=?
   AND state IN ('writing','verified')
   AND writer_token IS NULL
 `).bind(
  token,now,now,
  identity.requestId,
  identity.familyId,
  identity.requesterUserId,
  identity.identityHash
 ).run();

 check(
  result?.meta?.changes===1,
  'staging-writer-unavailable'
 );

 return {
  acquired:true,
  requestId:identity.requestId,
  token
 };
}

export async function releaseOwnerReviewWriter({
 db,requestId,token,clock=Date.now
}={}){
 check(
  typeof requestId==='string'&&ID.test(requestId)&&
  typeof token==='string'&&ID.test(token),
  'invalid-staging-writer'
 );

 const result=await db.prepare(`
  UPDATE owner_review_staging_intents
  SET writer_token=NULL,
      writer_started_at=NULL,
      updated_at=?
  WHERE request_id=?
   AND writer_token=?
   AND state IN ('writing','verified','attached')
 `).bind(
  new Date(clock()).toISOString(),
  requestId,token
 ).run();

 return {
  released:result?.meta?.changes===1
 };
}

export async function advanceOwnerReviewStaging({
 db,requestId,token,from,to,clock=Date.now
}={}){
 check(
  typeof requestId==='string'&&ID.test(requestId)&&
  typeof token==='string'&&ID.test(token),
  'invalid-staging-writer'
 );

 check(
  (from==='writing'&&to==='verified')||
  (from==='verified'&&to==='attached'),
  'invalid-staging-transition'
 );

 const result=await db.prepare(`
  UPDATE owner_review_staging_intents
  SET state=?,updated_at=?
  WHERE request_id=?
   AND writer_token=?
   AND state=?
 `).bind(
  to,
  new Date(clock()).toISOString(),
  requestId,
  token,
  from
 ).run();

 check(
  result?.meta?.changes===1,
  'staging-transition-denied'
 );

 return {
  advanced:true,
  state:to
 };
}

export async function runOwnerReviewStaging({
 db,identity,stage,attach,replay,clock=Date.now
}={}){
 check(
  typeof stage==='function'&&typeof attach==='function',
  'staging-callbacks-required'
 );

 const intent=await beginOwnerReviewStagingIntent({
  db,identity,clock
 });

 if(intent.state==='attached'){
  check(
   typeof replay==='function',
   'staging-replay-required'
  );

  const result=await replay();

  check(
   result?.verified===true&&result?.attached===true,
   'staging-replay-not-verified'
  );

  const current=await db.prepare(`
   SELECT state,writer_token
   FROM owner_review_staging_intents
   WHERE request_id=?
  `).bind(identity.requestId).first();

  check(
   current?.state==='attached'&&
   current.writer_token===null,
   'staging-replay-unavailable'
  );

  return {
   verified:true,
   attached:true,
   reused:true,
   result
  };
 }

 const writer=await acquireOwnerReviewWriter({
  db,identity,clock
 });

 const args={
  db,
  requestId:identity.requestId,
  token:writer.token,
  clock
 };

 try{
  const row=await db.prepare(`
   SELECT state FROM owner_review_staging_intents
   WHERE request_id=? AND writer_token=?
  `).bind(
   identity.requestId,writer.token
  ).first();

  check(
   row&&['writing','verified'].includes(row.state),
   'staging-writer-unavailable'
  );

  const receipt=await stage();

  check(
   receipt?.verified===true,
   'staging-verification-required'
  );

  if(row.state==='writing'){
   await advanceOwnerReviewStaging({
    ...args,from:'writing',to:'verified'
   });
  }

  const result=await attach();

  check(
   result?.attached===true,
   'staging-attachment-required'
  );

  await advanceOwnerReviewStaging({
   ...args,from:'verified',to:'attached'
  });

  return {
   verified:true,
   attached:true,
   result
  };

 }finally{
  const released=await releaseOwnerReviewWriter(args);

  check(
   released.released===true,
   'staging-writer-release-failed'
  );
 }
}

export async function reserveOwnerReviewCleanup({
 db,requestId,clock=Date.now
}={}){
 check(
  typeof requestId==='string'&&ID.test(requestId),
  'invalid-staging-intent'
 );

 const result=await db.prepare(`
  UPDATE owner_review_staging_intents
  SET state='cleanup_pending',updated_at=?
  WHERE request_id=?
   AND state='attached'
   AND writer_token IS NULL
   AND EXISTS (
    SELECT 1 FROM owner_review_requests r
    WHERE r.request_id=owner_review_staging_intents.request_id
     AND r.family_id=owner_review_staging_intents.family_id
     AND r.requester_user_id=owner_review_staging_intents.requester_user_id
     AND r.archive_sha256=owner_review_staging_intents.archive_sha256
     AND r.archive_bytes=owner_review_staging_intents.archive_bytes
     AND r.status IN ('rejected','expired')
   )
 `).bind(
  new Date(clock()).toISOString(),
  requestId
 ).run();

 return {
  reserved:result?.meta?.changes===1
 };
}

export async function inspectOwnerReviewRecovery({
 db,limit=100,clock=Date.now
}={}){
 check(
  Number.isSafeInteger(limit)&&limit>=1&&limit<=500,
  'invalid-recovery-limit'
 );

 const result=await db.prepare(`
  SELECT
   i.request_id,
   i.state,
   i.writer_token IS NOT NULL AS writer_active,
   i.writer_started_at,
   i.updated_at,
   r.status AS review_status,
   CASE
    WHEN r.request_id IS NULL THEN 'missing'
    WHEN r.family_id=i.family_id
     AND r.requester_user_id=i.requester_user_id
     AND r.archive_sha256=i.archive_sha256
     AND r.archive_bytes=i.archive_bytes
    THEN 'matched'
    ELSE 'mismatched'
   END AS review_identity
  FROM owner_review_staging_intents i
  LEFT JOIN owner_review_requests r
   ON r.request_id=i.request_id
  WHERE i.state<>'cleaned'
  ORDER BY i.updated_at,i.request_id
  LIMIT ?
 `).bind(limit+1).all();

 const rows=result?.results;

 check(Array.isArray(rows),'recovery-inventory-unavailable');

 return {
  inspectedAt:new Date(clock()).toISOString(),
  truncated:rows.length>limit,
  readOnly:true,
  items:rows.slice(0,limit).map(row=>({
   requestId:row.request_id,
   state:row.state,
   reviewStatus:row.review_status,
   reviewIdentity:row.review_identity,
   writerActive:Boolean(row.writer_active),
   writerStartedAt:row.writer_started_at,
   updatedAt:row.updated_at,
   disposition:
    row.writer_active?'quarantine-active-writer':
    row.review_identity==='mismatched'?'quarantine-identity':
    row.review_identity==='missing'?'orphan-inspection-required':
    row.state==='cleanup_pending'?'cleanup-recovery-required':
    row.state==='attached'?'attached-review':
    'staging-recovery-required'
  }))
 };
}
