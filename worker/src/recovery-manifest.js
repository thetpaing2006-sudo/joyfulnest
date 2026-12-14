// Export one bounded page; callers must persist the returned file ID and cursor.
export async function exportRecoveryManifestPage(env,job,{kind,cursor="",getConnection,getToken,fetcher=fetch}){
 if(!["albums","media"].includes(kind))throw new Error("Invalid manifest kind");
 const columns=kind==="albums"?"id,name,moment_date,about_notes,book_style,drive_folder_id,drive_account_id":"id,album_id,drive_file_id,file_name,mime_type,caption,story,photo_date,created_at";
 const table=kind==="albums"?"family_memory_albums":"family_media";
 const rows=(await env.DB.prepare("SELECT "+columns+" FROM "+table+" WHERE family_id=? AND id>? ORDER BY id LIMIT 101").bind(job.source_family_id,cursor).all()).results||[];
 const items=rows.slice(0,100);
 const connection=await getConnection(env,job.source_family_id);
 if(!connection?.root_folder_id)throw new Error("Original Drive folder unavailable");
 const token=await getToken(env,job.source_family_id);
 const name="Joyfulnest-recovery-"+job.id+"-"+kind+"-"+(cursor||"start")+".json";
 const payload=JSON.stringify({version:1,recoveryId:job.id,kind,cursor,items,nextCursor:rows.length>100?items[99].id:null});
 const boundary="jn_"+crypto.randomUUID();
 const metadata={name,parents:[connection.root_folder_id],mimeType:"application/json"};
 const body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+JSON.stringify(metadata)+"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+payload+"\r\n--"+boundary+"--\r\n";
 const response=await fetcher("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,parents,trashed",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"multipart/related; boundary="+boundary},body,signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("Manifest upload failed");
 const file=await response.json();
 if(!file.id||file.trashed!==false||!file.parents?.includes(connection.root_folder_id))throw new Error("Manifest location not confirmed");
 return {fileId:file.id,folderId:connection.root_folder_id,count:items.length,nextCursor:rows.length>100?items[99].id:null};
}
