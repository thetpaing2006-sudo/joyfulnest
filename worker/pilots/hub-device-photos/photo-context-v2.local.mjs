// Local adapter against a reconstructed source schema. Not used by Worker routes.
// DB adapter implements prepare(sql).bind(...).first(); no write/DDL statements.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const validRole=x=>['owner','family_admin','parent','child'].includes(x);
const account=x=>x===null||id(x);
function permitted(role,raw,destination){
 if(!['parent','child'].includes(role)||raw===null)return true;
 try{const denied=JSON.parse(raw).denied??[];return Array.isArray(denied)&&!denied.includes('memoryUpload')&&(destination!=='living'||!denied.includes('hubPost'));}catch{return false;}
}
// resolveFolders is server-owned: must verify actual Drive folder ancestry,
// account connection and private ACL externally before returning proof. This
// local adapter validates the proof against authoritative SQL metadata only.
export function createLocalPhotoContextV2({enabled=false,db,resolveFolders,authorizeGuestAudience=async()=>false,requireSession=false,recoveryHistory=false}={}){
 return async(s,q)=>{
  if(enabled!==true||!db||typeof resolveFolders!=='function'||!s||!id(s.family_id)||!id(s.user_id)||!validRole(s.role)||!q||!['memory','living'].includes(q.destination)||(q.destination==='memory'?!id(q.albumId):q.albumId!==null))return null;
  if(requireSession===true&&!id(s.session_id))return null;
  const f=s.family_id,u=s.user_id;
  const member=await db.prepare(`SELECT m.family_id,m.role,m.status,u.status AS user_status,
   (SELECT COUNT(*) FROM family_members p WHERE p.user_id=m.user_id AND p.role<>'guest' AND p.status IN ('active','suspended')) AS primaries,
   (SELECT value_json FROM app_settings WHERE key=? AND scope='platform') AS permissions,
   EXISTS(SELECT 1 FROM ${recoveryHistory===true?'photo_v2_recovery_locks WHERE family_id=m.family_id':'family_recovery_jobs WHERE source_family_id=m.family_id OR target_family_id=m.family_id'}) AS locked,
   a.id AS album_id,a.family_id AS album_family_id,a.drive_folder_id,a.drive_account_id,a.deletion_state
   FROM family_members m JOIN users u ON u.id=m.user_id
   LEFT JOIN family_memory_albums a ON a.id=? AND a.family_id=m.family_id
   WHERE m.family_id=? AND m.user_id=?
   AND (?=0 OR EXISTS(SELECT 1 FROM sessions x WHERE x.id=? AND x.family_id=m.family_id AND x.user_id=m.user_id AND x.expires_at>?))`).bind('auth.permissions.'+f+'.'+u,q.albumId,f,u,requireSession===true?1:0,s.session_id??null,new Date().toISOString()).first();
  if(!member||member.status!=='active'||member.user_status!=='active'||member.role!==s.role||member.primaries!==1||member.locked||!permitted(s.role,member.permissions,q.destination))return null;
  if(q.destination==='memory'&&(member.album_id!==q.albumId||member.album_family_id!==f||member.deletion_state!=='active'))return null;
  const proof=await resolveFolders(s,{destination:q.destination,albumId:q.albumId,
   ...(q.destination==='memory'?{pinnedAccount:member.drive_account_id,archiveFolderId:member.drive_folder_id}:{})});
  if(!proof||proof.familyId!==f||!account(proof.driveAccountId)||!id(proof.rootFolderId)||!id(proof.archiveFolderId)||!id(proof.privateFolderId)||proof.archiveFolderId===proof.rootFolderId||proof.archiveFolderId===proof.privateFolderId||proof.privateFolderId===proof.rootFolderId||proof.privateFolderRestricted!==true)return null;
  if(q.destination==='memory'&&(proof.driveAccountId!==member.drive_account_id||proof.archiveFolderId!==member.drive_folder_id))return null;
  const connection=proof.driveAccountId===null?
   await db.prepare('SELECT root_folder_id FROM family_drive_connections WHERE family_id=? AND length(refresh_token_encrypted)>0').bind(f).first():
   await db.prepare('SELECT root_folder_id FROM family_drive_accounts WHERE family_id=? AND id=? AND length(refresh_token_encrypted)>0').bind(f,proof.driveAccountId).first();
  if(!connection||connection.root_folder_id!==proof.rootFolderId)return null;
  return {active:true,familyId:f,primaryFamilyId:f,userId:u,role:s.role,canWrite:true,writeUnlocked:true,
   albumId:q.albumId,albumFamilyId:q.destination==='memory'?f:null,
   canShareWithGuests:q.destination==='living'&&await authorizeGuestAudience(s)===true,
   driveFamilyId:f,driveAccountId:proof.driveAccountId,archiveFolderId:proof.archiveFolderId,
   privateFolderId:proof.privateFolderId,privateFolderRestricted:true};
 };
}
