// Local rehearsal only. Validates ledger identity, not external archive bytes.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
export async function validateRecoveryMetadataPage({enabled=false,db,familyId,page}={}){
 if(enabled!==true||!id(familyId)||page?.familyId!==familyId||page.recoveryAuthorized!==false||!Array.isArray(page.items)||page.items.length>100||typeof db?.prepare!=='function')throw Error('invalid-validation-scope');
 let previous='';
 for(const row of page.items){
  if(!row||row.family_id!==familyId||!id(row.photo_id)||row.photo_id<=previous||!hash(row.archive_sha256))throw Error('invalid-metadata-identity');
  previous=row.photo_id;
 }
 if(page.nextCursor!==null&&(!previous||page.nextCursor!==previous))throw Error('invalid-metadata-cursor');
 for(const row of page.items){
  const result=await db.prepare('SELECT id,family_id,archive_sha256 FROM photo_v2_photos WHERE id=? AND family_id=? LIMIT 2').bind(row.photo_id,familyId).all();
  const matches=result?.results;
  if(result?.success===false||!Array.isArray(matches)||matches.length!==1)throw Error('metadata-ledger-read-failed');
  const p=matches[0];
  if(p?.id!==row.photo_id||p.family_id!==familyId||p.archive_sha256!==row.archive_sha256)throw Error('metadata-ledger-mismatch');
 }
 return {familyId,validatedCount:page.items.length,nextCursor:page.nextCursor,recoveryAuthorized:false,archiveBytesVerified:false};
}
