// P.8A.1: trusted local rehearsal only; no production recovery authorization.
const columns='photo_id,family_id,archive_sha256,captured_at,capture_offset,camera_make,camera_model,iso,place_name,place_source,location_hidden,geo_dataset_version,metadata_status,updated_at';
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export async function readRecoveryMetadataPage({enabled=false,db,familyId,cursor='',limit=100}={}){
 if(enabled!==true||!validId(familyId)||!(cursor===''||validId(cursor))||!Number.isInteger(limit)||limit<1||limit>100||typeof db?.prepare!=='function')throw Error('invalid-metadata-inventory-scope');
 const result=await db.prepare(`SELECT ${columns} FROM photo_v2_metadata WHERE family_id=? AND photo_id>? ORDER BY photo_id COLLATE BINARY LIMIT ?`).bind(familyId,cursor,limit+1).all();
 if(result?.success===false||!Array.isArray(result?.results)||result.results.length>limit+1)throw Error('metadata-inventory-read-failed');
 let prev=cursor;
 for(const row of result.results){if(row.family_id!==familyId||!validId(row.photo_id)||row.photo_id<=prev)throw Error('metadata-inventory-scope-or-order');prev=row.photo_id;}
 const items=result.results.slice(0,limit);
 return {familyId,items,nextCursor:result.results.length>limit?items.at(-1).photo_id:null,recoveryAuthorized:false};
}
