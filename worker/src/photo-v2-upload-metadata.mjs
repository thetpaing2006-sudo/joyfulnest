import {readPhotoV2Metadata} from './photo-v2-metadata-readback.mjs';
import {viewerPlaceAllowed} from './photo-v2-viewer-geo.mjs';
// Best effort after sealed publication only; no provider read or new public route.
export async function persistPublishedMetadata({env,session,input,outcome,gallery,geoPlaces=[]}){
 const p=outcome?.publication;
 if(env?.PHOTO_V2_METADATA_ENABLED!=='true'||env.PHOTO_V2_METADATA_PERSISTENCE_ENABLED!=='true'||outcome?.state!=='sealed'||p?.published!==true||input?.audience!=='family'||!['memory','living'].includes(input.destination)||!Array.isArray(p.photoIds)||!Array.isArray(input.photos)||p.photoIds.length!==input.photos.length||p.photoIds.length<1||p.photoIds.length>9||new Set(p.photoIds).size!==p.photoIds.length)return;
 for(let i=0;i<p.photoIds.length;i++)try{
  const q={scope:input.destination==='memory'?'album':'post',scopeId:input.destination==='memory'?input.albumId:p.postId,photoId:p.photoIds[i]};
  const blob=input.photos[i]?.archive;
  if(!(blob instanceof Blob)||blob.type!=='image/jpeg'||blob.size<1||blob.size>2000000)continue;
  const authorize=async(s,q)=>{const proof=await gallery.metadataProof(s,q);return proof?.position===i&&proof.requestId===input.requestId&&proof.uploaderId===s.user_id&&proof.destination===input.destination?proof:null;};
  await readPhotoV2Metadata({enabled:true,session,query:q,authorize,readArchive:async proof=>blob.size===proof.archiveBytes?new Uint8Array(await blob.arrayBuffer()):null,onVerified:(proof,metadata)=>gallery.persistMetadata(session,q,proof,metadata),resolvePlace:async(_bytes,recheck)=>{if(!await viewerPlaceAllowed(env,session)||!await recheck())return null;return geoPlaces.find(x=>x.photoId===q.photoId&&x.source==='joyfulnest_geo')?.placeName??null;},onPlace:async(proof,place)=>!await viewerPlaceAllowed(env,session)||await gallery.persistPlace(session,q,proof,place)});
 }catch{/* Publication is already sealed; viewer readback can retry. */}
}
