import {recoveryRows} from "./recovery-kinds.js";
// Export one bounded page; callers must persist the returned file ID and cursor.
export async function exportRecoveryManifestPage(env,job,{kind,cursor="",getConnection,getToken,fetcher=fetch}){
 const rows=await recoveryRows(env.DB,job.source_family_id,kind,cursor);
 const items=rows.slice(0,100);
 const connection=await getConnection(env,job.source_family_id);
 if(!connection?.root_folder_id)throw new Error("Original Drive folder unavailable");
 const token=await getToken(env,job.source_family_id);
 const name="Joyfulnest-recovery-"+job.id+"-"+kind+"-"+(cursor||"start")+".json";
 const payload=JSON.stringify({version:1,recoveryId:job.id,kind,cursor,items,nextCursor:rows.length>100?items[99].id:null});
 const db=env.DB;
 const key=[job.id,kind,cursor];
 const lookup=()=>db.prepare("SELECT * FROM family_recovery_drive_reservations WHERE job_id=? AND kind=? AND cursor=?").bind(...key).first();
 let reservation=await lookup();
 if(!reservation){
  const generated=await fetcher("https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive",{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(15000)});
  if(!generated.ok)throw Error("Drive ID reservation failed");
  const id=(await generated.json()).ids?.[0];
  if(!id)throw Error("Missing Drive ID");
  await db.prepare("INSERT INTO family_recovery_drive_reservations(job_id,kind,cursor,drive_file_id,drive_folder_id) SELECT id,?,?,?,? FROM family_recovery_jobs WHERE id=? AND state='verified' AND lease_token=? AND lease_until>? ON CONFLICT(job_id,kind,cursor) DO NOTHING").bind(kind,cursor,id,connection.root_folder_id,job.id,job.lease_token,new Date().toISOString()).run();
  reservation=await lookup();
 }
 if(!reservation||reservation.drive_folder_id!==connection.root_folder_id)throw Error("Drive reservation unavailable or folder changed");
 const live=await db.prepare("SELECT id FROM family_recovery_jobs WHERE id=? AND state='verified' AND lease_token=? AND lease_until>?").bind(job.id,job.lease_token,new Date().toISOString()).first();
 if(!live)throw Error("Recovery lease expired");
 const boundary="jn_"+crypto.randomUUID();
 const metadata={id:reservation.drive_file_id,name,parents:[connection.root_folder_id],mimeType:"application/json"};
 const body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(metadata)+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+"\r\n--"+boundary+"--\r\n";
 const response=await fetcher("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,parents,trashed",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"multipart/related; boundary="+boundary},body,signal:AbortSignal.timeout(15000)});
 let file;
 if(response.status===409){
  const base="https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(reservation.drive_file_id);
  const get=async suffix=>{const r=await fetcher(base+suffix,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("Reserved file verification failed");return r;};
  file=await (await get("?fields=id,parents,trashed,mimeType")).json();
  if(file.mimeType!=="application/json"||await (await get("?alt=media")).text()!==payload)throw Error("Reserved file content mismatch");
 }else{
  if(!response.ok)throw Error("Manifest upload failed");
  file=await response.json();
 }
 if(file.id!==reservation.drive_file_id||file.trashed!==false||!file.parents?.includes(connection.root_folder_id))throw new Error("Manifest location not confirmed");
 return {fileId:file.id,folderId:connection.root_folder_id,count:items.length,nextCursor:rows.length>100?items[99].id:null};
}

export async function checkpointRecoveryManifestPage(env,job,options){
 const db=env.DB;
 const existing=await db.prepare("SELECT * FROM family_recovery_manifest_pages WHERE job_id=? AND kind=? AND cursor=?").bind(job.id,options.kind,options.cursor||"").first();
 if(existing)return {fileId:existing.drive_file_id,folderId:existing.drive_folder_id,count:existing.item_count,nextCursor:existing.next_cursor};
 const result=await exportRecoveryManifestPage(env,job,options);
 const receipt=await db.prepare("INSERT INTO family_recovery_manifest_pages(job_id,kind,cursor,next_cursor,drive_file_id,drive_folder_id,item_count,created_at) SELECT id,?,?,?,?,?,?,? FROM family_recovery_jobs WHERE id=? AND state='verified' AND lease_token=? AND lease_until>? ON CONFLICT DO NOTHING").bind(options.kind,options.cursor||"",result.nextCursor,result.fileId,result.folderId,result.count,new Date().toISOString(),job.id,job.lease_token,new Date().toISOString()).run();
 if(!receipt.meta?.changes)throw new Error("Manifest receipt not committed; recovery remains blocked");
 return result;
}
