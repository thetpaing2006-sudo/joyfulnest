import {GEO_DATASET_VERSION} from './geo-client.mjs';
export async function readPersistentMetadata({enabled,session,query,gallery,read,placeAllowed=async()=>false}){
 if(!enabled)return read();
 if(!['owner','family_admin','parent','child'].includes(session?.role))return null;
 try{
 const row=await gallery.persistedMetadata(session,query);
 const geo=await placeAllowed();
 if(!row||(geo&&row.location_hidden===0&&row.place_source!=='manual'&&(!row.place_name||row.geo_dataset_version!==GEO_DATASET_VERSION))){
 const result=await read((proof,metadata)=>gallery.persistMetadata(session,query,proof,metadata),async(proof,place)=>!await placeAllowed()||await gallery.persistPlace(session,query,proof,place));
 if(result===null)return null;
 }
 const fresh=await gallery.persistedMetadata(session,query);
 if(!fresh)return null;
 const out={};
 if(typeof fresh.captured_at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(fresh.captured_at)){out.photoDate=fresh.captured_at.slice(0,10);out.photoTime=fresh.captured_at.slice(11);}
 for(const [k,v] of [['cameraMake',fresh.camera_make],['cameraModel',fresh.camera_model]])if(typeof v==='string'&&/^[\x20-\x7e]{1,120}$/.test(v))out[k]=v;
 if(Number.isInteger(fresh.iso)&&fresh.iso>0&&fresh.iso<=10000000)out.iso=fresh.iso;
 if(geo&&await placeAllowed()&&fresh.location_hidden===0&&(fresh.place_source==='manual'||(fresh.place_source==='automatic'&&fresh.geo_dataset_version===GEO_DATASET_VERSION))&&typeof fresh.place_name==='string'&&fresh.place_name.length<=250&&fresh.place_name.trim()===fresh.place_name&&!/[\u0000-\u001f\u007f]/.test(fresh.place_name))out.placeName=fresh.place_name;
 return out;
 }catch{return null;}
}
