// 06A: logical deletion only. No Drive requests, no R2 writes or physical cleanup.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const check=(ok,status,message)=>{if(!ok)fail(status,message);};
const admin=s=>['owner','admin'].includes(s.role);
async function actor(db,s,runtime){
 check(s&&id(s.family_id)&&id(s.user_id)&&s.role!=='guest',403,'Family membership required');
 const row=await db.prepare("SELECT m.role FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? AND m.user_id=? AND m.status='active' AND u.status='active'").bind(s.family_id,s.user_id).first();
 check(row&&row.role===s.role,403,'Active membership required');
 check(await runtime.checkWriteAllowed(s.family_id)===true,409,'Family recovery/write lock');
}
const stamp=runtime=>runtime.clock().toISOString();

export async function removeDevicePost(db,s,postId,runtime){
 check(id(postId),400,'Invalid post ID');await actor(db,s,runtime);
 const f=s.family_id,u=s.user_id;
 const find=()=>db.prepare("SELECT p.author_user_id,p.deleted_at FROM hub_device_posts l JOIN family_hub_posts p ON p.id=l.post_id AND p.family_id=l.family_id WHERE l.family_id=? AND l.post_id=?").bind(f,postId).first();
 const row=await find();check(row,404,'Post not found');check(admin(s)||row.author_user_id===u,403,'Post removal restricted');
 if(row.deleted_at)return {ok:true,reused:true};
 try{
  const now=stamp(runtime);
  const result=await db.batch([
   db.prepare("INSERT INTO hub_device_post_removals(family_id,post_id,removed_by,removed_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING").bind(f,postId,u,now),
   // Keep existing social cleanup semantics; never touch album or photo rows.
   ...['hub_post_comments','hub_post_reactions'].map(table=>db.prepare("DELETE FROM "+table+" WHERE family_id=? AND post_id=? AND EXISTS(SELECT 1 FROM hub_device_post_removals d WHERE d.family_id=? AND d.post_id=?)").bind(f,postId,f,postId)),
   db.prepare("DELETE FROM notifications WHERE family_id=? AND event_type='family_post' AND resource_id=? AND EXISTS(SELECT 1 FROM hub_device_post_removals d WHERE d.family_id=? AND d.post_id=?)").bind(f,postId,f,postId)
  ]);
  check((await find())?.deleted_at,409,'Post removal not confirmed');
  return {ok:true,reused:!result[0]?.meta?.changes};
 }catch(e){
  // A competing successful removal is safe to acknowledge after reauthorization.
  await actor(db,s,runtime);const latest=await find();if(latest?.deleted_at&&(admin(s)||latest.author_user_id===u))return {ok:true,reused:true};
  throw e;
 }
}
export async function removeSharedAlbumPhoto(db,s,albumId,photoId,runtime){
 check(id(albumId)&&id(photoId),400,'Invalid album photo ID');await actor(db,s,runtime);
 const f=s.family_id,u=s.user_id;
 const find=()=>db.prepare(`SELECT b.user_id,a.deletion_state,d.removed_at FROM hub_device_album_refs r
 JOIN hub_device_batches b ON b.id=r.batch_id AND b.family_id=r.family_id
 JOIN hub_device_posts l ON l.batch_id=b.id AND l.family_id=b.family_id
 JOIN family_memory_albums a ON a.id=r.album_id AND a.family_id=r.family_id
 LEFT JOIN hub_device_album_ref_removals d ON d.family_id=r.family_id AND d.album_id=r.album_id AND d.photo_id=r.photo_id
 WHERE r.family_id=? AND r.album_id=? AND r.photo_id=?`).bind(f,albumId,photoId).first();
 const row=await find();check(row,404,'Album photo not found');check(admin(s)||row.user_id===u,403,'Album photo removal restricted');
 if(row.removed_at)return {ok:true,reused:true};
 check(row.deletion_state==='active',409,'Album unavailable');
 try{
  const result=await db.prepare("INSERT INTO hub_device_album_ref_removals(family_id,album_id,photo_id,removed_by,removed_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING").bind(f,albumId,photoId,u,stamp(runtime)).run();
  check((await find())?.removed_at,409,'Album photo removal not confirmed');
  return {ok:true,reused:!result.meta?.changes};
 }catch(e){
  await actor(db,s,runtime);const latest=await find();if(latest?.removed_at&&(admin(s)||latest.user_id===u))return {ok:true,reused:true};
  throw e;
 }
}
export async function removeSharedAlbum(db,s,albumId,runtime){
 check(id(albumId),400,'Invalid album ID');await actor(db,s,runtime);
 const f=s.family_id,u=s.user_id;
 const find=()=>db.prepare(`SELECT a.created_by,a.deletion_state,d.removed_at,
 EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=a.family_id AND r.album_id=a.id) AS shared,
 EXISTS(SELECT 1 FROM hub_device_album_refs r JOIN hub_device_batches b ON b.id=r.batch_id AND b.family_id=r.family_id WHERE r.family_id=a.family_id AND r.album_id=a.id AND b.user_id IS NOT ? AND NOT EXISTS(SELECT 1 FROM hub_device_album_ref_removals x WHERE x.family_id=r.family_id AND x.album_id=r.album_id AND x.photo_id=r.photo_id)) AS other_contributors,
 (EXISTS(SELECT 1 FROM family_media m WHERE m.family_id=a.family_id AND m.album_id=a.id)
 OR EXISTS(SELECT 1 FROM family_media_references r WHERE r.family_id=a.family_id AND r.album_id=a.id)
 OR EXISTS(SELECT 1 FROM memory_upload_sessions m WHERE m.family_id=a.family_id AND m.album_id=a.id AND m.status='pending')
 OR EXISTS(SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=a.family_id AND j.album_id=a.id)) AS legacy_block
 FROM family_memory_albums a LEFT JOIN hub_device_album_removals d ON d.family_id=a.family_id AND d.album_id=a.id
 WHERE a.family_id=? AND a.id=?`).bind(u,f,albumId).first();
 const allowed=row=>admin(s)||row.created_by===u&&!row.other_contributors;
 const row=await find();check(row?.shared,404,'Shared album not found');check(allowed(row),403,'Album removal restricted');
 if(row.removed_at&&row.deletion_state==='deleting')return {ok:true,reused:true};
 check(row.deletion_state==='active'&&!row.legacy_block,409,'Legacy media or active album jobs require reconciliation');
 try{
  const result=await db.prepare("INSERT INTO hub_device_album_removals(family_id,album_id,removed_by,removed_at) VALUES(?,?,?,?) ON CONFLICT DO NOTHING").bind(f,albumId,u,stamp(runtime)).run();
  const latest=await find();check(latest?.removed_at&&latest.deletion_state==='deleting',409,'Album removal not confirmed');
  return {ok:true,reused:!result.meta?.changes};
 }catch(e){
  await actor(db,s,runtime);const latest=await find();if(latest?.removed_at&&latest.deletion_state==='deleting'&&allowed(latest))return {ok:true,reused:true};
  throw e;
 }
}

// Internal 06B input, NOT physical deletion eligibility. Missing/ambiguous
// metadata must remain unresolved, even when the visible reference count is zero.
export async function sharedMediaReferenceState(db,f,photoId){
 check(id(f)&&id(photoId),400,'Invalid media reference');
 const row=await db.prepare(`SELECT b.state AS batch_state,p.state AS photo_state,l.post_id,h.id AS post_row,h.deleted_at,
 t.batch_id AS target,p.drive_file_id,i.mode,
 (SELECT count(*) FROM hub_device_album_refs r WHERE r.family_id=c.family_id AND r.photo_id=c.photo_id) AS ref_total,
 EXISTS(SELECT 1 FROM hub_device_album_refs r JOIN family_memory_albums a ON a.family_id=r.family_id AND a.id=r.album_id WHERE r.family_id=c.family_id AND r.photo_id=c.photo_id AND ((i.mode='existing' AND a.id=i.album_id AND a.drive_folder_id=i.album_folder_id AND a.drive_account_id IS i.drive_account_id) OR (i.mode='new' AND EXISTS(SELECT 1 FROM hub_device_new_albums n WHERE n.batch_id=b.id AND n.family_id=b.family_id AND n.album_id=a.id AND n.folder_id=a.drive_folder_id AND n.drive_account_id IS a.drive_account_id AND n.state='committed')))) AS mapped_album,
 (SELECT count(*) FROM hub_device_album_refs r JOIN family_memory_albums a ON a.family_id=r.family_id AND a.id=r.album_id AND a.deletion_state='active'
 WHERE r.family_id=c.family_id AND r.photo_id=c.photo_id AND NOT EXISTS(SELECT 1 FROM hub_device_album_ref_removals d WHERE d.family_id=r.family_id AND d.album_id=r.album_id AND d.photo_id=r.photo_id)) AS album_count,
 EXISTS(SELECT 1 FROM hub_device_album_refs r LEFT JOIN family_memory_albums a ON a.family_id=r.family_id AND a.id=r.album_id
 WHERE r.family_id=c.family_id AND r.photo_id=c.photo_id AND (a.id IS NULL OR (a.deletion_state IS NOT 'active' AND NOT EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=r.family_id AND d.album_id=r.album_id)))) AS ambiguous_album
 FROM hub_device_media_claims c JOIN hub_device_photos p ON p.id=c.photo_id AND p.family_id=c.family_id AND p.batch_id=c.batch_id
 JOIN hub_device_batches b ON b.id=c.batch_id AND b.family_id=c.family_id AND b.drive_account_id IS c.drive_account_id
 LEFT JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id AND i.drive_account_id IS b.drive_account_id
 LEFT JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 LEFT JOIN hub_device_posts l ON l.batch_id=b.id AND l.family_id=b.family_id
 LEFT JOIN family_hub_posts h ON h.id=l.post_id AND h.family_id=l.family_id
 WHERE c.family_id=? AND c.photo_id=? AND c.sha256=p.sha256`).bind(f,photoId).first();
 if(!row||row.batch_state!=='sealed'||row.photo_state!=='verified'||!row.target||!id(row.drive_file_id)||!row.post_id||!row.post_row||row.ambiguous_album||!['off','existing','new'].includes(row.mode)||(row.mode==='off'?Number(row.ref_total)!==0:Number(row.ref_total)!==1||!row.mapped_album))return {state:'unresolved'};
 const postReferences=row.deleted_at?0:1,albumReferences=Number(row.album_count);
 return {state:postReferences+albumReferences?'retained':'unreferenced',postReferences,albumReferences};
}
