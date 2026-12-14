import {validateRecoveryBackup} from "./recovery-backup-validation.js";

// Separate release gate: do not enable until Drive read-back and session revocation are integrated.
export async function switchRecoveredMembership(env,userId,invitationId,{clock=()=>new Date()}={}){
 if(env.FAMILY_RECOVERY_SWITCH_ENABLED!=="true")return null;
 const job=await env.DB.prepare("SELECT * FROM family_recovery_jobs WHERE invitation_id=? AND user_id=? AND state='verified' AND backup_completed_at IS NOT NULL AND readback_completed_at IS NOT NULL AND switched_at IS NULL AND lease_token IS NULL").bind(invitationId,userId).first();
 if(!job)return null;
 await validateRecoveryBackup(env,job,{requireReadback:true});
 const now=clock().toISOString();
 const result=await env.DB.prepare("UPDATE family_recovery_jobs SET switched_at=?,updated_at=? WHERE id=? AND user_id=? AND invitation_id=? AND state='verified' AND backup_completed_at=? AND readback_completed_at=? AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages WHERE job_id=family_recovery_jobs.id AND readback_at IS NULL) AND NOT EXISTS(SELECT 1 FROM family_hub_posts WHERE family_id=family_recovery_jobs.source_family_id) AND NOT EXISTS(SELECT 1 FROM hub_post_comments WHERE family_id=family_recovery_jobs.source_family_id) AND NOT EXISTS(SELECT 1 FROM hub_post_reactions WHERE family_id=family_recovery_jobs.source_family_id) AND switched_at IS NULL AND lease_token IS NULL").bind(now,now,job.id,userId,invitationId,job.backup_completed_at,job.readback_completed_at).run();
 return result.meta?.changes===1?{familyId:job.target_family_id}:null;
}
