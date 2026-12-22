// 05B: shared metadata ledger, never copies a physical object.
// An exact-hash collision is rejected before upload. Cross-family reuse is forbidden.
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const check=(ok,status,message)=>{if(!ok)fail(status,message);};
export function rejectRepeatedPhotoHashes(photos){
 check(new Set(photos.map(p=>p.sha256)).size===photos.length,409,'Duplicate photo in selection');
}
export function sharedMediaClaimStatements(db,f,b,a,photos){
 rejectRepeatedPhotoHashes(photos);
 return photos.map(p=>db.prepare('INSERT INTO hub_device_media_claims(photo_id,batch_id,family_id,drive_account_id,sha256) VALUES(?,?,?,?,?)').bind(p.id,b,f,a,p.sha256));
}
export async function checkSharedClaimConflict(db,f,photos){
 const row=await db.prepare('SELECT 1 AS found FROM hub_device_media_claims WHERE family_id=? AND sha256 IN (SELECT value FROM json_each(?)) LIMIT 1').bind(f,JSON.stringify(photos.map(p=>p.sha256))).first();
 if(row)fail(409,'Photo already reserved or stored for this family');
}
export async function requireSharedClaims(db,b,photos){
 const {results=[]}=await db.prepare('SELECT photo_id,drive_account_id,sha256 FROM hub_device_media_claims WHERE family_id=? AND batch_id=?').bind(b.family_id,b.id).all();
 const byId=new Map(results.map(r=>[r.photo_id,r]));
 check(results.length===photos.length&&photos.every(p=>byId.get(p.id)?.sha256===p.sha256&&byId.get(p.id)?.drive_account_id===b.drive_account_id),409,'Shared media reservation unavailable');
}
export function sharedAlbumReferenceStatements(db,b,intent,photos,provisioned){
 const albumId=intent?.mode==='existing'?intent.album_id:provisioned?.album_id;
 check((intent?.mode==='existing'||(intent?.mode==='new'&&provisioned?.state==='ready'&&provisioned.batch_id===b.id&&provisioned.family_id===b.family_id&&provisioned.drive_account_id===b.drive_account_id&&provisioned.album_name===intent.album_name))&&id(albumId)&&intent.drive_account_id===b.drive_account_id,409,'Album reference unavailable');
 return photos.map(p=>db.prepare('INSERT INTO hub_device_album_refs(family_id,album_id,photo_id,batch_id) VALUES(?,?,?,?)')
  .bind(b.family_id,albumId,p.id,b.id));
}

// Gallery reader; exposed only in explicitly authorized shared staging. Album visibility is
// independent of post visibility and post soft deletion. Only published refs
// are readable. Never return a token, Drive ID, checksum or storage path.
async function albumActor(db,s,albumId){
 check(s&&id(s.family_id)&&id(s.user_id)&&id(albumId),400,'Invalid album request');
 const row=await db.prepare(`SELECT a.id FROM family_memory_albums a
 JOIN family_members m ON m.family_id=a.family_id AND m.user_id=? AND m.status='active' AND m.role=?
 JOIN users u ON u.id=m.user_id AND u.status='active'
 WHERE a.family_id=? AND a.id=? AND a.deletion_state='active'
 AND (?=0 OR EXISTS(SELECT 1 FROM app_settings v WHERE v.key='album.audience.'||a.id AND v.family_id=a.family_id AND v.scope='family' AND v.value_json='true'))`).bind(s.user_id,s.role,s.family_id,albumId,s.role==='guest'?1:0).first();
 check(row,404,'Album not found');
}
const albumJoin=` FROM hub_device_album_refs r
 JOIN hub_device_media_claims c ON c.photo_id=r.photo_id AND c.family_id=r.family_id AND c.batch_id=r.batch_id
 JOIN hub_device_photos p ON p.id=r.photo_id AND p.batch_id=r.batch_id AND p.family_id=r.family_id AND p.sha256=c.sha256
 JOIN hub_device_batches b ON b.id=r.batch_id AND b.family_id=r.family_id AND b.drive_account_id IS c.drive_account_id
 JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 JOIN hub_device_posts l ON l.batch_id=b.id AND l.family_id=b.family_id
 JOIN family_memory_albums a ON a.family_id=r.family_id AND a.id=r.album_id AND a.deletion_state='active' AND a.drive_account_id IS b.drive_account_id
 JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id AND ((i.mode='existing' AND i.album_id=a.id AND i.album_folder_id=a.drive_folder_id) OR i.mode='new')
 WHERE r.family_id=? AND r.album_id=? AND b.state='sealed' AND p.state='verified'
 AND NOT EXISTS(SELECT 1 FROM hub_device_album_ref_removals d WHERE d.family_id=r.family_id AND d.album_id=r.album_id AND d.photo_id=r.photo_id)`;
// Old 05B fixtures do not have the new-album table. The full stage bridge
// requires it and rechecks committed album identity before every gallery read.
const fullAlbumGuard=" AND i.drive_account_id IS b.drive_account_id AND (i.mode='existing' OR EXISTS(SELECT 1 FROM hub_device_new_albums n WHERE n.family_id=b.family_id AND n.batch_id=b.id AND n.album_id=a.id AND n.album_name=i.album_name AND n.root_folder_id=t.root_folder_id AND n.folder_id=a.drive_folder_id AND n.drive_account_id IS a.drive_account_id AND n.state='committed'))";
export async function listSharedAlbumPhotos(db,s,albumId,offset=0,{strictNewAlbum=false}={}){
 check(Number.isSafeInteger(offset)&&offset>=0,400,'Invalid album offset');
 await albumActor(db,s,albumId);
 const {results=[]}=await db.prepare('SELECT p.id AS photoId,p.caption,p.position,b.created_at AS createdAt'+albumJoin+(strictNewAlbum?fullAlbumGuard:'')+' ORDER BY b.created_at DESC,b.id,p.position LIMIT 51 OFFSET ?').bind(s.family_id,albumId,offset).all();
 await albumActor(db,s,albumId);
 return {photos:results.slice(0,50),hasMore:results.length>50};
}
export async function readSharedAlbumPhoto(db,s,albumId,photoId,drive,{strictNewAlbum=false}={}){
 check(id(photoId)&&typeof drive?.readVerifiedPhoto==='function',400,'Invalid photo request');
 await albumActor(db,s,albumId);
 const lookup=()=>db.prepare('SELECT p.*,b.state AS batch_state,b.drive_account_id,t.root_folder_id,t.folder_id'+albumJoin+(strictNewAlbum?fullAlbumGuard:'')+' AND p.id=?').bind(s.family_id,albumId,photoId).first();
 const p=await lookup();check(p,404,'Photo not found');
 const data=await drive.readVerifiedPhoto({id:p.batch_id,family_id:p.family_id,state:p.batch_state,drive_account_id:p.drive_account_id},p);
 await albumActor(db,s,albumId);check(await lookup(),404,'Photo not found');
 return new Response(data,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'inline'}});
}
