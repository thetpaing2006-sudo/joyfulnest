// This stage removes access only; it never invokes ordinary Drive deletion.
export async function processRecoveryD1Cleanup(env,{clock=()=>new Date()}={}){
 if(env.FAMILY_RECOVERY_CLEANUP_ENABLED!=="true")return false;
 const db=env.DB;
 const job=await db.prepare("SELECT id FROM family_recovery_jobs WHERE state='verified' AND switched_at IS NOT NULL AND backup_completed_at IS NOT NULL AND readback_completed_at IS NOT NULL AND d1_access_cleaned_at IS NULL AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs WHERE family_id=source_family_id) ORDER BY switched_at,id LIMIT 1").first();
 if(!job)return false;
 const now=clock().toISOString();
 const result=await db.prepare("UPDATE family_recovery_jobs SET d1_access_cleaned_at=?,updated_at=? WHERE id=? AND state='verified' AND switched_at IS NOT NULL AND backup_completed_at IS NOT NULL AND readback_completed_at IS NOT NULL AND d1_access_cleaned_at IS NULL AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs WHERE family_id=source_family_id)").bind(now,now,job.id).run();
 return result.meta?.changes===1;
}
