import {metadataEditStatement,metadataEditBindings} from './photo-v2-metadata-edit.mjs';
import {GEO_DATASET_VERSION} from './geo-client.mjs';
import {automaticMetadataStatement,metadataBindings} from './photo-v2-metadata-persistence.mjs';
// 08H.4.2: internal, explicit local-fixture canonical D1 gallery adapter.
// No production routes, provider mutation, legacy media alias or migration.
import {verifyPhotoV2Schema} from './photo-v2-schema-readiness.mjs';
import {isAssumeSchemaReady,readFamilyV2Gate} from './schema-ready-flag.mjs';
import {photoKey} from './photo-r2-pilot.js';
import {validV2DisplayProof} from './photo-v2-edge-cache.mjs';
import {parseStoragePolicyRow} from './storage-policy.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const primary=x=>['owner','family_admin','parent','child'].includes(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const roleSQL="('owner','family_admin','parent','child')";
const identity=`WITH q(f,u,sid,role) AS (VALUES (?,?,?,?)), actor AS (
 SELECT q.*,m.role AS member_role FROM q JOIN family_members m ON m.family_id=q.f AND m.user_id=q.u AND m.role=q.role
 JOIN users u ON u.id=q.u AND u.status='active'
 JOIN sessions s ON s.id=q.sid AND s.family_id=q.f AND s.user_id=q.u
 WHERE m.status='active' AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (m.role='guest' OR (m.role IN ${roleSQL} AND
 (SELECT count(*) FROM family_members x WHERE x.user_id=q.u AND x.role<>'guest' AND x.status IN ('active','suspended'))=1))
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks j WHERE j.family_id=q.f)
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives x WHERE x.family_id=q.f)
)`;
const connection=(f,a)=>`((${a} IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=${f} AND c.refresh_token_encrypted<>'')) OR
 (${a} IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=${f} AND c.id=${a} AND c.refresh_token_encrypted<>'')))`;
const route=`EXISTS(SELECT 1 FROM photo_v2_private_folders r WHERE r.family_id=b.family_id AND r.drive_account_id IS b.drive_account_id AND r.folder_id=b.private_folder_id AND r.state='ready'
 AND ((r.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=r.family_id AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>''))
 OR (r.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=r.family_id AND c.id=r.drive_account_id AND c.root_folder_id=r.root_folder_id AND c.refresh_token_encrypted<>'')))
 AND (b.destination='memory' OR EXISTS(SELECT 1 FROM hub_device_folders h WHERE h.family_id=b.family_id AND h.drive_account_id IS b.drive_account_id AND h.root_folder_id=r.root_folder_id AND h.folder_id=b.archive_folder_id AND h.state='ready')))`;
const full=`b.photo_count=(SELECT count(*) FROM photo_v2_photos x WHERE x.batch_id=b.id AND x.family_id=b.family_id)`;
const postScope=`b.destination='living' AND b.post_id=? AND EXISTS(SELECT 1 FROM family_hub_posts h
 JOIN users au ON au.id=h.author_user_id AND au.status='active'
 JOIN family_members am ON am.user_id=h.author_user_id AND am.family_id=h.family_id AND am.status='active' AND am.role IN ${roleSQL}
 WHERE h.id=b.post_id AND h.family_id=b.family_id AND h.photo_batch_id=b.id AND h.author_user_id=b.user_id AND h.deleted_at IS NULL AND h.visibility='family'
 AND (a.role<>'guest' OR (b.audience='guests' AND EXISTS(SELECT 1 FROM app_settings x WHERE x.key='hub.audience.'||h.id AND x.family_id=h.family_id AND x.scope='family' AND x.value_json='true'))))`;
const albumScope=`a.role IN ${roleSQL} AND EXISTS(SELECT 1 FROM family_memory_albums al WHERE al.id=? AND al.family_id=a.f AND al.deletion_state='active'
 AND al.drive_account_id IS b.drive_account_id AND ${connection('al.family_id','al.drive_account_id')}
 AND ((b.destination='memory' AND b.album_id=al.id AND b.archive_folder_id=al.drive_folder_id)
 OR EXISTS(SELECT 1 FROM photo_v2_album_refs r WHERE r.family_id=a.f AND r.album_id=al.id AND r.photo_id=p.id AND r.album_folder_id=al.drive_folder_id)))`;
const from=`FROM actor a JOIN photo_v2_batches b ON b.family_id=a.f JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id WHERE ${route} AND ${full}`;
const fields='p.id AS photoId,p.position,p.caption';
const permission=`(a.role NOT IN ('parent','child') OR NOT EXISTS(SELECT 1 FROM app_settings z WHERE z.key='auth.permissions.'||a.f||'.'||a.u AND z.scope='platform' AND CASE WHEN json_valid(z.value_json) THEN
 COALESCE(json_type(z.value_json,'$.denied'),'null') NOT IN ('array','null') OR EXISTS(SELECT 1 FROM json_each(z.value_json,'$.denied') d WHERE d.value='memoryUpload')
 ELSE 1 END))`;
const saveSource=`${identity} SELECT al.drive_folder_id ${from.replace(' WHERE ', ' JOIN family_memory_albums al ON al.family_id=a.f WHERE ')}
 AND a.role IN ${roleSQL} AND ${permission} AND ${postScope} AND p.id=? AND al.id=? AND al.deletion_state='active' AND al.drive_account_id IS b.drive_account_id AND al.drive_folder_id=?`;
const V2_PROOF_CACHE_TTL_MS=60000;
const v2ProofCache=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==='object'||typeof globalThis.WebSocketPair==='function';

export function createPhotoV2Gallery({enabled=false,db,familyId,readCache,readRetainedCache=null}={}){
 check(enabled===true&&id(familyId)&&typeof db?.prepare==='function'&&typeof db?.batch==='function'&&typeof readCache==='function','gallery-disabled');
 check(readRetainedCache===null||typeof readRetainedCache==='function','gallery-renewal-disabled');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const first=(sql,...args)=>stmt(sql,...args).first();
 const all=async(sql,...args)=>{const r=await stmt(sql,...args).all();check(r?.success!==false&&Array.isArray(r?.results),'gallery-read-failed');return r.results;};
 const args=s=>[s.family_id,s.user_id,s.session_id,s.role];
 const ready=async s=>s?.family_id===familyId&&id(s.user_id)&&id(s.session_id)&&(primary(s.role)||s.role==='guest')&&await verifyPhotoV2Schema(db);
 const view=p=>({...p,version:2});
 const page=async(s,scope,key,offset=0)=>{
  if(!id(key)||!await ready(s))return null;
  const album=scope==='album';
  if(album){
   if(!primary(s.role))return null;
   if(!await first(`${identity} SELECT 1 FROM actor a JOIN family_memory_albums al ON al.family_id=a.f WHERE al.id=? AND al.deletion_state='active' AND ${connection('al.family_id','al.drive_account_id')}`,...args(s),key))return null;
  }
  const rows=await all(`${identity} SELECT ${fields} ${from} AND ${album?albumScope:postScope}
   ORDER BY b.created_at DESC,b.id,p.position,p.id LIMIT ? OFFSET ?`,...args(s),key,album?51:9,offset);
  return !album&&!rows.length?null:{photos:rows.slice(0,50).map(view),hasMore:rows.length>50};
 };
 const proof=async(s,q,allowExpired=false)=>{
  if(!['post','album'].includes(q?.scope)||!id(q.scopeId)||!id(q.photoId)||!['viewer','thumbnail'].includes(q.kind)||!await ready(s))return null;
  const kind=q.kind;
  let row;
  if(!allowExpired&&isAssumeSchemaReady()&&inWorkersRuntime()){
   // Production hot read path: 60s family-level gate replaces 10-table per-photo JOINs.
   if(!await readFamilyV2Gate(db,familyId))return null;
   if(q.scope==='album'){
    if(!primary(s.role))return null;
    row=await first(`SELECT p.id AS photoId,p.archive_ref AS driveFileId,p.${kind}_ref AS key,p.${kind}_mime AS mime,p.${kind}_sha256 AS sha256,
     CASE WHEN o.expires_at>? THEN o.bytes ELSE NULL END AS size,o.expires_at AS expiresAt
     FROM photo_v2_photos p
     JOIN photo_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
     JOIN family_memory_albums al ON al.id=? AND al.family_id=p.family_id AND al.deletion_state='active'
     LEFT JOIN photo_r2_pilot_objects o ON o.object_key=p.${kind}_ref AND o.family_id=p.family_id AND o.media_id=p.id AND o.kind=? AND o.drive_file_id=p.archive_ref AND o.state='ready'
     WHERE p.family_id=? AND p.id=?
      AND ((b.destination='memory' AND b.album_id=al.id) OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=p.family_id AND ar.album_id=al.id AND ar.photo_id=p.id))
     LIMIT 1`,Date.now(),q.scopeId,kind,familyId,q.photoId);
   }else{
    row=await first(`SELECT p.id AS photoId,p.archive_ref AS driveFileId,p.${kind}_ref AS key,p.${kind}_mime AS mime,p.${kind}_sha256 AS sha256,
     CASE WHEN o.expires_at>? THEN o.bytes ELSE NULL END AS size,o.expires_at AS expiresAt
     FROM photo_v2_photos p
     JOIN photo_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
     JOIN family_hub_posts h ON h.id=b.post_id AND h.family_id=b.family_id AND h.deleted_at IS NULL AND h.visibility='family'
     LEFT JOIN photo_r2_pilot_objects o ON o.object_key=p.${kind}_ref AND o.family_id=p.family_id AND o.media_id=p.id AND o.kind=? AND o.drive_file_id=p.archive_ref AND o.state='ready'
     WHERE p.family_id=? AND p.id=? AND b.destination='living' AND b.post_id=?
      AND (?<>'guest' OR b.audience='guests')
     LIMIT 1`,Date.now(),kind,familyId,q.photoId,q.scopeId,s.role);
   }
  }else{
   row=await first(`${identity} SELECT p.id AS photoId,p.archive_ref AS driveFileId,p.${kind}_ref AS key,p.${kind}_mime AS mime,p.${kind}_sha256 AS sha256,
    CASE WHEN ?=1 OR o.expires_at>? THEN o.bytes ELSE NULL END AS size,
    o.expires_at AS expiresAt
    FROM actor a JOIN photo_v2_batches b ON b.family_id=a.f JOIN photo_v2_photos p ON p.batch_id=b.id AND p.family_id=b.family_id
    LEFT JOIN photo_r2_pilot_objects o ON o.object_key=p.${kind}_ref AND o.family_id=p.family_id AND o.media_id=p.id AND o.kind=? AND o.drive_file_id=p.archive_ref AND o.state='ready'
    WHERE ${route} AND ${full} AND ${q.scope==='album'?albumScope:postScope} AND p.id=?`,...args(s),allowExpired?1:0,Date.now(),kind,q.scopeId,q.photoId);
  }
  if(!row)return null;
  const p={...row,familyId,kind};
  return validV2DisplayProof(p)&&(allowExpired||p.expiresAt>Date.now())&&p.key===photoKey(familyId,p.photoId,kind,p.driveFileId)?p:null;
 };
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const verified=async(b,p)=>{
  if(!(b instanceof Blob)||b.type!==p.mime||b.size!==p.size)return false;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
  return hash===p.sha256;
 };
 // Retained cache renewal is opt-in. Never regenerate, write R2, access
 // Drive, renew on a guest request or extend a non-ready/archived object.
 const policyRaw=async()=> (await first("SELECT value_json FROM app_settings WHERE key='platform.storage.policy.v1' AND scope='platform' AND family_id IS NULL"))?.value_json??null;
 const renew=async(s,q)=>{
  if(!primary(s?.role)||!readRetainedCache)return null;
  const old=await proof(s,q,true);if(!old||old.expiresAt>Date.now())return null;
  const raw=await policyRaw();
  // Validate the same captured row using the existing policy parser. A later
  // policy change cannot produce a TTL from a different policy snapshot.
  const policy=parseStoragePolicyRow(raw===null?null:{value_json:raw});
  if(!policy.cacheWrites||raw!==await policyRaw())return null;
  // Check permission/state again before the provider read.
  if(!same(old,await proof(s,q,true)))return null;
  const blob=await readRetainedCache(Object.freeze({...old}));
  if(!await verified(blob,old)||!same(old,await proof(s,q,true)))return null;
  const now=Date.now(),ttl=(old.kind==='thumbnail'?policy.thumbnailHours:policy.viewerHours)*3600000,expiry=now+ttl;
  // Single conditional update: current actor/scope/registry, exact old ledger,
  // canonical hashes/MIME and unchanged storage policy must all still match
  // at the write boundary. A zero-row CAS is intentionally not a success.
  const kind=old.kind;
  const changed=await stmt(`UPDATE photo_r2_pilot_objects SET expires_at=?
   WHERE object_key=? AND family_id=? AND media_id=? AND kind=? AND drive_file_id=? AND bytes=? AND state='ready' AND expires_at=? AND expires_at<=?
   AND (SELECT value_json FROM app_settings WHERE key='platform.storage.policy.v1' AND scope='platform' AND family_id IS NULL) IS ?
   AND EXISTS(${identity} SELECT 1 ${from} AND a.role IN ${roleSQL}
   AND ${q.scope==='album'?albumScope:postScope} AND p.id=? AND p.archive_ref=? AND p.${kind}_ref=? AND p.${kind}_mime=? AND p.${kind}_sha256=?)`,
   expiry,old.key,familyId,old.photoId,kind,old.driveFileId,old.size,old.expiresAt,now,raw,
   ...args(s),q.scopeId,old.photoId,old.driveFileId,old.key,old.mime,old.sha256).run();
  if(changed?.success!==true||changed.meta?.changes!==1)return null;
  const fresh=await proof(s,q);return same(fresh,{...old,expiresAt:expiry})?blob:null;
 };
 const metadataScope=q=>`${identity} SELECT p.id AS photoId,p.family_id AS familyId,p.archive_sha256 AS archiveSha256 ${from} AND ${q.scope==='album'?albumScope:`a.role IN ${roleSQL} AND ${postScope}`} AND p.id=?`;
 const metadataReady=async(s,q)=>primary(s?.role)&&['album','post'].includes(q?.scope)&&id(q.scopeId)&&id(q.photoId)&&await ready(s);
 return Object.freeze({
  async editMetadata(s,q,edit){
   if(!['owner','family_admin'].includes(s?.role)||!await metadataReady(s,q))return false;
   const scope=metadataScope(q)+" AND a.role IN ('owner','family_admin')";
   const proof=await first(scope,...args(s),q.scopeId,q.photoId);
   if(!proof)return false;
   const now=new Date().toISOString();
   const bindings=metadataEditBindings(proof,edit,now);
   let ok=true;
   if('placeName' in edit||'hidden' in edit){
    const result=await stmt(metadataEditStatement(scope),...args(s),q.scopeId,q.photoId,...bindings).run();
    if(result?.success!==true||result.meta?.changes!==1)ok=false;
   }
   if(ok&&'caption' in edit){
    const cap=edit.caption.trim();
    const res=await stmt(`UPDATE photo_v2_photos SET caption=? WHERE id=? AND family_id=?`,cap,proof.photoId,proof.familyId).run();
    if(res?.success!==true||res.meta?.changes!==1)ok=false;
   }
   if(ok&&'story' in edit){
    const story=edit.story.trim();
    const key='memory_v2_story:'+proof.familyId+':'+proof.photoId;
    if(story){
     await stmt(`INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES (?,?,'family',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE scope='family' AND family_id=excluded.family_id`,key,JSON.stringify({story}),proof.familyId,now).run();
    }else{
     await stmt(`DELETE FROM app_settings WHERE key=? AND scope='family' AND family_id=?`,key,proof.familyId).run();
    }
   }
   return ok;
  },
  async persistedMetadata(s,q){
   if(!await metadataReady(s,q))return null;
   return first(`SELECT m.captured_at,m.camera_make,m.camera_model,m.iso,m.place_name,m.place_source,m.location_hidden,m.geo_dataset_version FROM (${metadataScope(q)}) a JOIN photo_v2_metadata m ON m.photo_id=a.photoId AND m.family_id=a.familyId AND m.archive_sha256=a.archiveSha256 WHERE m.metadata_status='extracted'`,...args(s),q.scopeId,q.photoId);
  },
  async persistPlace(s,q,p,place){
   if(!await metadataReady(s,q)||p?.familyId!==s.family_id||p?.photoId!==q.photoId||typeof place!=='string'||place.length>250||!place.length||place.trim()!==place||/[\u0000-\u001f\u007f]/.test(place))return false;
   const result=await stmt(`WITH jn_geo_scope AS (${metadataScope(q)}) UPDATE photo_v2_metadata SET place_name=?,place_source='automatic',geo_dataset_version=?,updated_at=? WHERE photo_id=? AND family_id=? AND archive_sha256=? AND location_hidden=0 AND (place_source IS NULL OR place_source='automatic') AND EXISTS(SELECT 1 FROM jn_geo_scope a WHERE a.photoId=photo_v2_metadata.photo_id AND a.familyId=photo_v2_metadata.family_id AND a.archiveSha256=photo_v2_metadata.archive_sha256) AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks r WHERE r.family_id=photo_v2_metadata.family_id)`,...args(s),q.scopeId,q.photoId,place,GEO_DATASET_VERSION,new Date().toISOString(),p.photoId,p.familyId,p.archiveSha256).run();
   return result?.success===true&&[0,1].includes(result.meta?.changes);
  },
  async persistMetadata(s,q,p,metadata){
   if(!await metadataReady(s,q)||p?.familyId!==s.family_id||p?.photoId!==q.photoId)return false;
   const result=await stmt(automaticMetadataStatement(metadataScope(q)),...args(s),q.scopeId,q.photoId,...metadataBindings(p,metadata,new Date().toISOString())).run();
   return result?.success===true&&[0,1].includes(result.meta?.changes);
  },
  async metadataProof(s,q){
   if(!primary(s?.role)||!['album','post'].includes(q?.scope)||!id(q.scopeId)||!id(q.photoId)||!await ready(s))return null;
   return await first(`${identity} SELECT p.family_id AS familyId,p.id AS photoId,p.archive_ref AS archiveRef,p.archive_bytes AS archiveBytes,p.archive_sha256 AS archiveSha256,p.position,b.user_id AS uploaderId,b.request_id AS requestId,b.destination,b.drive_account_id AS driveAccountId,b.archive_folder_id AS archiveFolderId,b.private_folder_id AS privateFolderId ${from} AND ${q.scope==='album'?albumScope:postScope} AND p.id=?`,...args(s),q.scopeId,q.photoId);
  },
  albumPage(s,a,offset=0){check(Number.isSafeInteger(offset)&&offset>=0&&offset<=5000,'invalid-gallery-offset');return page(s,'album',a,offset);},
  postPage(s,p){return page(s,'post',p);},
  async saveToMemories(s,{postId,albumId,photoIds}={}){
   check(id(postId)&&id(albumId)&&Array.isArray(photoIds)&&photoIds.length>=1&&photoIds.length<=9&&photoIds.every(id)&&new Set(photoIds).size===photoIds.length,'invalid-save-request');
   check(await ready(s)&&primary(s.role),'save-not-authorized');
   const target=await first(`${identity} SELECT al.drive_folder_id FROM actor a JOIN family_memory_albums al ON al.family_id=a.f WHERE al.id=? AND al.deletion_state='active' AND ${connection('al.family_id','al.drive_account_id')} AND ${permission}`,...args(s),albumId);
   check(target,'save-album-unavailable');
   for(const p of photoIds)check(await first(saveSource,...args(s),postId,p,albumId,target.drive_folder_id),'save-photo-not-authorized');
   const now=new Date().toISOString();
   // Event is conditional on actual new reference(s) in the same atomic batch.
   // Each reference independently repeats all authorization predicates within
   // the transaction, with a NOT NULL abort even if a duplicate already exists.
   const writes=[stmt(`INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at)
   SELECT ?,?,?,'memory_upload',?,?,? WHERE EXISTS(SELECT 1 FROM json_each(?) x
   WHERE NOT EXISTS(SELECT 1 FROM photo_v2_album_refs r WHERE r.family_id=? AND r.album_id=? AND r.photo_id=x.value))`,
   crypto.randomUUID(),familyId,s.user_id,albumId+':'+s.user_id+':'+crypto.randomUUID(),now,now,JSON.stringify(photoIds),familyId,albumId)];
   for(const p of photoIds)writes.push(stmt(`INSERT INTO photo_v2_album_refs(family_id,album_id,photo_id,added_by,album_folder_id,created_at)
    VALUES(?,?,?, ?,(${saveSource}),?) ON CONFLICT(family_id,album_id,photo_id) DO NOTHING`,
    familyId,albumId,p,s.user_id,...args(s),postId,p,albumId,target.drive_folder_id,now));
   const r=await db.batch(writes);
   check(Array.isArray(r)&&r.length===writes.length&&r.every(x=>x?.success===true&&[0,1].includes(x.meta?.changes)),'gallery-batch-unconfirmed');
   const added=r.slice(1).reduce((n,x)=>n+x.meta.changes,0);
   check(r[0].meta.changes===Number(added>0),'gallery-batch-unconfirmed');
   return {saved:true,added,reused:photoIds.length-added,photoIds:[...photoIds]};
  },
  async readMedia(s,q){
   const useCache=inWorkersRuntime()&&primary(s?.role)&&['post','album'].includes(q?.scope)&&id(q.scopeId)&&id(q.photoId)&&['viewer','thumbnail'].includes(q.kind);
   const ck=useCache?`${familyId}:${q.scope}:${q.scopeId}:${q.photoId}:${q.kind}:${s.role}:${s.user_id}`:'';
   const now=Date.now();
   let p=null,fromCache=false;
   if(useCache){
    const hit=v2ProofCache.get(ck);
    if(hit&&hit.until>now&&hit.proof.expiresAt>now){p=hit.proof;fromCache=true;}
   }
   if(!p){
    p=await proof(s,q);
    if(!p)return renew(s,q);
    if(useCache){
     if(v2ProofCache.size>=2000){for(const [k,v] of v2ProofCache){if(v.until<=now)v2ProofCache.delete(k);}}
     v2ProofCache.set(ck,{proof:p,until:now+V2_PROOF_CACHE_TTL_MS});
    }
   }
   const b=await readCache(Object.freeze({...p}));
   if(!await verified(b,p)){if(useCache)v2ProofCache.delete(ck);return null;}
   if(fromCache)return b;
   // First verified hit already checked proof immediately before cache read; re-check only if expired.
   if(p.expiresAt>Date.now())return b;
   const fresh=await proof(s,q);return fresh&&same(p,fresh)?b:null;
  }
 });
}


// Build one bounded native feed projection, never use provider IDs or bytes.
// The same canonical scope/route/full-batch predicates used by media reads
// protect the projection. Legacy posts keep their exact existing DTO.
export async function attachPhotoV2Feed(db,s,posts){
 if(!id(s?.family_id)||!id(s.user_id)||!id(s.session_id)||!Array.isArray(posts)||posts.length>100||posts.some(p=>!id(p.id))||!await verifyPhotoV2Schema(db))return null;
 if(!posts.length)return posts;
 const ids=JSON.stringify(posts.map(p=>p.id));
 const marks=await db.prepare("SELECT id FROM family_hub_posts WHERE family_id=? AND photo_batch_id IS NOT NULL AND id IN (SELECT value FROM json_each(?))").bind(s.family_id,ids).all();
 if(marks?.success===false||!Array.isArray(marks?.results))return null;
 const canonical=new Set(marks.results.map(p=>p.id));
 if(!canonical.size)return posts;
 // Guest/Connected Family must never receive a canonical V2 post, even if
 // a legacy audience setting is present.
 if(!primary(s.role))return posts.filter(p=>!canonical.has(p.id));
 const scope=postScope.replace('b.post_id=?','b.post_id IN (SELECT value FROM json_each(?))');
 const res=await db.prepare(`${identity} SELECT b.post_id AS postId,${fields} ${from}
  AND a.role IN ${roleSQL} AND b.audience='family' AND ${scope} ORDER BY b.post_id,p.position,p.id`).bind(s.family_id,s.user_id,s.session_id,s.role,ids).all();
 if(res?.success===false||!Array.isArray(res?.results))return null;
 const map=new Map();for(const {postId,photoId,position,caption} of res.results){
  if(!canonical.has(postId)||!id(photoId)||!Number.isInteger(position)||position<0||position>8||typeof caption!=='string'||caption.length>300)return null;
  if(!map.has(postId))map.set(postId,[]);
  map.get(postId).push({photoId,position,caption,version:2});
 }
 return posts.flatMap(p=>{
  if(!canonical.has(p.id))return [p];
  const photos=map.get(p.id);
  if(!photos?.length||photos.length>9||photos.some((x,i)=>x.position!==i)||new Set(photos.map(x=>x.photoId)).size!==photos.length)return [];
  const {memoryId,memoryType,photos:oldPhotos,...rest}=p;
  return [{...rest,audience:'family',photoVersion:2,photos}];
 });
}

// Album badges count canonical references separately from legacy family_media.
// Reuse the same scope predicate as the actual gallery and do not expose a
// provider path, private metadata, or synthetic legacy media ID.
export async function photoV2AlbumCounts(db,s,albumIds){
 if(!primary(s?.role)||!id(s.family_id)||!id(s.user_id)||!id(s.session_id)||!Array.isArray(albumIds)||albumIds.some(x=>!id(x))||!await verifyPhotoV2Schema(db))return null;
 if(!albumIds.length)return new Map();
 const scopedFrom=from.replace(' WHERE ',` JOIN family_memory_albums album ON album.family_id=a.f
  AND album.id IN (SELECT value FROM json_each(?))
  AND ((b.destination='memory' AND b.album_id=album.id) OR EXISTS(SELECT 1 FROM photo_v2_album_refs ar WHERE ar.family_id=a.f AND ar.album_id=album.id AND ar.photo_id=p.id)) WHERE `);
 const scope=albumScope.replace('al.id=?','al.id=album.id');
 const res=await db.prepare(`${identity} SELECT album.id AS albumId,COUNT(DISTINCT p.id) AS count ${scopedFrom} AND ${scope} GROUP BY album.id`).bind(s.family_id,s.user_id,s.session_id,s.role,JSON.stringify(albumIds)).all();
 if(res?.success===false||!Array.isArray(res?.results))return null;
 const counts=new Map();for(const r of res.results){if(!id(r.albumId)||!Number.isSafeInteger(r.count)||r.count<0)return null;counts.set(r.albumId,r.count);}
 return counts;
}
