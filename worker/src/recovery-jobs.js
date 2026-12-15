// Verification is diagnostic only; no membership or storage deletion is authorized here.
export async function processRecoveryJobs(env,{verifyPage,clock=()=>new Date()}){
 const db=env.DB,now=clock().toISOString();
 const job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE (state='pending' AND available_at<=?) OR (state='verifying' AND lease_until<=?) ORDER BY available_at LIMIT 1").bind(now,now).first();
 if(!job)return;
 const token=crypto.randomUUID(),until=new Date(Date.parse(now)+120000).toISOString();
 const claim=await db.prepare("UPDATE family_recovery_jobs SET state='verifying',lease_token=?,lease_until=?,updated_at=? WHERE id=? AND ((state='pending' AND available_at<=?) OR (state='verifying' AND lease_until<=?))").bind(token,until,now,job.id,now,now).run();
 if(!claim.meta?.changes)return;
 const finish=async(state,cursor,verified,failed,delay=0)=>(await db.prepare("UPDATE family_recovery_jobs SET state=?,cursor=?,verified_count=?,failed_count=?,available_at=?,updated_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND lease_token=? AND state='verifying' AND lease_until>?").bind(state,cursor,verified,failed,new Date(clock().getTime()+delay).toISOString(),clock().toISOString(),job.id,token,clock().toISOString()).run()).meta?.changes > 0;
 try{
  const valid=await db.prepare("SELECT 1 AS ok FROM invitations i JOIN users u ON u.email=i.email JOIN family_members m ON m.user_id=u.id WHERE i.id=? AND u.id=? AND i.family_id=? AND i.role<>'guest' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND m.family_id=? AND m.role='owner' AND m.status='active' AND NOT EXISTS(SELECT 1 FROM family_members x WHERE x.family_id=m.family_id AND x.user_id<>u.id AND x.status<>'removed') AND NOT EXISTS(SELECT 1 FROM memory_upload_sessions x WHERE x.family_id=m.family_id AND x.status='pending')").bind(job.invitation_id,job.user_id,job.target_family_id,now,job.source_family_id).first();
  if(!valid)return await finish('blocked',job.cursor,job.verified_count,job.failed_count);
  const page=await verifyPage(env,job.source_family_id,job.cursor);
  if(page.failed){
   // Keep the last successful cursor. Bound retries using the persisted failure counter.
   const attempts=job.failed_count+1;
   return await finish(attempts>=5?'blocked':'pending',job.cursor,job.verified_count,attempts,Math.min(3600000,60000*2**(attempts-1)));
  }
  const count=job.verified_count+page.verified;
  const total=await db.prepare("SELECT COUNT(*) AS total FROM family_media WHERE family_id=?").bind(job.source_family_id).first();
  const unchanged=Number(total?.total)===job.expected_count;
  // A complete scan is not a backup certificate: a write lock and manifest are still required.
  return await finish(!unchanged?'blocked':page.nextCursor?'pending':count===job.expected_count?'verified':'blocked',page.nextCursor||job.cursor,count,0);
 }catch{
  const attempts=job.failed_count+1;
  await finish(attempts>=5?'blocked':'pending',job.cursor,job.verified_count,attempts,Math.min(3600000,60000*2**(attempts-1)));
 }
}
