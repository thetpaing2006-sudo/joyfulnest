import {recoveryRows} from "./recovery-kinds.js";
import {validateRecoveryBackup} from "./recovery-backup-validation.js";
export function sameManifest(actual,expected){
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 return JSON.stringify(canonical(actual))===JSON.stringify(canonical(expected));
}
export async function processRecoveryReadback(env,{getConnection,getToken,fetcher=fetch}){
 const db=env.DB, claimNow=new Date().toISOString();
 let job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE state='verified' AND backup_completed_at IS NOT NULL AND readback_completed_at IS NULL AND switched_at IS NULL AND available_at<=? AND (lease_until IS NULL OR lease_until<=?) ORDER BY updated_at,id LIMIT 1").bind(claimNow,claimNow).first();
 if(!job)return;
 const lease=crypto.randomUUID(), until=new Date(Date.parse(claimNow)+120000).toISOString();
 const claim=await db.prepare("UPDATE family_recovery_jobs SET lease_token=?,lease_until=? WHERE id=? AND state='verified' AND readback_completed_at IS NULL AND switched_at IS NULL AND available_at<=? AND (lease_until IS NULL OR lease_until<=?)").bind(lease,until,job.id,claimNow,claimNow).run();
 if(!claim.meta?.changes)return;
 job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE id=? AND state='verified' AND lease_token=? AND lease_until>?").bind(job.id,lease,new Date().toISOString()).first();
 if(!job)return;
 const finish=async(failures,state,delay=0)=>(await db.prepare("UPDATE family_recovery_jobs SET failed_count=?,state=?,available_at=?,updated_at=?,lease_token=NULL,lease_until=NULL WHERE id=? AND state='verified' AND lease_token=? AND lease_until>?").bind(failures,state,new Date(Date.now()+delay).toISOString(),new Date().toISOString(),job.id,lease,new Date().toISOString()).run()).meta?.changes > 0;
 try{
 const page=await db.prepare("SELECT * FROM family_recovery_manifest_pages WHERE job_id=? AND readback_at IS NULL ORDER BY kind,cursor LIMIT 1").bind(job.id).first();
 const now=new Date().toISOString();
 if(!page){
  await validateRecoveryBackup(env,job,{requireReadback:true});
  await db.prepare("UPDATE family_recovery_jobs SET readback_completed_at=? WHERE id=? AND state='verified' AND switched_at IS NULL AND lease_token=? AND lease_until>? AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages WHERE job_id=? AND readback_at IS NULL)").bind(now,job.id,lease,new Date().toISOString(),job.id).run();return await finish(0,"verified");
 }
 const connection=await getConnection(env,job.source_family_id);
 if(!connection?.root_folder_id||connection.root_folder_id!==page.drive_folder_id)throw Error("Backup folder changed");
 const token=await getToken(env,job.source_family_id);
 const base="https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(page.drive_file_id);
 const get=async suffix=>{const r=await fetcher(base+suffix,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("Backup readback failed");return r.json()};
 const meta=await get("?fields=id,parents,trashed,mimeType");
 if(meta.id!==page.drive_file_id||meta.trashed!==false||meta.mimeType!=="application/json"||!meta.parents?.includes(page.drive_folder_id))throw Error("Backup identity mismatch");
 const rows=await recoveryRows(db,job.source_family_id,page.kind,page.cursor);
 const expected={version:1,recoveryId:job.id,kind:page.kind,cursor:page.cursor,items:rows.slice(0,100),nextCursor:rows.length>100?rows[99].id:null};
 if(expected.items.length!==page.item_count||expected.nextCursor!==page.next_cursor||!sameManifest(await get("?alt=media"),expected))throw Error("Backup content mismatch");
 await db.prepare("UPDATE family_recovery_manifest_pages SET readback_at=? WHERE job_id=? AND kind=? AND cursor=? AND EXISTS(SELECT 1 FROM family_recovery_jobs WHERE id=? AND state='verified' AND switched_at IS NULL AND lease_token=? AND lease_until>?)").bind(now,job.id,page.kind,page.cursor,job.id,lease,new Date().toISOString()).run();
 return await finish(0,'verified');
 }catch{
 const failures=job.failed_count+1;
 await finish(failures,failures>=5?'blocked':'verified',Math.min(3600000,60000*2**Math.min(failures-1,6)));
 }
}
