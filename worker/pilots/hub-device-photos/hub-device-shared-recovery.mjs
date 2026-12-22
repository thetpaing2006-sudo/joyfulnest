// 06B: internal LOCAL recovery contract. No scheduler registration, writes,
// migration, reference release, Drive trash, R2 deletion or cleanup permission.
import {devicePublishedRecoveryPage} from './hub-device-post-recovery.mjs';

const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const sha=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const need=(ok,message)=>{if(!ok)throw Error(message);};
const clockNow=()=>new Date();
const same=(a,b)=>a===b;
const stamp=(clock)=>{const n=clock();need(n instanceof Date&&Number.isFinite(+n),'Invalid recovery clock');return n.toISOString();};

async function assertLease(db,job,clock){
 need(job&&id(job.id)&&id(job.source_family_id)&&id(job.target_family_id)&&
  job.source_family_id!==job.target_family_id&&id(job.lease_token),'Invalid recovery job');
 const row=await db.prepare(`SELECT id FROM family_recovery_jobs
 WHERE id=? AND source_family_id=? AND target_family_id=? AND lease_token=?
 AND state='verified' AND switched_at IS NULL AND lease_until>?`)
 .bind(job.id,job.source_family_id,job.target_family_id,job.lease_token,stamp(clock)).first();
 need(row,'Recovery lease unavailable');
}

function removal(actor,at){
 if(actor==null&&at==null)return null;
 need(id(actor)&&date(at),'Incomplete reference tombstone');
 return {removedBy:actor,removedAt:at};
}

// Read related metadata in one bounded query, not one D1 query per photo.
// At most one logical album reference per photo in the 05C contract.
async function relationships(db,family,photos){
 if(!photos.length)return [];
 const {results=[]}=await db.prepare(`SELECT p.id AS photo_id,
 c.photo_id AS claimed_photo,c.batch_id AS claim_batch,c.family_id AS claim_family,c.drive_account_id AS claim_account,c.sha256 AS claim_sha,
 i.mode,i.album_id AS intent_album,i.album_name AS intent_name,i.album_folder_id AS intent_folder,i.drive_account_id AS intent_account,
 pd.removed_by AS post_removed_by,pd.removed_at AS post_removed_at,
 r.album_id AS ref_album,r.batch_id AS ref_batch,
 a.id AS album_row,a.name AS album_name,a.drive_account_id AS album_account,a.drive_folder_id AS album_folder,
 a.deletion_state AS album_state,a.created_by AS album_creator,a.created_at AS album_created_at,a.updated_at AS album_updated_at,
 rd.removed_by AS ref_removed_by,rd.removed_at AS ref_removed_at,
 ad.removed_by AS album_removed_by,ad.removed_at AS album_removed_at,
 n.album_id AS new_album,n.album_name AS new_name,n.root_folder_id AS new_root,n.folder_id AS new_folder,
 n.drive_account_id AS new_account,n.state AS new_state,
 EXISTS(SELECT 1 FROM hub_device_album_refs fr WHERE fr.photo_id=p.id AND fr.family_id IS NOT p.family_id) AS foreign_ref,
 (EXISTS(SELECT 1 FROM family_media m WHERE p.drive_file_id IN(m.drive_file_id,m.thumbnail_drive_file_id,m.viewer_drive_file_id))
 OR EXISTS(SELECT 1 FROM family_media_references m WHERE m.drive_file_id=p.drive_file_id)) AS legacy_alias,
 EXISTS(SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=p.family_id AND
 (j.media_id=p.id OR (r.album_id IS NOT NULL AND j.album_id=r.album_id))) AS legacy_delete_job
 FROM hub_device_photos p
 LEFT JOIN hub_device_media_claims c ON c.photo_id=p.id
 LEFT JOIN hub_device_memory_intents i ON i.batch_id=p.batch_id AND i.family_id=p.family_id
 LEFT JOIN hub_device_posts l ON l.batch_id=p.batch_id AND l.family_id=p.family_id
 LEFT JOIN hub_device_post_removals pd ON pd.family_id=p.family_id AND pd.post_id=l.post_id
 LEFT JOIN hub_device_album_refs r ON r.photo_id=p.id AND r.family_id=p.family_id
 LEFT JOIN family_memory_albums a ON a.family_id=r.family_id AND a.id=r.album_id
 LEFT JOIN hub_device_album_ref_removals rd ON rd.family_id=r.family_id AND rd.album_id=r.album_id AND rd.photo_id=r.photo_id
 LEFT JOIN hub_device_album_removals ad ON ad.family_id=r.family_id AND ad.album_id=r.album_id
 LEFT JOIN hub_device_new_albums n ON n.batch_id=p.batch_id AND n.family_id=p.family_id
 WHERE p.family_id=? AND p.id IN(SELECT value FROM json_each(?)) ORDER BY p.id LIMIT ?`)
 .bind(family,JSON.stringify(photos.map(p=>p.id)),photos.length+1).all();
 need(results.length===photos.length&&new Set(results.map(r=>r.photo_id)).size===photos.length,'Ambiguous shared media relationship');
 return results;
}
function reconcile(p,r){
 need(r&&r.photo_id===p.id&&id(p.drive_file_id)&&sha(p.sha256)&&
  r.claimed_photo===p.id&&r.claim_batch===p.batch_id&&r.claim_family===p.family_id&&
  same(r.claim_account,p.drive_account_id)&&r.claim_sha===p.sha256,'Missing or mismatched physical claim');
 need(p.publication&&id(p.publication.post_id)&&sha(p.publication.payload_hash)&&
  p.publication.author_user_id===p.user_id&&p.publication.visibility==='family'&&
  ['family','guests'].includes(p.publication.audience),'Unpublished or mismatched device photo');
 need(['off','existing','new'].includes(r.mode)&&same(r.intent_account,p.drive_account_id),'Missing or mismatched album intent');
 // Legacy aliases or destructive jobs make ownership ambiguous. Never authorize a
 // recovery snapshot or deletion while an old path could still touch the bytes.
 need(!r.foreign_ref,'Foreign shared reference requires reconciliation');
 need(!r.legacy_alias&&!r.legacy_delete_job,'Legacy alias or delete job requires reconciliation');
 const postRemoval=removal(r.post_removed_by,r.post_removed_at);
 const postDeleted=p.publication.deleted_at;
 need(postDeleted==null||date(postDeleted),'Invalid post deletion time');
 need(!postRemoval||postDeleted===postRemoval.removedAt,'Post tombstone disagrees with publication');
 let album=null;
 const refRemoval=removal(r.ref_removed_by,r.ref_removed_at),albumRemoval=removal(r.album_removed_by,r.album_removed_at);
 if(r.mode==='off'){
  need(r.ref_album==null&&!refRemoval&&!albumRemoval&&r.new_album==null&&r.intent_album==null&&
   r.intent_folder==null&&r.intent_name==null,'Unexpected OFF album reference');
 }else{
  need(id(r.ref_album)&&r.album_row===r.ref_album&&r.ref_batch===p.batch_id&&
   id(r.album_folder)&&same(r.album_account,p.drive_account_id)&&
   ['active','deleting'].includes(r.album_state),'Missing or unmapped shared album');
  need((r.album_state==='deleting')===Boolean(albumRemoval),'Album deletion state disagrees with tombstone');
  if(r.mode==='existing'){
   need(r.intent_album===r.ref_album&&r.intent_folder===r.album_folder&&r.new_album==null&&r.intent_name==null,
    'Existing album target changed');
  }else{
   need(r.new_state==='committed'&&r.new_album===r.ref_album&&r.new_folder===r.album_folder&&
    r.new_root===p.root_folder_id&&same(r.new_account,p.drive_account_id)&&
    r.new_name===r.intent_name&&r.intent_album==null&&r.intent_folder==null,'New album target not committed');
  }
  album={albumId:r.ref_album,name:r.album_name,folderId:r.album_folder,driveAccountId:r.album_account,
   deletionState:r.album_state,createdBy:r.album_creator,createdAt:r.album_created_at,updatedAt:r.album_updated_at,
   referenceRemoval:refRemoval,albumRemoval,
   newAlbum:r.mode==='new'?{albumId:r.new_album,albumName:r.new_name,rootFolderId:r.new_root,
    folderId:r.new_folder,driveAccountId:r.new_account,state:r.new_state}:null};
 }
 const postReferences=postDeleted==null?1:0;
 const albumReferences=album&&!refRemoval&&!albumRemoval?1:0;
 return {...p,
  claim:{photoId:r.claimed_photo,batchId:r.claim_batch,familyId:r.claim_family,driveAccountId:r.claim_account,sha256:r.claim_sha},
  intent:{mode:r.mode,albumId:r.intent_album,albumName:r.intent_name,albumFolderId:r.intent_folder,driveAccountId:r.intent_account},
  postRemoval,album,
  references:{state:postReferences+albumReferences?'retained':'unreferenced',postReferences,albumReferences}
 };
}

export async function deviceSharedRecoveryPage(db,job,{cursor='',limit=10,clock=clockNow}={}){
 need((cursor===''||id(cursor))&&Number.isInteger(limit)&&limit>=1&&limit<=10,'Invalid recovery cursor');
 await assertLease(db,job,clock);
 const family=job.source_family_id;
 // A mismatched/orphan claim or historical removal must not silently disappear
 // from a page simply because its parent row is missing.
 const broken=await db.prepare(`SELECT 1 AS broken WHERE
 EXISTS(SELECT 1 FROM hub_device_media_claims c WHERE c.family_id=? AND NOT EXISTS(
  SELECT 1 FROM hub_device_photos p JOIN hub_device_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
  WHERE p.id=c.photo_id AND p.family_id=c.family_id AND p.batch_id=c.batch_id AND p.sha256=c.sha256 AND b.drive_account_id IS c.drive_account_id))
 OR EXISTS(SELECT 1 FROM hub_device_post_removals d WHERE d.family_id=? AND NOT EXISTS(
  SELECT 1 FROM hub_device_posts l WHERE l.family_id=d.family_id AND l.post_id=d.post_id))
 OR EXISTS(SELECT 1 FROM hub_device_album_ref_removals d WHERE d.family_id=? AND NOT EXISTS(
  SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=d.family_id AND r.album_id=d.album_id AND r.photo_id=d.photo_id))
 OR EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=? AND NOT EXISTS(
  SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=d.family_id AND r.album_id=d.album_id))`)
 .bind(family,family,family,family).first();
 need(!broken,'Orphan shared media claim or removal tombstone');
 const base=await devicePublishedRecoveryPage(db,family,cursor,limit);
 const rows=await relationships(db,family,base.items);
 const map=new Map(rows.map(r=>[r.photo_id,r]));
 const items=base.items.map(p=>reconcile(p,map.get(p.id)));
 await assertLease(db,job,clock);
 return {version:1,kind:'hub-device-shared-media',jobId:job.id,sourceFamilyId:family,targetFamilyId:job.target_family_id,cursor,limit,items,nextCursor:base.nextCursor};
}

// Review only. Cutoff MUST be explicitly supplied by a future approved policy.
// A legacy soft deletion without an actor tombstone remains blocked. No result
// from this adapter, including review_candidate, permits trashing or releasing claims.
function review(item,cutoff){
 if(item.references.state!=='unreferenced')return {photoId:item.id,state:'retained',physicalCleanupAllowed:false};
 if(!item.postRemoval)return {photoId:item.id,state:'missing_post_tombstone',physicalCleanupAllowed:false};
 const removed=[item.postRemoval.removedAt];
 if(item.album){
  const dates=[item.album.referenceRemoval?.removedAt,item.album.albumRemoval?.removedAt].filter(Boolean);
  if(!dates.length)return {photoId:item.id,state:'missing_album_tombstone',physicalCleanupAllowed:false};
  removed.push(dates.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]);
 }
 const lastReferenceRemovedAt=removed.sort((a,b)=>Date.parse(b)-Date.parse(a))[0];
 return {photoId:item.id,lastReferenceRemovedAt,
  state:cutoff==null?'retention_policy_required':Date.parse(lastReferenceRemovedAt)>Date.parse(cutoff)?'retention_hold':'review_candidate',
  physicalCleanupAllowed:false};
}

// Read canonical current metadata, compare the entire page, verify all physical
// bytes through the existing pinned Drive adapter, and re-read the same page
// after I/O. This result is NOT a persisted backup receipt or deletion authority.
export async function verifyDeviceSharedRecoveryPage(db,job,page,adapter,{clock=clockNow,retentionCutoff=null}={}){
 need(page?.kind==='hub-device-shared-media'&&page.version===1&&page.jobId===job?.id&&
  page.sourceFamilyId===job?.source_family_id&&page.targetFamilyId===job?.target_family_id&&Array.isArray(page.items)&&page.items.length<=10&&
  Number.isInteger(page.limit)&&page.limit>=1&&page.limit<=10,
  'Invalid shared recovery page');
 need(retentionCutoff==null||date(retentionCutoff)&&Date.parse(retentionCutoff)<=Date.parse(stamp(clock)),'Invalid cleanup review cutoff');
 need(typeof adapter?.verifyRecoveryPhoto==='function','Missing Drive verification adapter');
 const options={cursor:page.cursor,limit:page.limit,clock};
 const before=await deviceSharedRecoveryPage(db,job,options);
 need(JSON.stringify(before)===JSON.stringify(page),'Shared recovery manifest changed or invalid');
 for(const p of before.items){
  await assertLease(db,job,clock);
  const b={id:p.batch_id,family_id:p.family_id,drive_account_id:p.drive_account_id,state:p.batch_state};
  need(await adapter.verifyRecoveryPhoto(b,p)===true,'Shared recovery photo verification failed');
  await assertLease(db,job,clock);
 }
 const after=await deviceSharedRecoveryPage(db,job,options);
 need(JSON.stringify(before)===JSON.stringify(after),'Shared recovery manifest changed during verification');
 return {verified:true,jobId:job.id,itemCount:after.items.length,nextCursor:after.nextCursor,
  review:after.items.map(item=>review(item,retentionCutoff)),physicalCleanupAllowed:false};
}
