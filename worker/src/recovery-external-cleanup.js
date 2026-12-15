import {photoKey,releaseRecoveryCache} from "./photo-r2-pilot.js";
import {revokeLiveAccess} from "./hub-live.js";
export async function processRecoveryExternalCleanup(env){
 if(env.FAMILY_RECOVERY_CLEANUP_ENABLED!=="true")return;
 const db=env.DB;
 const job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE state='verified' AND switched_at IS NOT NULL AND readback_completed_at IS NOT NULL AND d1_access_cleaned_at IS NOT NULL AND r2_cleaned_at IS NULL ORDER BY switched_at,id LIMIT 1").first();
 if(!job||job.source_family_id===job.target_family_id)return;
 const family=job.source_family_id;
 if(await db.prepare("SELECT 1 FROM family_members WHERE family_id=? AND status<>'removed'").bind(family).first())throw Error("Source membership changed");
 if(!job.r2_cleaned_at){
  if(!env.PHOTOS)return;
  if(!await db.prepare("SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?").bind(family).first())throw Error("Cache archive missing");
  const rows=(await db.prepare("SELECT * FROM photo_r2_pilot_objects WHERE family_id=? ORDER BY object_key LIMIT 20").bind(family).all()).results||[];
  for(const row of rows){
   if(!["thumbnail","viewer"].includes(row.kind)||row.object_key!==photoKey(family,row.media_id,row.kind,row.drive_file_id))throw Error("Invalid cache key");
   await releaseRecoveryCache(env,row);
  }
  if(!rows.length)await db.prepare("UPDATE family_recovery_jobs SET r2_cleaned_at=? WHERE id=? AND r2_cleaned_at IS NULL AND state='verified' AND switched_at IS NOT NULL AND readback_completed_at IS NOT NULL AND d1_access_cleaned_at IS NOT NULL AND source_family_id<>target_family_id AND NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=family_recovery_jobs.source_family_id AND status<>'removed') AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_objects WHERE family_id=family_recovery_jobs.source_family_id)").bind(new Date().toISOString(),job.id).run();
  return;
 }

}

// Access revocation is independent of destructive cleanup.
export async function processRecoveryLiveRetry(env){
 if(env.FAMILY_RECOVERY_ENABLED!=="true")return false;

 const db=env.DB;
 const job=await db.prepare(
  "SELECT * FROM family_recovery_jobs WHERE state='verified' AND switched_at IS NOT NULL AND readback_completed_at IS NOT NULL AND live_cleaned_at IS NULL AND source_family_id<>target_family_id AND NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=family_recovery_jobs.source_family_id AND status<>'removed') ORDER BY COALESCE(live_retry_at,switched_at),id LIMIT 1"
 ).first();

 if(!job||job.source_family_id===job.target_family_id)return false;

 if(await db.prepare(
  "SELECT 1 FROM family_members WHERE family_id=? AND status<>'removed'"
 ).bind(job.source_family_id).first())return false;


 await db.prepare(
  "UPDATE family_recovery_jobs SET live_retry_at=? WHERE id=? AND live_cleaned_at IS NULL"
 ).bind(new Date().toISOString(),job.id).run();

 await revokeLiveAccess(env,{
  userId:job.user_id,
  familyId:job.source_family_id,
  strict:true
 });

 const result=await db.prepare(
  "UPDATE family_recovery_jobs SET live_cleaned_at=? WHERE id=? AND live_cleaned_at IS NULL AND state='verified' AND switched_at IS NOT NULL AND readback_completed_at IS NOT NULL AND source_family_id<>target_family_id AND NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=family_recovery_jobs.source_family_id AND status<>'removed')"
 ).bind(new Date().toISOString(),job.id).run();

 return result.meta?.changes===1;
}
