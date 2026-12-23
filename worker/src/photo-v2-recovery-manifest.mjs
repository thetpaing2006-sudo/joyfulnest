// JN-V8-008H.6.3 — isolated read-only recovery MANIFEST REHEARSAL.
// Trusted local caller only: pages contain private recovery metadata, not an
// API response. No writes, provider calls, recovery job, DO enumeration or
// changes to migration 0022 / existing recovery workflow.
import {verifyPhotoV2Schema} from './photo-v2-schema-readiness.mjs';
import {validateRecoveryMetadataPage} from './photo-v2-recovery-metadata-validation.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const cursorOK=x=>typeof x==='string'&&x.length<=4096&&(x===''||/^(?:[0-9A-F]{2})+(?::(?:[0-9A-F]{2})+)?$/.test(x));
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const serialize=x=>JSON.stringify(canonical(x));
const sha=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(serialize(x)))),n=>n.toString(16).padStart(2,'0')).join('');
const spec=(table,key,columns,where='1')=>Object.freeze({table,key,columns,where});
const v2Cache=`(t.media_id GLOB 'v2-*' OR t.object_key GLOB 'families/*/v2-*/*/*' OR EXISTS(SELECT 1 FROM photo_v2_photos p WHERE p.family_id=t.family_id AND t.object_key IN(p.viewer_ref,p.thumbnail_ref)))`;
const kinds=Object.freeze({
 batches:spec('photo_v2_batches','hex(t.id)','id,family_id,user_id,request_id,manifest_hash,destination,album_id,post_id,audience,drive_account_id,archive_folder_id,private_folder_id,photo_count,created_at'),
 photos:spec('photo_v2_photos','hex(t.id)','id,batch_id,family_id,position,caption,archive_ref,archive_sha256,archive_bytes,private_ref,private_sha256,viewer_ref,viewer_sha256,viewer_mime,thumbnail_ref,thumbnail_sha256,thumbnail_mime'),
 album_refs:spec('photo_v2_album_refs',"hex(t.album_id)||':'||hex(t.photo_id)",'family_id,album_id,photo_id,added_by,album_folder_id,created_at'),
 private_folders:spec('photo_v2_private_folders','hex(t.folder_id)','family_id,drive_account_id,root_folder_id,folder_id,state'),
 living_folders:spec('hub_device_folders','hex(t.folder_id)','family_id,drive_account_id,root_folder_id,folder_id,state'),
 canonical_posts:spec('family_hub_posts','hex(t.id)','id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at,photo_batch_id','t.photo_batch_id IS NOT NULL'),
 guest_audience:spec('app_settings','hex(t.key)','key,value_json,scope,family_id,updated_by,updated_at',`t.scope='family' AND EXISTS(SELECT 1 FROM family_hub_posts h WHERE h.family_id=t.family_id AND h.photo_batch_id IS NOT NULL AND t.key='hub.audience.'||h.id)`),
 album_routes:spec('family_memory_albums','hex(t.id)','id,family_id,drive_account_id,drive_folder_id,deletion_state',`(EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id=t.family_id AND b.album_id=t.id) OR EXISTS(SELECT 1 FROM photo_v2_album_refs r WHERE r.family_id=t.family_id AND r.album_id=t.id))`),
 // Route identity only. No OAuth credentials, tokens, raw EXIF or account emails.
 primary_route:spec('family_drive_connections','hex(t.family_id)',"family_id,root_folder_id,CASE WHEN refresh_token_encrypted<>'' THEN 1 ELSE 0 END AS connected"),
 secondary_routes:spec('family_drive_accounts','hex(t.id)',"id,family_id,root_folder_id,is_active,CASE WHEN refresh_token_encrypted<>'' THEN 1 ELSE 0 END AS connected"),
 cache_ledger:spec('photo_r2_pilot_objects','hex(t.object_key)','object_key,family_id,media_id,kind,bytes,drive_file_id,state,expires_at',v2Cache),
 cache_archive:spec('photo_r2_pilot_archives','hex(t.family_id)','family_id,created_at')
});
export const photoV2RecoveryKinds=Object.freeze(Object.keys(kinds));
const metadataSpec=spec('photo_v2_metadata','hex(t.photo_id)','photo_id,family_id,archive_sha256,captured_at,capture_offset,camera_make,camera_model,iso,place_name,place_source,location_hidden,geo_dataset_version,metadata_status,updated_at');
const connected=r=>`((${r}.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=${r}.family_id AND c.root_folder_id=${r}.root_folder_id AND c.refresh_token_encrypted<>'')) OR (${r}.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.id=${r}.drive_account_id AND c.family_id=${r}.family_id AND c.root_folder_id=${r}.root_folder_id AND c.refresh_token_encrypted<>'')))`;
const diagnostics={
 incompleteBatches:`SELECT count(*) FROM photo_v2_batches b WHERE b.family_id=q.f AND (b.photo_count<>(SELECT count(*) FROM photo_v2_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id) OR EXISTS(SELECT 1 FROM photo_v2_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id AND p.position>=b.photo_count))`,
 invalidBatchRoutes:`SELECT count(*) FROM photo_v2_batches b WHERE b.family_id=q.f AND NOT EXISTS(SELECT 1 FROM photo_v2_private_folders r WHERE r.family_id=b.family_id AND r.drive_account_id IS b.drive_account_id AND r.folder_id=b.private_folder_id AND r.state='ready' AND ${connected('r')} AND ((b.destination='memory' AND EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.id=b.album_id AND a.family_id=b.family_id AND a.drive_account_id IS b.drive_account_id AND a.drive_folder_id=b.archive_folder_id AND a.deletion_state='active')) OR (b.destination='living' AND EXISTS(SELECT 1 FROM hub_device_folders h WHERE h.family_id=b.family_id AND h.drive_account_id IS b.drive_account_id AND h.root_folder_id=r.root_folder_id AND h.folder_id=b.archive_folder_id AND h.state='ready'))))`,
 invalidRegistryRoutes:`SELECT count(*) FROM (SELECT family_id,drive_account_id,root_folder_id,folder_id FROM photo_v2_private_folders UNION ALL SELECT family_id,drive_account_id,root_folder_id,folder_id FROM hub_device_folders) r WHERE r.family_id=q.f AND NOT ${connected('r')}`,
 allocatedFolders:`SELECT (SELECT count(*) FROM photo_v2_private_folders r WHERE r.family_id=q.f AND r.state='allocated')+(SELECT count(*) FROM hub_device_folders r WHERE r.family_id=q.f AND r.state='allocated')`,
 invalidPhotoBindings:`SELECT count(*) FROM photo_v2_photos p WHERE p.family_id=q.f AND NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id=p.family_id AND b.id=p.batch_id AND p.position<b.photo_count)`,
 invalidPostBindings:`SELECT (SELECT count(*) FROM photo_v2_batches b WHERE b.family_id=q.f AND b.destination='living' AND NOT EXISTS(SELECT 1 FROM family_hub_posts h WHERE h.id=b.post_id AND h.family_id=b.family_id AND h.photo_batch_id=b.id AND h.author_user_id=b.user_id))+(SELECT count(*) FROM family_hub_posts h WHERE h.family_id=q.f AND h.photo_batch_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.id=h.photo_batch_id AND b.post_id=h.id AND b.family_id=h.family_id AND b.user_id=h.author_user_id AND b.destination='living'))`,
 invalidAlbumRefs:`SELECT count(*) FROM photo_v2_album_refs r WHERE r.family_id=q.f AND NOT EXISTS(SELECT 1 FROM photo_v2_photos p JOIN photo_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id JOIN family_memory_albums a ON a.id=r.album_id AND a.family_id=r.family_id WHERE p.id=r.photo_id AND p.family_id=r.family_id AND b.destination='living' AND a.deletion_state='active' AND a.drive_account_id IS b.drive_account_id AND a.drive_folder_id=r.album_folder_id)`,
 legacyAliasCollisions:`SELECT count(*) FROM photo_v2_photos p WHERE p.family_id=q.f AND EXISTS(SELECT 1 FROM family_media m WHERE m.family_id=p.family_id AND (m.drive_file_id IN(p.archive_ref,p.private_ref) OR m.thumbnail_drive_file_id IN(p.archive_ref,p.private_ref) OR m.viewer_drive_file_id IN(p.archive_ref,p.private_ref)))`,
 crossFamilyLegacyAliasCollisions:`SELECT count(*) FROM photo_v2_photos p WHERE p.family_id=q.f AND EXISTS(SELECT 1 FROM family_media m WHERE m.family_id<>p.family_id AND (m.drive_file_id IN(p.archive_ref,p.private_ref) OR m.thumbnail_drive_file_id IN(p.archive_ref,p.private_ref) OR m.viewer_drive_file_id IN(p.archive_ref,p.private_ref)))`,
 invalidCanonicalCacheRefs:`SELECT count(*) FROM expected e WHERE e.family_id=q.f AND e.object_key<>'families/'||e.family_id||'/'||e.media_id||'/'||e.kind||'/'||e.drive_file_id`,
 // Absent derivatives are a regeneration issue, not evidence the Drive archive is gone.
 missingCacheRows:`SELECT count(*) FROM expected e WHERE e.family_id=q.f AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_objects o WHERE o.object_key=e.object_key)`,
 mismatchedCacheRows:`SELECT count(*) FROM expected e JOIN photo_r2_pilot_objects o ON o.object_key=e.object_key WHERE e.family_id=q.f AND (o.family_id<>e.family_id OR o.media_id<>e.media_id OR o.kind<>e.kind OR o.drive_file_id<>e.drive_file_id OR o.bytes<1 OR o.bytes>e.max_bytes OR o.state NOT IN('ready','pending','deleting') OR typeof(o.expires_at)<>'integer')`,
 unmatchedCacheCandidates:`SELECT count(*) FROM photo_r2_pilot_objects t WHERE t.family_id=q.f AND ${v2Cache} AND NOT EXISTS(SELECT 1 FROM expected e WHERE e.family_id=t.family_id AND e.object_key=t.object_key AND e.media_id=t.media_id AND e.kind=t.kind AND e.drive_file_id=t.drive_file_id)`,
 nonReadyCacheRows:`SELECT count(*) FROM photo_r2_pilot_objects t WHERE t.family_id=q.f AND ${v2Cache} AND t.state<>'ready'`,
 recoveryJobs:`SELECT count(*) FROM family_recovery_jobs j WHERE j.source_family_id=q.f OR j.target_family_id=q.f`
};
const reportSQL=(activeKinds,activeSpecs)=>`WITH q(f) AS (VALUES (?)), expected AS (
 SELECT p.family_id,p.id AS media_id,p.archive_ref AS drive_file_id,p.viewer_ref AS object_key,'viewer' AS kind,600000 AS max_bytes FROM photo_v2_photos p JOIN q ON p.family_id=q.f
 UNION ALL SELECT p.family_id,p.id,p.archive_ref,p.thumbnail_ref,'thumbnail',80000 FROM photo_v2_photos p JOIN q ON p.family_id=q.f
) SELECT
${activeKinds.map(k=>`(SELECT count(*) FROM ${activeSpecs[k].table} t WHERE t.family_id=q.f AND (${activeSpecs[k].where})) AS count_${k}`).join(',\n')},
${Object.entries(diagnostics).map(([k,sql])=>`(${sql}) AS issue_${k}`).join(',\n')}
FROM q WHERE EXISTS(SELECT 1 FROM families f WHERE f.id=q.f)`;
export function createPhotoV2RecoveryManifestRehearsal({enabled=false,db,sourceFamilyId,targetFamilyId,pageSize=100,maxPages=1000,includeMetadata=false}={}){
 check(enabled===true&&typeof db?.prepare==='function'&&id(sourceFamilyId)&&id(targetFamilyId)&&sourceFamilyId!==targetFamilyId&&Number.isInteger(pageSize)&&pageSize>=1&&pageSize<=100&&Number.isInteger(maxPages)&&maxPages>=1&&maxPages<=1000,'recovery-manifest-disabled-or-invalid-scope');
 check(typeof includeMetadata==='boolean','invalid-metadata-mode');
 const activeSpecs=includeMetadata?{...kinds,metadata:metadataSpec}:kinds;
 const activeKinds=Object.keys(activeSpecs);
 const version=includeMetadata?3:2;
 const sides=Object.freeze({source:sourceFamilyId,target:targetFamilyId});
 const family=side=>{check(Object.hasOwn(sides,side),'invalid-recovery-side');return sides[side];};
 const rows=async(sql,...args)=>{const result=await db.prepare(sql).bind(...args).all();check(result?.success!==false&&Array.isArray(result?.results),'recovery-manifest-read-failed');return result.results;};
 const gate=async()=>check(await verifyPhotoV2Schema(db),'photo-v2-schema-not-ready');
 async function report(side){
  const f=family(side),result=await rows(reportSQL(activeKinds,activeSpecs),f);
  check(result.length===1,'recovery-family-unavailable');
  const row=result[0],counts={},issues={};
  for(const k of activeKinds)counts[k]=row['count_'+k];
  for(const k of Object.keys(diagnostics))issues[k]=row['issue_'+k];
  check([...Object.values(counts),...Object.values(issues)].every(n=>Number.isSafeInteger(n)&&n>=0),'recovery-manifest-read-failed');
  return {familyId:f,counts,issues,blockedBy0022:counts.batches>0||counts.private_folders>0||counts.living_folders>0};
 }
 async function page(side,kind,cursor=''){
  const f=family(side);
  check(Object.hasOwn(activeSpecs,kind)&&cursorOK(cursor),'invalid-recovery-page');
  const {table,key,columns,where}=activeSpecs[kind];
  const found=await rows(`SELECT ${columns},${key} AS cursor_key FROM ${table} t WHERE t.family_id=? AND (${where}) AND (${key})>? ORDER BY (${key}) LIMIT ?`,f,cursor,pageSize+1);
  check(found.length<=pageSize+1,'recovery-manifest-read-failed');
  let prev=cursor;
  for(const r of found){check(r.family_id===f&&cursorOK(r.cursor_key)&&r.cursor_key>prev,'recovery-manifest-page-scope-or-order');prev=r.cursor_key;}
  const selected=found.slice(0,pageSize);
  const items=selected.map(({cursor_key,...r})=>r);
  const nextCursor=found.length>pageSize?selected.at(-1).cursor_key:null;
  if(kind==='metadata')await validateRecoveryMetadataPage({enabled:true,db,familyId:f,page:{familyId:f,items,nextCursor:nextCursor===null?null:items.at(-1).photo_id,recoveryAuthorized:false}});
  const content={version,side,familyId:f,kind,cursor,nextCursor,items};
  return {...content,digest:await sha(['jn-photo-v2-recovery-page-v1',content])};
 }
 async function buildIndex(){
  await gate();
  const before={source:await report('source'),target:await report('target')};
  let used=0;const inventories={};
  for(const side of ['source','target']){
   const manifest={};
   for(const kind of activeKinds){
    let cursor='',count=0,pages=0,digest=await sha(['jn-photo-v2-recovery-chain-v1',side,family(side),kind,pageSize]);
    do{
     check(++used<=maxPages,'recovery-manifest-page-budget');
     const result=await page(side,kind,cursor);
     count+=result.items.length;pages++;digest=await sha([digest,result.digest]);cursor=result.nextCursor;
    }while(cursor!==null);
    check(count===before[side].counts[kind],'recovery-manifest-count-drift');
    manifest[kind]={count,pages,digest};
   }
   inventories[side]={...before[side],manifest};
  }
  await gate();
  const after={source:await report('source'),target:await report('target')};
  check(serialize(before)===serialize(after),'recovery-manifest-inventory-drift');
  // Count/hash consistency is an observation, NOT a write lock or backup.
  const content={version,pageSize,source:inventories.source,target:inventories.target,
   productionReady:false,recoveryAuthorized:false,physicalStorageVerified:false,durableJournalComplete:false};
  return {...content,digest:await sha(['jn-photo-v2-recovery-index-v1',content])};
 }
 return Object.freeze({
  async readPage(side,kind,cursor=''){await gate();check((await rows('SELECT id FROM families WHERE id=?',family(side))).length===1,'recovery-family-unavailable');const found=await page(side,kind,cursor);await gate();return found;},
  async inspect(side){await gate();return report(side);},
  buildIndex,
  async verifyIndex(index){return serialize(index)===serialize(await buildIndex());}
 });
}
