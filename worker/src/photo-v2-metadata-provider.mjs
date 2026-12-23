import {readPersistentMetadata} from './photo-v2-metadata-cache.mjs';
import {resolveViewerPlace,viewerPlaceAllowed} from './photo-v2-viewer-geo.mjs';
import {readPhotoV2Metadata} from './photo-v2-metadata-readback.mjs';
import {createPhotoV2TargetResolver,readPublishedPhotoV2Archive} from '../pilots/hub-device-photos/photo-provider-v2.mjs';
import {budgetedDriveFetch} from './drive-budget.js';
// Internal only. No HTTP route or production flag registered.
export async function readScopedPhotoV2Metadata({enabled=false,env,session,query,gallery,decrypt,oauthFetcher,driveRuntime,geoFetcher}={}){
 if(enabled!==true||typeof gallery?.metadataProof!=='function'||typeof decrypt!=='function')return null;
 const read=(onVerified,onPlace)=>readPhotoV2Metadata({onVerified,onPlace,enabled:true,session,query,resolvePlace:(bytes,recheck)=>resolveViewerPlace({env,session,bytes,recheck,geoFetcher}),authorize:(s,q)=>gallery.metadataProof(s,q),readArchive:async p=>{
 const resolveTarget=createPhotoV2TargetResolver({enabled:true,env,familyId:p.familyId,decrypt,oauthFetcher,selectFolders:async()=>({...p,requireRegistryAccountTag:true})});
 return readPublishedPhotoV2Archive({enabled:true,session,proof:p,resolveTarget,request:(f,u,o,s)=>budgetedDriveFetch(env,f,u,o,s,driveRuntime)});
 }});
 return readPersistentMetadata({enabled:env?.PHOTO_V2_METADATA_PERSISTENCE_ENABLED==='true',placeAllowed:()=>viewerPlaceAllowed(env,session),session,query,gallery,read});
}
