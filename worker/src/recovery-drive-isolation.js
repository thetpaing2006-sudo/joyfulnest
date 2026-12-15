import {invalidateFamilyDriveTokens} from "./drive-token.js";

export async function isolateRecoveryDrive(env,jobId){
 if(env.FAMILY_RECOVERY_ENABLED!=="true")return false;

 const db=env.DB;

 const job=await db.prepare(`
  SELECT id,source_family_id,target_family_id
  FROM family_recovery_jobs
  WHERE id=? AND state='verified'
  AND switched_at IS NOT NULL
  AND backup_completed_at IS NOT NULL
  AND readback_completed_at IS NOT NULL
  AND source_family_id<>target_family_id
 `).bind(jobId).first();

 if(!job)return false;

 const family=job.source_family_id;
 const now=new Date().toISOString();

 const guard=`
  AND EXISTS(
   SELECT 1 FROM family_recovery_jobs j
   WHERE j.id=? AND j.source_family_id=?
   AND j.state='verified'
   AND j.switched_at IS NOT NULL
   AND j.backup_completed_at IS NOT NULL
   AND j.readback_completed_at IS NOT NULL
   AND j.source_family_id<>j.target_family_id
   AND NOT EXISTS(
    SELECT 1 FROM family_members m
    WHERE m.family_id=j.source_family_id
    AND m.status<>'removed'
   )
  )
 `;

 await db.batch([
  db.prepare(`
   UPDATE family_drive_connections
   SET refresh_token_encrypted='',updated_at=?
   WHERE family_id=?
   AND refresh_token_encrypted<>''
   ${guard}
  `).bind(now,family,job.id,family),

  db.prepare(`
   UPDATE family_drive_accounts
   SET refresh_token_encrypted='',is_active=0,updated_at=?
   WHERE family_id=?
   AND (refresh_token_encrypted<>'' OR is_active<>0)
   ${guard}
  `).bind(now,family,job.id,family),

  db.prepare(`
   DELETE FROM google_oauth_states
   WHERE family_id=?
   ${guard}
  `).bind(family,job.id,family)
 ]);

 invalidateFamilyDriveTokens(env,family);

 const remaining=await db.prepare(`
  SELECT
   (SELECT COUNT(*) FROM family_drive_connections
    WHERE family_id=? AND refresh_token_encrypted<>'')
   +
   (SELECT COUNT(*) FROM family_drive_accounts
    WHERE family_id=?
    AND (refresh_token_encrypted<>'' OR is_active<>0))
   +
   (SELECT COUNT(*) FROM google_oauth_states
    WHERE family_id=?) AS total
 `).bind(family,family,family).first();

 const active=await db.prepare(`
  SELECT 1 FROM family_members
  WHERE family_id=? AND status<>'removed'
 `).bind(family).first();


 if(active||Number(remaining?.total)!==0)return false;

 const result=await db.prepare(`
  UPDATE family_recovery_jobs
  SET drive_isolated_at=?,updated_at=?
  WHERE id=?
  AND state='verified'
  AND switched_at IS NOT NULL
  AND backup_completed_at IS NOT NULL
  AND readback_completed_at IS NOT NULL
  AND drive_isolated_at IS NULL
  AND source_family_id<>target_family_id
  AND NOT EXISTS(
   SELECT 1 FROM family_members
   WHERE family_id=family_recovery_jobs.source_family_id
   AND status<>'removed'
  )
  AND NOT EXISTS(
   SELECT 1 FROM family_drive_connections
   WHERE family_id=family_recovery_jobs.source_family_id
   AND refresh_token_encrypted<>''
  )
  AND NOT EXISTS(
   SELECT 1 FROM family_drive_accounts
   WHERE family_id=family_recovery_jobs.source_family_id
   AND (refresh_token_encrypted<>'' OR is_active<>0)
  )
  AND NOT EXISTS(
   SELECT 1 FROM google_oauth_states
   WHERE family_id=family_recovery_jobs.source_family_id
  )
 `).bind(now,now,job.id).run();

 return result.meta?.changes===1;

}

export async function processRecoveryDriveIsolation(env){
 if(env.FAMILY_RECOVERY_ENABLED!=="true")return false;

 const job=await env.DB.prepare(`
  SELECT id FROM family_recovery_jobs
  WHERE state='verified'
  AND switched_at IS NOT NULL
  AND backup_completed_at IS NOT NULL
  AND readback_completed_at IS NOT NULL
  AND drive_isolated_at IS NULL
  AND source_family_id<>target_family_id
  AND NOT EXISTS(
   SELECT 1 FROM family_members
   WHERE family_id=family_recovery_jobs.source_family_id
   AND status<>'removed'
  )
  ORDER BY COALESCE(drive_retry_at,switched_at),id LIMIT 1
 `).first();

 if(!job)return false;

 await env.DB.prepare(
  "UPDATE family_recovery_jobs SET drive_retry_at=? WHERE id=? AND drive_isolated_at IS NULL"
 ).bind(new Date().toISOString(),job.id).run();

 return isolateRecoveryDrive(env,job.id);
}
