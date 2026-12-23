import {photoDisplayMetadata} from '../../assets/js/v8/photo-display-metadata.mjs';
// Internal adapter only. Caller must supply scoped authorization and bounded provider reader.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const valid=p=>p&&id(p.familyId)&&id(p.photoId)&&id(p.archiveRef)&&Number.isInteger(p.archiveBytes)&&p.archiveBytes>0&&p.archiveBytes<=2000000&&/^[a-f0-9]{64}$/.test(p.archiveSha256);
const fingerprint=p=>JSON.stringify([p.familyId,p.photoId,p.archiveRef,p.archiveBytes,p.archiveSha256,p.driveAccountId,p.archiveFolderId]);
export async function readPhotoV2Metadata({enabled=false,session,query,authorize,readArchive,cryptoProvider=globalThis.crypto,resolvePlace,onVerified,onPlace}={}){
 if(enabled!==true||!['owner','family_admin','parent','child'].includes(session?.role)||!id(session.family_id)||!id(session.user_id)||!id(session.session_id)||!['album','post'].includes(query?.scope)||!id(query.scopeId)||!id(query.photoId)||typeof authorize!=='function'||typeof readArchive!=='function')return null;
 try{
 const p=await authorize(session,query);
 if(!valid(p)||p.familyId!==session.family_id||p.photoId!==query.photoId)return null;
 const before=fingerprint(p);
 const bytes=await readArchive(Object.freeze({...p}),{maxBytes:p.archiveBytes});
 if(!(bytes instanceof Uint8Array)||bytes.length!==p.archiveBytes)return null;
 const hash=Array.from(new Uint8Array(await cryptoProvider.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==p.archiveSha256)return null;
 const again=await authorize(session,query);
 if(!valid(again)||fingerprint(again)!==before)return null;
 const metadata=photoDisplayMetadata(bytes);
 if(metadata!==null&&typeof onVerified==='function'&&!await onVerified(again,metadata))return null;
 if(metadata===null||typeof resolvePlace!=='function')return metadata;
 let place=null;try{place=await resolvePlace(bytes,async()=>{const current=await authorize(session,query);return valid(current)&&fingerprint(current)===before;});}catch{}
 const final=await authorize(session,query);
 if(!valid(final)||fingerprint(final)!==before)return null;
 if(typeof place==='string'&&typeof onPlace==='function'&&!await onPlace(final,place))return null;
 return typeof place==='string'&&place.length<=250&&place.trim()===place&&place.length>0&&!/[\u0000-\u001f\u007f]/.test(place)?{...metadata,placeName:place}:metadata;
 }catch{return null;}
}
