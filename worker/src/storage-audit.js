import {isAppearanceAdmin} from "./platform-appearance.js";
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
// Read-only, family-scoped, bounded keyset pages. No Drive/R2 calls or scheduled scan.
const queries={
 drive:"SELECT a.id AS cursor,CASE WHEN a.drive_account_id IS NOT NULL AND d.id IS NULL THEN 'mapped_account_missing' WHEN a.drive_account_id IS NULL AND c.family_id IS NULL THEN 'primary_connection_missing' WHEN COALESCE(CASE WHEN a.drive_account_id IS NULL THEN c.root_folder_id ELSE d.root_folder_id END,'')='' THEN 'root_folder_missing' WHEN COALESCE(a.drive_folder_id,'')='' THEN 'album_folder_missing' ELSE 'ok' END AS finding FROM family_memory_albums a LEFT JOIN family_drive_accounts d ON d.id=a.drive_account_id AND d.family_id=a.family_id LEFT JOIN family_drive_connections c ON c.family_id=a.family_id WHERE a.family_id=? AND a.id>? ORDER BY a.id LIMIT ?",
 media:"SELECT m.id AS cursor,CASE WHEN m.album_id IS NULL OR a.id IS NULL THEN 'album_missing' WHEN m.moderation_status='approved' AND (m.drive_file_id IS NULL OR m.drive_file_id='') THEN 'original_id_missing' WHEN m.moderation_status='deleting' AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=m.family_id AND j.media_id=m.id AND j.job_type='media' AND j.status IN ('pending','retry')) THEN 'delete_job_missing' ELSE 'ok' END AS finding FROM family_media m LEFT JOIN family_memory_albums a ON a.id=m.album_id AND a.family_id=m.family_id WHERE m.family_id=? AND m.id>? ORDER BY m.id LIMIT ?",
 cache:"SELECT c.object_key AS cursor,CASE WHEN m.id IS NULL THEN 'media_missing' WHEN m.moderation_status='deleting' THEN 'media_deleting' WHEN c.state IN ('pending','deleting') AND c.expires_at<=CAST(strftime('%s','now') AS INTEGER)*1000 THEN 'expired_claim' ELSE 'ok' END AS finding FROM photo_r2_pilot_objects c LEFT JOIN family_media m ON m.id=c.media_id AND m.family_id=c.family_id WHERE c.family_id=? AND c.object_key>? ORDER BY c.object_key LIMIT ?",
 uploads:"SELECT s.id AS cursor,CASE WHEN s.status='complete' AND m.id IS NULL THEN 'completed_media_missing' WHEN s.status='pending' AND s.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') THEN 'expired_pending' WHEN a.id IS NULL THEN 'album_missing' ELSE 'ok' END AS finding FROM memory_upload_sessions s LEFT JOIN family_media m ON m.id=s.media_id AND m.family_id=s.family_id LEFT JOIN family_memory_albums a ON a.id=s.album_id AND a.family_id=s.family_id WHERE s.family_id=? AND s.id>? ORDER BY s.id LIMIT ?",
 deletes:"SELECT j.id AS cursor,CASE WHEN j.status='retry' THEN 'retry_pending' WHEN j.job_type='media' AND m.id IS NULL THEN 'media_already_absent' WHEN j.job_type='album' AND a.id IS NULL THEN 'album_already_absent' ELSE 'ok' END AS finding FROM memory_delete_jobs j LEFT JOIN family_media m ON m.id=j.media_id AND m.family_id=j.family_id LEFT JOIN family_memory_albums a ON a.id=j.album_id AND a.family_id=j.family_id WHERE j.family_id=? AND j.id>? ORDER BY j.id LIMIT ?"
};
export function summarizeAudit(rows,limit){
 const page=rows.slice(0,limit),counts={};for(const row of page)counts[row.finding]=(counts[row.finding]||0)+1;
 return {scanned:page.length,counts,nextCursor:rows.length>limit?page[page.length-1].cursor:null};
}
export async function storageConsistencyAudit(request,env,session){
 if(!await isAppearanceAdmin(env,session))return reply({error:"Global Admin only."},403);
 if(request.method!=="GET")return reply({error:"Method not allowed."},405);
 const params=new URL(request.url).searchParams,family=params.get("familyId")||"",mode=params.get("mode")||"media",cursor=params.get("cursor")||"",raw=params.get("limit")||"50";
 if(!family||family.length>128||cursor.length>1024||!Object.hasOwn(queries,mode)||!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100)return reply({error:"Invalid audit scope or page size."},400);
 const found=await env.DB.prepare("SELECT id FROM families WHERE id=?").bind(family).first();if(!found)return reply({error:"Family not found."},404);
 const limit=Number(raw);
 try{const result=await env.DB.prepare(queries[mode]).bind(family,cursor,limit+1).all();return reply({mode,familyId:family,...summarizeAudit(result.results||[],limit),readOnly:true,externalFilesVerified:false});}
 catch(error){if(/no such table/i.test(String(error?.message)))return reply({error:"Audit source not configured.",mode},503);throw error;}
}
