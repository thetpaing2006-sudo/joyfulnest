// Internal SQL only. Caller must supply server-owned scope restricted to current owner/admin.
export function metadataEditStatement(scopeSQL){
 if(typeof scopeSQL!=='string'||!scopeSQL.trim())throw Error('missing scope');
 return `WITH jn_edit_scope AS (${scopeSQL}), incoming(photo_id,family_id,archive_sha256,place,hidden,stamp) AS (VALUES (?,?,?,?,?,?))
 UPDATE photo_v2_metadata AS m SET place_name=COALESCE(i.place,m.place_name),place_source=CASE WHEN i.place IS NOT NULL THEN 'manual' ELSE m.place_source END,geo_dataset_version=CASE WHEN i.place IS NOT NULL THEN NULL ELSE m.geo_dataset_version END,location_hidden=COALESCE(i.hidden,m.location_hidden),updated_at=i.stamp FROM incoming i
 WHERE m.photo_id=i.photo_id AND m.family_id=i.family_id AND m.archive_sha256=i.archive_sha256 AND EXISTS(SELECT 1 FROM jn_edit_scope a WHERE a.photoId=m.photo_id AND a.familyId=m.family_id AND a.archiveSha256=m.archive_sha256) AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks r WHERE r.family_id=m.family_id)`;
}
export function metadataEditBindings(proof,edit,now){
 const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 if(!id(proof?.photoId)||!id(proof?.familyId)||!/^[a-f0-9]{64}$/.test(proof?.archiveSha256)||!edit||typeof edit!=='object'||Array.isArray(edit)||!Object.keys(edit).length||Object.keys(edit).some(k=>!['placeName','hidden','caption','story'].includes(k))||typeof now!=='string'||!Number.isFinite(Date.parse(now)))throw Error('invalid edit');
 const place=edit.placeName,hidden=edit.hidden;
 if(('placeName' in edit)&&(typeof place!=='string'||!place.length||place.length>250||place.trim()!==place||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(place)))throw Error('invalid place');
 if(('hidden' in edit)&&typeof hidden!=='boolean')throw Error('invalid privacy');
 if(('caption' in edit)&&(typeof edit.caption!=='string'||edit.caption.length>300||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(edit.caption)))throw Error('invalid caption');
 if(('story' in edit)&&(typeof edit.story!=='string'||edit.story.length>5000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(edit.story)))throw Error('invalid story');
 return [proof.photoId,proof.familyId,proof.archiveSha256,place??null,hidden===undefined?null:Number(hidden),now];
}
