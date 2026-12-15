// Session revocation is independent of destructive cleanup.
const eligible = `
 state='verified'
 AND switched_at IS NOT NULL
 AND backup_completed_at IS NOT NULL
 AND readback_completed_at IS NOT NULL
 AND session_cleanup_required=1
 AND session_cleaned_at IS NULL
 AND source_family_id<>target_family_id
 AND NOT EXISTS(
  SELECT 1 FROM family_members m
  WHERE m.family_id=family_recovery_jobs.source_family_id
  AND m.status<>'removed'
 )
`;

export async function cleanupRecoverySessions(env,jobId){
 if(env.FAMILY_RECOVERY_ENABLED!=="true")return false;
 const db=env.DB;

 const job=await db.prepare(
  `SELECT id,user_id,source_family_id
   FROM family_recovery_jobs
   WHERE id=? AND ${eligible}`
 ).bind(jobId).first();

 if(!job)return false;

 const now=new Date().toISOString();

 await db.prepare(
  `UPDATE family_recovery_jobs
   SET session_retry_at=?
   WHERE id=? AND ${eligible}`
 ).bind(now,job.id).run();

 await db.prepare(
  `DELETE FROM sessions
   WHERE user_id=? AND family_id=?
   AND EXISTS(
    SELECT 1 FROM family_recovery_jobs
    WHERE id=? AND user_id=sessions.user_id
    AND source_family_id=sessions.family_id
    AND ${eligible}
   )`
 ).bind(job.user_id,job.source_family_id,job.id).run();

 await db.prepare(
  `UPDATE family_recovery_jobs
   SET session_cleaned_at=?
   WHERE id=? AND ${eligible}
   AND NOT EXISTS(
    SELECT 1 FROM sessions s
    WHERE s.user_id=family_recovery_jobs.user_id
    AND s.family_id=family_recovery_jobs.source_family_id
   )`
 ).bind(now,job.id).run();

 const verified=await db.prepare(
  `SELECT session_cleaned_at
   FROM family_recovery_jobs WHERE id=?`
 ).bind(job.id).first();

 return Boolean(verified?.session_cleaned_at);
}

export async function processRecoverySessionRetry(env){
 if(env.FAMILY_RECOVERY_ENABLED!=="true")return false;

 const job=await env.DB.prepare(
  `SELECT id FROM family_recovery_jobs
   WHERE ${eligible}
   ORDER BY COALESCE(session_retry_at,switched_at),id
   LIMIT 1`
 ).first();

 return job ? cleanupRecoverySessions(env,job.id) : false;
}
