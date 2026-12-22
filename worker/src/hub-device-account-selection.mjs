// JN-V8-008C2-04AB.2: read-only, family-scoped selection for NEW device batches.
// Existing reservations always use their immutable account ID, never this selector.
import {HUB_PHOTO_LIMITS} from '../pilots/hub-device-photos/hub-device-photo-policy.mjs';

const ID=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export const MAX_DEVICE_STANDBYS=4;

export function createDeviceAccountSelector({db,familyId,getConnection,getToken,checkCapacity,checkFolderReady=async()=>true}){
 if(!ID(familyId)||typeof db?.prepare!=='function'||![getConnection,getToken,checkCapacity,checkFolderReady].every(fn=>typeof fn==='function')){
  throw Error('Invalid device account selection dependencies');
 }
 // null is the existing legacy primary connection, undefined is failure.
 async function health(f,account,bytes){
  try{
   const row=await getConnection(f,account);
   if(!row||row.family_id!==f||
      (account===null?row.id!=null:row.id!==account)||
      !ID(row.root_folder_id)||!row.refresh_token_encrypted)return 'unknown';
   const token=await getToken(f,account);
   if(typeof token!=='string'||!token.trim())return 'unknown';
   const guard=await checkCapacity(f,token,bytes);
   if(guard===null)return await checkFolderReady(f,account,row.root_folder_id)===true?'available':'unknown';
   // The existing Worker guard returns 409 ONLY for confirmed capacity exhaustion.
   return guard instanceof Response&&guard.status===409?'full':'unknown';
  }catch{return 'unknown';}
 }
 return async function selectAccount(f,bytes){
  if(f!==familyId||!Number.isSafeInteger(bytes)||bytes<1||bytes>HUB_PHOTO_LIMITS.totalBytes)return undefined;
  const {results:active}=await db.prepare(
   'SELECT id FROM family_drive_accounts WHERE family_id=? AND is_active=1 LIMIT 2'
  ).bind(f).all();
  if(!Array.isArray(active)||active.length>1||(active.length===1&&!ID(active[0]?.id)))return undefined;
  const a=active.length===1?active[0].id:null;
  const status=await health(f,a,bytes);
  if(status==='available')return a;
  if(status!=='full')return undefined;

  // Mirror existing album rollover eligibility: no foreign, disconnected or
  // previously allocated album account. Bound quota probes and keep order stable.
  const {results:candidates}=await db.prepare(
   "SELECT d.id FROM family_drive_accounts d WHERE d.family_id=? AND d.is_active=0 AND d.refresh_token_encrypted<>'' AND NOT EXISTS (SELECT 1 FROM family_memory_albums a WHERE a.family_id=d.family_id AND a.drive_account_id=d.id) ORDER BY d.connected_at,d.id LIMIT ?"
  ).bind(f,MAX_DEVICE_STANDBYS).all();
  if(!Array.isArray(candidates))return undefined;
  for(const candidate of candidates.slice(0,MAX_DEVICE_STANDBYS)){
   if(!ID(candidate?.id)||candidate.id===a)continue;
   // Only a successful capacity check qualifies; an unavailable candidate is skipped.
   if(await health(f,candidate.id,bytes)==='available')return candidate.id;
  }
  return undefined;
  // Intentionally no global active-account writes: selection is pinned only in
  // the new batch reservation, independent of the existing album rollover policy.
 };
}
