// 08C: disposable SQLite fixture only. Not D1 migration or public API.
// No Drive reads, writes, moves, deletes or supplement access in this module.
import {randomUUID,createHash} from 'node:crypto';
import {photoKey} from '../../src/photo-r2-pilot.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const role=x=>['owner','family_admin','parent','child'].includes(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const hash=x=>createHash('sha256').update(x).digest('hex');
export function installLocalGallerySchema(db){
 db.exec(`
  CREATE TABLE local_v2_album_refs (
   family_id TEXT NOT NULL REFERENCES families(id),album_id TEXT NOT NULL REFERENCES family_memory_albums(id),
   photo_id TEXT NOT NULL REFERENCES local_v2_photos(id),added_by TEXT NOT NULL REFERENCES users(id),
   album_folder_id TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(family_id,album_id,photo_id)
  );
  CREATE INDEX local_v2_album_refs_photo ON local_v2_album_refs(photo_id);
  CREATE TRIGGER local_v2_photo_post_guard BEFORE INSERT ON family_hub_posts
  WHEN NEW.photo_batch_id IS NOT NULL AND NOT EXISTS(
   SELECT 1 FROM local_v2_batches b WHERE b.id=NEW.photo_batch_id AND b.post_id=NEW.id
    AND b.family_id=NEW.family_id AND b.user_id=NEW.author_user_id AND b.destination='living'
    AND b.photo_count=(SELECT count(*) FROM local_v2_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id))
  BEGIN SELECT RAISE(ABORT,'v2 post requires complete canonical photo batch'); END;
  CREATE TRIGGER local_v2_post_binding_guard BEFORE UPDATE OF photo_batch_id,id,family_id,author_user_id ON family_hub_posts
  WHEN NEW.photo_batch_id IS NOT OLD.photo_batch_id OR (OLD.photo_batch_id IS NOT NULL AND
    (NEW.id IS NOT OLD.id OR NEW.family_id IS NOT OLD.family_id OR NEW.author_user_id IS NOT OLD.author_user_id))
  BEGIN SELECT RAISE(ABORT,'v2 post binding immutable'); END;
  CREATE TRIGGER local_v2_ref_insert_guard BEFORE INSERT ON local_v2_album_refs
  WHEN NOT EXISTS(SELECT 1 FROM local_v2_photos p JOIN local_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
   JOIN family_hub_posts h ON h.id=b.post_id AND h.family_id=b.family_id AND h.deleted_at IS NULL
   JOIN family_memory_albums a ON a.id=NEW.album_id AND a.family_id=NEW.family_id
   WHERE p.id=NEW.photo_id AND p.family_id=NEW.family_id AND b.destination='living' AND a.deletion_state='active'
    AND a.drive_account_id IS b.drive_account_id AND a.drive_folder_id=NEW.album_folder_id)
  BEGIN SELECT RAISE(ABORT,'v2 album reference scope mismatch'); END;
  -- Fail closed until lifecycle reconciliation is implemented; soft-delete post permitted.
  CREATE TRIGGER local_v2_physical_no_delete BEFORE DELETE ON local_v2_photos BEGIN SELECT RAISE(ABORT,'v2 lifecycle reconciliation required'); END;
  CREATE TRIGGER local_v2_physical_no_update BEFORE UPDATE ON local_v2_photos BEGIN SELECT RAISE(ABORT,'v2 canonical photo immutable'); END;
  CREATE TRIGGER local_v2_batch_no_update BEFORE UPDATE ON local_v2_batches BEGIN SELECT RAISE(ABORT,'v2 canonical batch immutable'); END;
  CREATE TRIGGER local_v2_ref_no_update BEFORE UPDATE ON local_v2_album_refs BEGIN SELECT RAISE(ABORT,'v2 album reference immutable'); END;
  CREATE TRIGGER local_v2_ref_no_delete BEFORE DELETE ON local_v2_album_refs BEGIN SELECT RAISE(ABORT,'v2 lifecycle reconciliation required'); END;
  CREATE TRIGGER local_v2_album_no_remap BEFORE UPDATE ON family_memory_albums
  WHEN (NEW.drive_folder_id IS NOT OLD.drive_folder_id OR NEW.drive_account_id IS NOT OLD.drive_account_id OR NEW.family_id IS NOT OLD.family_id OR NEW.id IS NOT OLD.id OR NEW.deletion_state IS NOT OLD.deletion_state)
   AND (EXISTS(SELECT 1 FROM local_v2_album_refs r WHERE r.album_id=OLD.id AND r.family_id=OLD.family_id)
    OR EXISTS(SELECT 1 FROM local_v2_batches b WHERE b.album_id=OLD.id AND b.family_id=OLD.family_id))
  BEGIN SELECT RAISE(ABORT,'v2 album lifecycle reconciliation required'); END;
 `);
}
export function createLocalGalleryV2({db,member,permitted,tx,readCache,renewCache=null,providerReferences,listPost}){
 const now=()=>new Date().toISOString();
 const primary=s=>{const m=member(s,now());return m&&role(m.role)&&m.primaries===1?m:null;};
 const recovery=s=>db.prepare('SELECT 1 FROM family_recovery_jobs WHERE source_family_id=? OR target_family_id=? LIMIT 1').get(s.family_id,s.family_id);
 const album=(s,a)=>id(a)?db.prepare("SELECT id,drive_account_id,drive_folder_id FROM family_memory_albums WHERE id=? AND family_id=? AND deletion_state='active'").get(a,s.family_id):null;
 const connected=(f,a)=>a===null?db.prepare("SELECT 1 FROM family_drive_connections WHERE family_id=? AND length(refresh_token_encrypted)>0").get(f):db.prepare("SELECT 1 FROM family_drive_accounts WHERE id=? AND family_id=? AND length(refresh_token_encrypted)>0").get(a,f);
 const listRows=db.prepare(`SELECT p.id AS photoId,p.position,p.caption,b.created_at AS publishedAt
  FROM local_v2_photos p JOIN local_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
  WHERE p.family_id=? AND b.drive_account_id IS ? AND
   ((b.destination='memory' AND b.album_id=? AND b.archive_folder_id=?)
   OR EXISTS(SELECT 1 FROM local_v2_album_refs r WHERE r.photo_id=p.id AND r.family_id=p.family_id AND r.album_id=? AND r.album_folder_id=?))
  ORDER BY b.created_at DESC,b.id,p.position,p.id LIMIT ? OFFSET ?`);
 function albumPage(s,a,offset=0){
  check(Number.isSafeInteger(offset)&&offset>=0&&offset<=5000,'invalid-gallery-offset');
  const m=primary(s),target=m&&album(s,a);if(!target||!connected(s.family_id,target.drive_account_id)||recovery(s))return null;
  const rows=listRows.all(s.family_id,target.drive_account_id,a,target.drive_folder_id,a,target.drive_folder_id,51,offset);
  return {photos:rows.slice(0,50).map(({publishedAt,...p})=>({...p,version:2})),hasMore:rows.length>50};
 }
 function postPage(s,p){
  if(!id(p)||!member(s,now())||recovery(s))return null;
  const rows=listPost(s,p);return rows.length?{photos:rows.map(x=>({...x,version:2})),hasMore:false}:null;
 }
 function saveToMemories(s,{postId,albumId,photoIds}={}){
  check(id(postId)&&id(albumId)&&Array.isArray(photoIds)&&photoIds.length>=1&&photoIds.length<=9&&photoIds.every(id)&&new Set(photoIds).size===photoIds.length,'invalid-save-request');
  return tx(()=>{
   const m=primary(s);check(m&&permitted(m,'memory')&&!recovery(s),'save-not-authorized');
   const target=album(s,albumId);check(target&&connected(s.family_id,target.drive_account_id),'save-album-unavailable');
   const allowed=new Set((postPage(s,postId)?.photos??[]).map(x=>x.photoId));
   const get=db.prepare('SELECT b.drive_account_id FROM local_v2_photos p JOIN local_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id WHERE p.id=? AND p.family_id=? AND b.post_id=?');
   const insert=db.prepare('INSERT INTO local_v2_album_refs VALUES(?,?,?,?,?,?) ON CONFLICT(family_id,album_id,photo_id) DO NOTHING');
   const time=now();let added=0;
   for(const p of photoIds){
    check(allowed.has(p),'save-photo-not-authorized');
    const source=get.get(p,s.family_id,postId);check(source&&source.drive_account_id===target.drive_account_id,'save-account-mismatch');
    added+=Number(insert.run(s.family_id,albumId,p,s.user_id,target.drive_folder_id,time).changes);
   }
   if(added)db.prepare('INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),s.family_id,s.user_id,'memory_upload',albumId+':'+s.user_id+':'+randomUUID(),time,time);
   return {saved:true,added,reused:photoIds.length-added,photoIds:[...photoIds]};
  });
 }
 // Per-object authorization: no direct R2 URLs, no raw private/archive bytes.
 function asset(s,{scope,scopeId,photoId,kind},allowExpired=false){
  if(!id(scopeId)||!id(photoId)||!['viewer','thumbnail'].includes(kind)||!member(s,now())||recovery(s))return null;
  let allowed=false;
  if(scope==='post')allowed=!!postPage(s,scopeId)?.photos.some(p=>p.photoId===photoId);
  if(scope==='album'){
   const a=primary(s)&&album(s,scopeId);
   if(a&&connected(s.family_id,a.drive_account_id))allowed=!!db.prepare(`SELECT 1 FROM local_v2_photos p JOIN local_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
    WHERE p.id=? AND p.family_id=? AND b.drive_account_id IS ? AND ((b.destination='memory' AND b.album_id=? AND b.archive_folder_id=?)
    OR EXISTS(SELECT 1 FROM local_v2_album_refs r WHERE r.photo_id=p.id AND r.family_id=p.family_id AND r.album_id=? AND r.album_folder_id=?))`).get(photoId,s.family_id,a.drive_account_id,scopeId,a.drive_folder_id,scopeId,a.drive_folder_id);
  }
  if(!allowed||providerReferences!==true)return null;
  const p=db.prepare('SELECT p.*,b.drive_account_id FROM local_v2_photos p JOIN local_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id WHERE p.id=? AND p.family_id=?').get(photoId,s.family_id);
  if(!p||!connected(s.family_id,p.drive_account_id))return null;
  const key=photoKey(s.family_id,p.id,kind,p.archive_ref),mime=p[kind+'_mime'],sha256=p[kind+'_sha256'];
  if(p[kind+'_ref']!==key||!['image/webp','image/jpeg'].includes(mime)||!/^[0-9a-f]{64}$/.test(sha256))return null;
  const row=db.prepare("SELECT bytes,expires_at FROM photo_r2_pilot_objects WHERE object_key=? AND family_id=? AND media_id=? AND kind=? AND drive_file_id=? AND state='ready' AND (?=1 OR expires_at>?) AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?)").get(key,s.family_id,p.id,kind,p.archive_ref,allowExpired?1:0,Date.now(),s.family_id);
  const limit=kind==='viewer'?600000:80000;
  return row&&row.bytes>0&&row.bytes<=limit?{key,mime,sha256,size:row.bytes,familyId:s.family_id,photoId:p.id,kind,driveFileId:p.archive_ref,expiresAt:row.expires_at}:null;
 }
 async function readMedia(s,q){
  let proof=asset(s,q),renewed=null;
  // An authorized primary member may renew a retained expired R2 object.
  // No guest renewal, no Drive read or regeneration on the read request.
  if(!proof&&role(s?.role)&&typeof renewCache==='function'){
   const stale=asset(s,q,true);
   if(stale&&stale.expiresAt<=Date.now()){
    renewed=await renewCache(Object.freeze({...stale}),()=>{const fresh=asset(s,q,true);return !!fresh&&JSON.stringify(fresh)===JSON.stringify(stale);}).catch(()=>null);
    proof=asset(s,q);
    if(proof&&renewed){const {expiresAt:old,...prior}=stale,{expiresAt:next,...current}=proof;if(JSON.stringify(prior)!==JSON.stringify(current))renewed=null;}
   }
  }
  if(!proof||typeof readCache!=='function')return null;
  const blob=renewed??await readCache(Object.freeze({...proof}));if(!(blob instanceof Blob)||blob.type!==proof.mime||blob.size!==proof.size||hash(new Uint8Array(await blob.arrayBuffer()))!==proof.sha256)return null;
  // Recheck scope, session, share, recovery and exact cache entry after await.
  const fresh=asset(s,q);if(!fresh||JSON.stringify(fresh)!==JSON.stringify(proof))return null;
  return blob;
 }
 return {albumPage,postPage,saveToMemories,readMedia};
}
