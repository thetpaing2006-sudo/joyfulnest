// Internal SQL contract only. No route, provider or runtime activation.
// scopeSQL must be a trusted server-owned SELECT yielding photoId,familyId,archiveSha256
// with current session, album/post, recovery and membership predicates.
export function automaticMetadataStatement(scopeSQL){
 if(typeof scopeSQL!=='string'||!scopeSQL.trim())throw Error('missing scope');
 return `WITH jn_metadata_authorized_scope AS (${scopeSQL}), incoming(photo_id,family_id,archive_sha256,captured_at,camera_make,camera_model,iso,updated_at) AS (VALUES (?,?,?,?,?,?,?,?))
 INSERT INTO photo_v2_metadata(photo_id,family_id,archive_sha256,captured_at,camera_make,camera_model,iso,updated_at,metadata_status)
 SELECT i.photo_id,i.family_id,i.archive_sha256,i.captured_at,i.camera_make,i.camera_model,i.iso,i.updated_at,'extracted' FROM incoming i
 WHERE EXISTS(SELECT 1 FROM jn_metadata_authorized_scope p WHERE p.photoId=i.photo_id AND p.familyId=i.family_id AND p.archiveSha256=i.archive_sha256)
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks r WHERE r.family_id=i.family_id)
 ON CONFLICT(photo_id) DO UPDATE SET captured_at=COALESCE(excluded.captured_at,photo_v2_metadata.captured_at),camera_make=COALESCE(excluded.camera_make,photo_v2_metadata.camera_make),camera_model=COALESCE(excluded.camera_model,photo_v2_metadata.camera_model),iso=COALESCE(excluded.iso,photo_v2_metadata.iso),metadata_status='extracted',updated_at=excluded.updated_at
 WHERE photo_v2_metadata.family_id=excluded.family_id AND photo_v2_metadata.archive_sha256=excluded.archive_sha256 AND (photo_v2_metadata.metadata_status<>'extracted' OR (excluded.captured_at IS NOT NULL AND excluded.captured_at IS NOT photo_v2_metadata.captured_at) OR (excluded.camera_make IS NOT NULL AND excluded.camera_make IS NOT photo_v2_metadata.camera_make) OR (excluded.camera_model IS NOT NULL AND excluded.camera_model IS NOT photo_v2_metadata.camera_model) OR (excluded.iso IS NOT NULL AND excluded.iso IS NOT photo_v2_metadata.iso))`;
}
export function metadataBindings(proof,metadata,now){
 const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 if(!id(proof?.photoId)||!id(proof?.familyId)||!/^[a-f0-9]{64}$/.test(proof?.archiveSha256)||!metadata||typeof metadata!=='object'||typeof now!=='string'||!Number.isFinite(Date.parse(now)))throw Error('invalid metadata');
 const text=x=>typeof x==='string'&&/^[\x20-\x7e]{1,120}$/.test(x)?x:null;
 const stamp=`${metadata.photoDate}T${metadata.photoTime}`;
 const date=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(stamp)&&Number.isFinite(Date.parse(stamp+'Z'))&&new Date(stamp+'Z').toISOString().slice(0,19)===stamp?stamp:null;
 return [proof.photoId,proof.familyId,proof.archiveSha256,date,text(metadata.cameraMake),text(metadata.cameraModel),Number.isInteger(metadata.iso)&&metadata.iso>0&&metadata.iso<=10000000?metadata.iso:null,now];
}
