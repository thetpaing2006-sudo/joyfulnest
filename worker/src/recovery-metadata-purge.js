// Explicit opt-in, separate from access/cache cleanup. No Drive operations.
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
let historyTableState=null;
let historyTableCheckUntil=0;
export async function processRecoveryMetadataPurge(env){
 if(env.FAMILY_RECOVERY_CLEANUP_ENABLED!=="true"||env.FAMILY_RECOVERY_PURGE_ENABLED!=="true")return false;
 const db=env.DB;
 // 0022 remains supported. Once the reviewed history table exists, exclude
 // sealed jobs both when selecting and when applying the destructive marker.
 const useCache=inWorkersRuntime();
 let history=historyTableState===true;
 if(!useCache||(historyTableState!==true&&historyTableCheckUntil<=Date.now())){
  const row=await db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='photo_v2_recovery_history_receipts'").bind().first();
  history=Boolean(row);
  if(useCache){historyTableState=history;historyTableCheckUntil=history?Infinity:Date.now()+300000;}
 }
 const unsealed=history?" AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=family_recovery_jobs.id)":"";
 const job=await db.prepare("SELECT id FROM family_recovery_jobs WHERE state='verified' AND readback_completed_at IS NOT NULL AND switched_at IS NOT NULL AND d1_access_cleaned_at IS NOT NULL AND r2_cleaned_at IS NOT NULL AND live_cleaned_at IS NOT NULL AND drive_isolated_at IS NOT NULL AND metadata_purged_at IS NULL"+unsealed+" ORDER BY switched_at,id LIMIT 1").bind().first();
 if(!job)return false;
 const now=new Date().toISOString();
 const result=await db.prepare("UPDATE family_recovery_jobs SET metadata_purged_at=?,updated_at=? WHERE id=? AND drive_isolated_at IS NOT NULL AND metadata_purged_at IS NULL"+unsealed).bind(now,now,job.id).run();
 return result.meta?.changes===1;
}
