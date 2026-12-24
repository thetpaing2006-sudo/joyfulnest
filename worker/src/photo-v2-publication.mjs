// 08H.3.7D.7: canonical D1 publication candidate, internal callback only.
// No route, activation, provider access or migration. Bounded lease-deadline
// guard; not an atomic cross-service transaction.
import {photoKey} from './photo-r2-pilot.js';
import {photoV2PublicationIntentHash} from './photo-v2-durable-journal.mjs';
import {assertOwnerReviewApproval} from './secure-owner-review.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const role=x=>['owner','family_admin','parent','child'].includes(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
// Same authorization predicate for preflight and the first write in atomic batch.
// SQL checks current session, role, member permission, recovery and exact route.
const SQL_NOW="CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
const DEADLINE_MARGIN_MS=5000;
const AUTH = `WITH q(f,u,sid,role,dest,album,account,archive,priv) AS (VALUES (?,?,?,?,?,?,?,?,?))
SELECT 1 FROM q
JOIN family_members m ON m.family_id=q.f AND m.user_id=q.u AND m.role=q.role
JOIN users u ON u.id=q.u AND u.status='active'
JOIN sessions s ON s.id=q.sid AND s.user_id=q.u AND s.family_id=q.f
LEFT JOIN app_settings p ON p.key='auth.permissions.'||q.f||'.'||q.u AND p.scope='platform'
JOIN photo_v2_private_folders r ON r.family_id=q.f AND r.drive_account_id IS q.account AND r.folder_id=q.priv AND r.state='ready'
WHERE s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND m.status='active'
AND m.role IN ('owner','family_admin','parent','child')
AND (SELECT count(*) FROM family_members x WHERE x.user_id=q.u AND x.role<>'guest' AND x.status IN ('active','suspended'))=1
AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks j WHERE j.family_id=q.f)
AND (m.role NOT IN ('parent','child') OR p.value_json IS NULL OR
  (json_valid(p.value_json) AND COALESCE(json_type(p.value_json,'$.denied'),'null') IN ('array','null')
   AND NOT EXISTS(SELECT 1 FROM json_each(p.value_json,'$.denied') d WHERE d.value='memoryUpload' OR (q.dest='living' AND d.value='hubPost'))))
AND ((q.account IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=q.f AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>''))
 OR (q.account IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=q.f AND c.id=q.account AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>'')))
AND ((q.dest='memory' AND EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.family_id=q.f AND a.id=q.album AND a.drive_account_id IS q.account AND a.drive_folder_id=q.archive AND a.deletion_state='active'))
 OR (q.dest='living' AND EXISTS(SELECT 1 FROM hub_device_folders h WHERE h.family_id=q.f AND h.drive_account_id IS q.account AND h.root_folder_id=r.root_folder_id AND h.folder_id=q.archive AND h.state='ready')))
AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=q.f)`;
// Family-scoped internal lookup; caller must authorize access.
export async function findDuplicateArchiveIndices(db,familyId,hashes){
 check(typeof db?.prepare==='function'&&id(familyId)&&
  Array.isArray(hashes)&&hashes.length>=1&&hashes.length<=9&&
  hashes.every(hash),'invalid-duplicate-lookup');
 const indices=[];
 for(const [index,sha] of hashes.entries()){
  const row=await db.prepare(
   'SELECT 1 FROM photo_v2_photos WHERE family_id=? AND archive_sha256=?'
  ).bind(familyId,sha).first();
  if(row)indices.push(index);
 }
 return indices;
}

export function createPhotoV2Publication({enabled=false,db,authorizeGuestAudience=async()=>false}={}){
 check(enabled===true&&typeof db?.prepare==='function'&&typeof db?.batch==='function'&&typeof authorizeGuestAudience==='function','publication-disabled');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=async(sql,...args)=>stmt(sql,...args).first();
 const all=async(sql,...args)=>{
  const r=await stmt(sql,...args).all();check(r?.success!==false&&Array.isArray(r?.results),'publication-read-failed');return r.results;
 };
 return Object.freeze({async publishVerified(snapshot,{body=''}={}){
  const {actor:s,manifest:m,manifestHash,route:r,verifiedAssets:assets}=snapshot??{};
  const fence=snapshot?.publicationFence;
  check(m?.version===2&&m.familyId===s?.family_id&&m.userId===s?.user_id&&id(m.requestId)&&hash(manifestHash)&&id(s.session_id)&&role(s.role)&&r&&id(r.archiveFolderId)&&id(r.privateFolderId)&&r.archiveFolderId!==r.privateFolderId&&(r.driveAccountId===null||id(r.driveAccountId)),'invalid-publication-proof');
  check(m.destination==='memory'?id(m.albumId)&&m.audience==='family'&&body==='':m.destination==='living'&&m.albumId===null&&['family','guests'].includes(m.audience)&&typeof body==='string'&&body.length<=5000,'invalid-publication-destination');
  check(Array.isArray(m.photos)&&m.photos.length>=1&&m.photos.length<=9&&Array.isArray(assets),'incomplete-publication-proof');
  check(await digest(JSON.stringify(m))===manifestHash,'invalid-publication-proof');
  check(fence&&fence.scope===JSON.stringify([m.familyId,m.userId,m.requestId])&&fence.manifestHash===manifestHash&&fence.routeHash===await digest(JSON.stringify([r.driveAccountId,r.archiveFolderId,r.privateFolderId]))&&fence.publicationIntentHash===await photoV2PublicationIntentHash(body)&&Number.isSafeInteger(fence.expiresAt)&&fence.expiresAt<=Date.now()+120000+DEADLINE_MARGIN_MS,'invalid-publication-fence');
  const deadline=fence.expiresAt-DEADLINE_MARGIN_MS;
  check(deadline>Date.now(),'session-lease-lost');

  const byKey=new Map();for(const a of assets){const k=JSON.stringify([a.index,a.storage,a.role]);check(!byKey.has(k),'duplicate-publication-asset');byKey.set(k,a);}
  let count=0;
  const photos=await Promise.all(m.photos.map(async(p,index)=>{
   const required=(storage,role,optional=false)=>{
    const entries=p[storage].filter(x=>x.role===role);if(optional&&entries.length===0)return null;
    const a=byKey.get(JSON.stringify([index,storage,role])),want=entries[0],key=[m.familyId,m.userId,m.requestId,String(index),role].join('/');
    check(entries.length===1&&a&&a.location?.key===key&&a.sha256===want.sha256&&hash(a.sha256)&&a.size===want.size&&Number.isSafeInteger(a.size)&&a.size>0&&a.mime===want.mime,'incomplete-publication-proof');
    if(storage==='drive')check(a.location.accountId===r.driveAccountId&&a.location.folderId===(role==='privateSupplement'?r.privateFolderId:r.archiveFolderId),'publication-route-mismatch');
    else check(a.location.familyId===m.familyId,'publication-route-mismatch');
    check(role==='archive'?a.mime==='image/jpeg'&&a.size<=2000000:
      role==='privateSupplement'?a.mime==='application/octet-stream'&&a.size<=8454286:
      ['image/webp','image/jpeg'].includes(a.mime)&&a.size<=(role==='viewer'?600000:80000),
      'invalid-publication-asset');
    count++;return a;
   };
   check(typeof p.caption==='string'&&p.caption.length<=300,'invalid-publication-caption');
   const out={caption:p.caption,archive:required('drive','archive'),private:required('drive','privateSupplement',true),viewer:required('cache','viewer'),thumbnail:required('cache','thumbnail')};
   {
    const photoId='v2-'+await digest([m.familyId,m.userId,m.requestId,String(index)].join('/'));
    check(id(out.archive.providerRef)&&(!out.private||id(out.private.providerRef)&&out.private.providerRef!==out.archive.providerRef)&&out.viewer.providerRef===photoKey(m.familyId,photoId,'viewer',out.archive.providerRef)&&out.thumbnail.providerRef===photoKey(m.familyId,photoId,'thumbnail',out.archive.providerRef),'provider-publication-reference-mismatch');
    out.photoId=photoId;
   }
   return out;
  }));
  check(count===assets.length,'unexpected-publication-asset');

  const boundedAuth=AUTH+` AND ?>${SQL_NOW}`;
  const args=[m.familyId,m.userId,s.session_id,s.role,m.destination,m.albumId,r.driveAccountId,r.archiveFolderId,r.privateFolderId,deadline];
  check(await first(boundedAuth,...args),'publication-not-authorized');
  if(Array.isArray(snapshot.ownerReviewProofs)){
   check(snapshot.ownerReviewProofs.length>0,'owner-review-required');
   for(const proof of snapshot.ownerReviewProofs)await assertOwnerReviewApproval({db,session:s,requestId:proof?.requestId,identity:proof?.identity});
  }else if(snapshot.ownerReviewRequestId){
   await assertOwnerReviewApproval({db,session:s,requestId:snapshot.ownerReviewRequestId,identity:snapshot.ownerReviewIdentity});
  }
  if(m.audience==='guests')check(await authorizeGuestAudience(s)===true,'guest-audience-not-authorized');
  const prior=await first('SELECT * FROM photo_v2_batches WHERE family_id=? AND user_id=? AND request_id=?',m.familyId,m.userId,m.requestId);
  const receipt=(batchId,postId,reused)=>({localOnly:true,published:true,batchId,postId,photoIds:photos.map(p=>p.photoId),reused});
  const values=(p,i,batchId)=>[p.photoId,batchId,m.familyId,i,p.caption,p.archive.providerRef,p.archive.sha256,p.archive.size,p.private?.providerRef??null,p.private?.sha256??null,p.viewer.providerRef,p.viewer.sha256,p.viewer.mime,p.thumbnail.providerRef,p.thumbnail.sha256,p.thumbnail.mime];
  if(prior){
   check(prior.manifest_hash===manifestHash&&prior.destination===m.destination&&prior.album_id===m.albumId&&prior.audience===m.audience&&prior.drive_account_id===r.driveAccountId&&prior.archive_folder_id===r.archiveFolderId&&prior.private_folder_id===r.privateFolderId&&prior.photo_count===photos.length,'publication-payload-changed');
   const stored=await all('SELECT id,batch_id,family_id,position,caption,archive_ref,archive_sha256,archive_bytes,private_ref,private_sha256,viewer_ref,viewer_sha256,viewer_mime,thumbnail_ref,thumbnail_sha256,thumbnail_mime FROM photo_v2_photos WHERE batch_id=? ORDER BY position',prior.id);
   const keys=['id','batch_id','family_id','position','caption','archive_ref','archive_sha256','archive_bytes','private_ref','private_sha256','viewer_ref','viewer_sha256','viewer_mime','thumbnail_ref','thumbnail_sha256','thumbnail_mime'];
   check(stored.length===photos.length&&stored.every((x,i)=>JSON.stringify(keys.map(k=>x[k]))===JSON.stringify(values(photos[i],i,prior.id))),'provider-publication-reference-mismatch');
   if(prior.post_id){
    const post=await first('SELECT body,deleted_at,photo_batch_id FROM family_hub_posts WHERE id=? AND family_id=? AND author_user_id=?',prior.post_id,m.familyId,m.userId);
    check(post&&!post.deleted_at&&post.photo_batch_id===prior.id&&post.body===body.trim(),'publication-payload-changed');
   }
   check(await first(boundedAuth,...args),'publication-not-authorized');
   return receipt(prior.id,prior.post_id,true);
  }
  const duplicateIndices=await findDuplicateArchiveIndices(
   db,m.familyId,photos.map(p=>p.archive.sha256)
  );
  if(duplicateIndices.length){
   check(await first(boundedAuth,...args),'publication-not-authorized');
   throw Object.assign(Error('duplicate-publication-archive'),{code:'duplicate-publication-archive',duplicateIndices});
  }
  const batchId=crypto.randomUUID(),postId=m.destination==='living'?crypto.randomUUID():null,now=new Date().toISOString();
  // CASE on NOT NULL family_id ensures failed predicate aborts entire batch.
  // No SELECT-with-zero-rows success, no OR IGNORE, no manual D1 transactions.
  const writes=[stmt(`INSERT INTO photo_v2_batches(id,family_id,user_id,request_id,manifest_hash,destination,album_id,post_id,audience,drive_account_id,archive_folder_id,private_folder_id,photo_count,created_at)
   VALUES(?,CASE WHEN EXISTS(${boundedAuth}) THEN ? ELSE NULL END,?,?,?,?,?,?,?,?,?,?,?,?)`,
   batchId,...args,m.familyId,m.userId,m.requestId,manifestHash,m.destination,m.albumId,postId,m.audience,r.driveAccountId,r.archiveFolderId,r.privateFolderId,photos.length,now)];
  for(let i=0;i<photos.length;i++){
   const p=photos[i],v=values(p,i,batchId);
   const ready=`EXISTS(SELECT 1 FROM photo_r2_pilot_objects WHERE object_key=? AND family_id=? AND media_id=? AND kind=? AND bytes=? AND drive_file_id=? AND state='ready' AND expires_at>CAST((julianday('now')-2440587.5)*86400000 AS INTEGER))`;
   const cacheArgs=a=>[a.providerRef,m.familyId,p.photoId,a.role,a.size,p.archive.providerRef];
   writes.push(stmt(`INSERT INTO photo_v2_photos(id,batch_id,family_id,position,caption,archive_ref,archive_sha256,archive_bytes,private_ref,private_sha256,viewer_ref,viewer_sha256,viewer_mime,thumbnail_ref,thumbnail_sha256,thumbnail_mime)
    VALUES(?,?,?,?,?,CASE WHEN ${ready} AND ${ready} THEN ? ELSE NULL END,?,?,?,?,?,?,?,?,?,?)`,
    ...v.slice(0,5),...cacheArgs(p.viewer),...cacheArgs(p.thumbnail),...v.slice(5)));
  }
  if(postId){
   writes.push(stmt("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,updated_at,photo_batch_id) VALUES(?,?,?,?,'family',?,?,?)",postId,m.familyId,m.userId,body.trim(),now,now,batchId));
   if(m.audience==='guests')writes.push(stmt("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,'true','family',?,?,?)",'hub.audience.'+postId,m.familyId,m.userId,now));
  }
  writes.push(stmt(`INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,CASE WHEN ?>${SQL_NOW} THEN ? ELSE NULL END,?,?,?,?,?)`,crypto.randomUUID(),deadline,m.familyId,m.userId,postId?'family_post':'memory_upload',postId??m.albumId+':'+m.userId+':'+batchId,now,now));
  const results=await db.batch(writes);
  check(Array.isArray(results)&&results.length===writes.length&&results.every(x=>x?.success===true&&x.meta?.changes===1),'publication-batch-unconfirmed');
  return receipt(batchId,postId,false);
 }});
}
