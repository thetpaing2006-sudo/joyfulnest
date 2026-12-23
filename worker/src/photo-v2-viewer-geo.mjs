import {photoV2ArchiveGeoPoint} from './photo-v2-geo-receipt.mjs';
import {geoConfigured,requestGeoLocation} from './geo-client.mjs';
import {memoryIntelligenceEnabled,placeLookupEnabled} from './memory-metadata.js';
import {storagePolicy} from './storage-policy.js';
export async function viewerPlaceAllowed(env,session){
 try{return env?.PHOTO_V2_VIEWER_GEO_ENABLED==='true'&&['owner','family_admin','parent','child'].includes(session?.role)&&await memoryIntelligenceEnabled(env,session.family_id)&&await placeLookupEnabled(env,session.family_id)&&(await storagePolicy(env)).geoEnabled===1;}catch{return false;}
}
// Only invoked with checksum-verified archive bytes by metadata readback.
export async function resolveViewerPlace({env,session,bytes,recheck,geoFetcher}={}){
 try{
 if(env?.PHOTO_V2_VIEWER_GEO_ENABLED!=='true'||!geoConfigured(env)||!['owner','family_admin','parent','child'].includes(session?.role)||typeof geoFetcher!=='function'||typeof recheck!=='function')return null;
 const allowed=()=>viewerPlaceAllowed(env,session);
 if(!await allowed()||!await recheck())return null;
 const point=photoV2ArchiveGeoPoint(bytes);if(!point)return null;
 if(!await allowed()||!await recheck())return null;
 const result=await requestGeoLocation(env,point.latitude,point.longitude,geoFetcher);
 if(!await allowed()||!await recheck())return null;
 return result.status==='resolved'&&result.place?.source==='joyfulnest_geo'?result.place.name:null;
 }catch{return null;}
}
