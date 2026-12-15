import {validateRecoveryBackup} from "./recovery-backup-validation.js";

// Separate release gate: do not enable until Drive read-back and session revocation are integrated.
export async function switchRecoveredMembership(env,userId,invitationId,{clock=()=>new Date(),jobId,sourceFamilyId}={}){
 if(env.FAMILY_RECOVERY_SWITCH_ENABLED!=="true")return null;
 const job=await env.DB.prepare("SELECT * FROM family_recovery_jobs WHERE invitation_id=? AND user_id=? AND state='verified' AND backup_completed_at IS NOT NULL AND readback_completed_at IS NOT NULL AND switched_at IS NULL AND lease_token IS NULL").bind(invitationId,userId).first();
 if(!job)return null;
 if(job.id!==jobId||job.source_family_id!==sourceFamilyId)return null;
 await validateRecoveryBackup(env,job,{requireReadback:true});
 const now=clock().toISOString();
 await env.DB.prepare("UPDATE family_recovery_jobs SET switched_at=?,updated_at=? WHERE id=? AND user_id=? AND invitation_id=? AND state='verified' AND backup_completed_at=? AND readback_completed_at=? AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages WHERE job_id=family_recovery_jobs.id AND readback_at IS NULL) AND switched_at IS NULL AND lease_token IS NULL").bind(now,now,job.id,userId,invitationId,job.backup_completed_at,job.readback_completed_at).run();
 // Verify committed membership instead of relying on D1 changes metadata.
 const committed=await env.DB.prepare(`
  SELECT j.target_family_id AS familyId
  FROM family_recovery_jobs j
  JOIN family_members target
    ON target.family_id=j.target_family_id
    AND target.user_id=j.user_id
    AND target.status='active'
  JOIN invitations i
    ON i.id=j.invitation_id
    AND i.family_id=j.target_family_id
    AND i.accepted_at=j.switched_at
    AND i.role=target.role
  WHERE j.id=? AND j.user_id=? AND j.invitation_id=?
    AND j.source_family_id=? AND j.switched_at=?
    AND j.state='verified'
    AND NOT EXISTS (
      SELECT 1 FROM family_members source
      WHERE source.family_id=j.source_family_id
        AND source.user_id=j.user_id
        AND source.status<>'removed'
    )
 `).bind(job.id,userId,invitationId,sourceFamilyId,now).first();

 return committed?.familyId===job.target_family_id
  ? {familyId:committed.familyId}
  : null;
}
