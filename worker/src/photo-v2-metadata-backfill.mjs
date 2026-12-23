import {readScopedPhotoV2Metadata} from './photo-v2-metadata-provider.mjs';
// Internal, explicit scoped targets only. No scheduler, HTTP route or remote activation.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export async function backfillPhotoMetadata({env,session,targets,gallery,decrypt,oauthFetcher,driveRuntime,geoFetcher}={}){
 if(env?.PHOTO_V2_METADATA_ENABLED!=='true'||env.PHOTO_V2_METADATA_PERSISTENCE_ENABLED!=='true'||!['owner','family_admin'].includes(session?.role)||![session.family_id,session.user_id,session.session_id].every(id)||!Array.isArray(targets)||targets.length<1||targets.length>9||typeof gallery?.metadataProof!=='function'||typeof gallery?.persistedMetadata!=='function'||typeof decrypt!=='function')return null;
 if(!targets.every(q=>q&&['album','post'].includes(q.scope)&&id(q.scopeId)&&id(q.photoId)))return null;
 const seen=new Set();const counts={completed:0,unavailable:0,duplicates:0};
 for(const target of targets){
  const query={scope:target.scope,scopeId:target.scopeId,photoId:target.photoId};
  const key=JSON.stringify(query);if(seen.has(key)){counts.duplicates++;continue;}seen.add(key);
  try{
   const proof=await gallery.metadataProof(session,query);
   if(!proof||proof.familyId!==session.family_id||proof.photoId!==query.photoId){counts.unavailable++;continue;}
   const result=await readScopedPhotoV2Metadata({enabled:true,env,session,query,gallery,decrypt,oauthFetcher,driveRuntime,geoFetcher});
   const final=await gallery.metadataProof(session,query);
   if(result===null||!final||final.familyId!==proof.familyId||final.photoId!==proof.photoId||final.archiveSha256!==proof.archiveSha256||!await gallery.persistedMetadata(session,query)){counts.unavailable++;continue;}
   counts.completed++;
  }catch{counts.unavailable++;}
 }
 return counts;
}
