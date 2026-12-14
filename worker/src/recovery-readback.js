import {validateRecoveryBackup} from "./recovery-backup-validation.js";
export function sameManifest(actual,expected){
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 return JSON.stringify(canonical(actual))===JSON.stringify(canonical(expected));
}
export async function processRecoveryReadback(env,{getConnection,getToken,fetcher=fetch}){
 const db=env.DB;
 const job=await db.prepare("SELECT * FROM family_recovery_jobs WHERE state='verified' AND backup_completed_at IS NOT NULL AND readback_completed_at IS NULL AND switched_at IS NULL ORDER BY updated_at,id LIMIT 1").first();
 if(!job)return;
 const page=await db.prepare("SELECT * FROM family_recovery_manifest_pages WHERE job_id=? AND readback_at IS NULL ORDER BY kind,cursor LIMIT 1").bind(job.id).first();
 const now=new Date().toISOString();
 if(!page){
  await validateRecoveryBackup(env,job);
  await db.prepare("UPDATE family_recovery_jobs SET readback_completed_at=? WHERE id=? AND state='verified' AND switched_at IS NULL AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages WHERE job_id=? AND readback_at IS NULL)").bind(now,job.id,job.id).run();return;
 }
 const connection=await getConnection(env,job.source_family_id);
 if(!connection?.root_folder_id||connection.root_folder_id!==page.drive_folder_id)throw Error("Backup folder changed");
 const token=await getToken(env,job.source_family_id);
 const base="https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(page.drive_file_id);
 const get=async suffix=>{const r=await fetcher(base+suffix,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("Backup readback failed");return r.json()};
 const meta=await get("?fields=id,parents,trashed,mimeType");
 if(meta.id!==page.drive_file_id||meta.trashed!==false||meta.mimeType!=="application/json"||!meta.parents?.includes(page.drive_folder_id))throw Error("Backup identity mismatch");
 const columns=page.kind==="albums"?"id,name,moment_date,about_notes,book_style,drive_folder_id,drive_account_id":"id,album_id,drive_file_id,file_name,mime_type,caption,story,photo_date,created_at";
 if(!["albums","media"].includes(page.kind))throw Error("Invalid manifest kind");
 const table=page.kind==="albums"?"family_memory_albums":"family_media";
 const rows=(await db.prepare("SELECT "+columns+" FROM "+table+" WHERE family_id=? AND id>? ORDER BY id LIMIT 101").bind(job.source_family_id,page.cursor).all()).results||[];
 const expected={version:1,recoveryId:job.id,kind:page.kind,cursor:page.cursor,items:rows.slice(0,100),nextCursor:rows.length>100?rows[99].id:null};
 if(expected.items.length!==page.item_count||expected.nextCursor!==page.next_cursor||!sameManifest(await get("?alt=media"),expected))throw Error("Backup content mismatch");
 await db.prepare("UPDATE family_recovery_manifest_pages SET readback_at=? WHERE job_id=? AND kind=? AND cursor=? AND EXISTS(SELECT 1 FROM family_recovery_jobs WHERE id=? AND state='verified' AND switched_at IS NULL)").bind(now,job.id,page.kind,page.cursor,job.id).run();
}
