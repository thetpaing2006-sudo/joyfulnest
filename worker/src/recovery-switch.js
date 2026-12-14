import {validateRecoveryBackup} from "./recovery-backup-validation.js";

// Separate release gate: do not enable until Drive read-back and session revocation are integrated.
export async function switchRecoveredMembership(env,userId,invitationId,{clock=()=>new Date()}={}){
 if(env.FAMILY_RECOVERY_SWITCH_ENABLED!=="true")return null;
 const job=await env.DB.prepare("SELECT * FROM family_recovery_jobs WHERE invitation_id=? AND user_id=? AND state='verified' AND backup_completed_at IS NOT NULL AND readback_completed_at IS NOT NULL AND switched_at IS NULL AND lease_token IS NULL").bind(invitationId,userId).first();
 if(!job)return null;
 await validateRecoveryBackup(env,job);
 const now=clock().toISOString();
 const result=await env.DB.prepare("UPDATE family_recovery_jobs SET switched_at=?,updated_at=? WHERE id=? AND user_id=? AND invitation_id=? AND state='verified' AND backup_completed_at=? AND switched_at IS NULL AND lease_token IS NULL").bind(now,now,job.id,userId,invitationId,job.backup_completed_at).run();
 return result.meta?.changes===1?{familyId:job.target_family_id}:null;
}
