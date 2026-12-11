import {storagePolicy} from "./storage-policy.js";
import { isAppearanceAdmin } from "./platform-appearance.js";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const prefix=(kind,family)=>"memory_metadata:"+kind+":"+family+":";
const featureKey=family=>"feature:memory_intelligence:"+family;
const geoKey=family=>"feature:memory_place_lookup:"+family;
const GEO_LIMIT=500;
export async function placeLookupEnabled(env,family){return Boolean(placeLookupConfigured(env)&&await getSetting(env,family,geoKey(family))===true)}
export function placeLookupConfigured(env){return Boolean(String(env.GEOAPIFY_API_KEY||"").trim())}
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export const cleanLocation=v=>typeof v==="string"?v.trim().slice(0,250):"";
export function cleanPlaceArea(parts){
 const result=[];const keys=[];
 for(const value of parts){const part=cleanLocation(value);if(!part)continue;const key=part.toLowerCase().replace(/\s+city$/i,"").trim();const i=keys.indexOf(key);if(i<0){keys.push(key);result.push(part)}else if(part.length<result[i].length)result[i]=part;}
 return cleanLocation(result.join(", "));
}
export function formatAutomaticPlace(result){
 // A nearby business or building is not proof the photograph was taken there.
 return cleanPlaceArea([result.suburb||result.district||result.borough||result.neighbourhood,result.city||result.town||result.village||result.county,result.state,result.country]);
}
export function publicMemoryLocation(data){
 if(data.locationHidden)return {photoLocation:"",locationArea:"",locationSource:null,locationHidden:true,latitude:null,longitude:null};
 const source=data.locationSource||null;
 const name=source==="geoapify"&&data.locationArea?cleanPlaceArea(String(data.locationArea).split(",")):cleanLocation(data.photoLocation);
 return {photoLocation:name,locationArea:"",locationSource:source,locationHidden:false,latitude:data.latitude??null,longitude:data.longitude??null};
}
export function setManualPhotoLocation(data,value){
 const name=cleanLocation(value);data.photoLocation=name;data.manualLocation=Boolean(name);delete data.locationArea;delete data.locationSource;return data;
}
export function validDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v||""))return false;const d=new Date(v+"T00:00:00Z");return !isNaN(d)&&d.toISOString().slice(0,10)===v}
export function validTime(v){return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(v||"")}
export function extractDriveMetadata(raw){
 const s=String(raw?.time||"").trim();
 const match=s.match(/^(\d{4})[:-](\d{2})[:-](\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/);
 const date=match?[match[1],match[2],match[3]].join("-"):"";
 const lat=raw?.location?.latitude,lon=raw?.location?.longitude;
 const gps=typeof lat==="number"&&typeof lon==="number"&&Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180?{latitude:lat,longitude:lon}:null;
 return {date:validDate(date)?date:null,time:validDate(date)&&validTime(match?.[4])?match[4]:null,gps};
}
async function getSetting(env,family,key){
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='family' AND family_id=?").bind(key,family).first();
 try{return JSON.parse(row?.value_json||"null")}catch{return null}
}
async function writeSetting(env,family,key,value){
 await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES (?,?,'family',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE scope='family' AND family_id=excluded.family_id").bind(key,JSON.stringify(value),family,new Date().toISOString()).run();
}
export async function memoryIntelligenceEnabled(env,family){
 const flag=await getSetting(env,family,featureKey(family));
 if(typeof flag==="boolean")return flag;
 const initial=await env.DB.prepare("SELECT family_id FROM audit_logs WHERE action='initial_owner_created' AND target_type='user' AND actor_user_id=target_id ORDER BY created_at ASC LIMIT 1").first();
 return Boolean(initial?.family_id&&initial.family_id===family);
}
export async function readMemoryMetadata(env,family,kind,id){return await getSetting(env,family,prefix(kind,family)+id)||{}}
export async function writeMemoryMetadata(env,family,kind,id,value){await writeSetting(env,family,prefix(kind,family)+id,value)}
export async function readMemoryMetadataMap(env,family,kind,ids){
 const result=new Map();const base=prefix(kind,family);
 for(let i=0;i<ids.length;i+=75){const chunk=ids.slice(i,i+75);const rows=await env.DB.prepare("SELECT key,value_json FROM app_settings WHERE family_id=? AND scope='family' AND key IN ("+chunk.map(()=>"?").join(",")+")").bind(family,...chunk.map(id=>base+id)).all();
 for(const row of rows.results||[]){try{result.set(row.key.slice(base.length),JSON.parse(row.value_json))}catch{}}}
 return result;
}
// Never send the image, user, family, date or caption to the provider.
async function requestPlace(env,lat,lon,fetcher=fetch){
 const key=String(env.GEOAPIFY_API_KEY||"").trim();
 if(!key)return {status:"key_missing"};
 if(!/^[a-zA-Z0-9_-]+$/.test(key))return {status:"key_invalid_format"};
 const day=new Date().toISOString().slice(0,10),now=new Date().toISOString();
 const policy=await storagePolicy(env);if(!policy.geoEnabled)return {status:"lookup_off"};
 const quota=await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES (?,'1','platform',NULL,?) ON CONFLICT(key) DO UPDATE SET value_json=CAST(CAST(value_json AS INTEGER)+1 AS TEXT),updated_at=excluded.updated_at WHERE scope='platform' AND family_id IS NULL AND CAST(value_json AS INTEGER)<?").bind("platform.geoapify.daily:"+day,now,policy.geoDay).run();
 if(!quota.meta?.changes)return {status:"daily_limit"};
 const url=new URL("https://api.geoapify.com/v1/geocode/reverse");
 url.search=new URLSearchParams({lat:String(lat),lon:String(lon),format:"json",lang:"en",apiKey:key}).toString();
 let response;try{const ac=new AbortController();const timer=setTimeout(()=>ac.abort(),7000);try{response=await fetcher(url.toString(),{signal:ac.signal,headers:{Accept:"application/json"}})}finally{clearTimeout(timer)}}catch{return {status:"network_error"}}
 if(!response.ok)return {status:response.status===401||response.status===403?"key_rejected":response.status===429?"provider_limit":response.status===400?"bad_request":"provider_error",httpStatus:response.status};
 let payload;try{payload=await response.json()}catch{return {status:"invalid_response"}}
 const result=payload?.results?.[0]||payload?.features?.[0]?.properties;if(!result)return {status:"no_match"};
 const name=formatAutomaticPlace(result);
 if(!name)return {status:"no_match"};
 return {status:"resolved",place:{name,area:"",source:"geoapify"}};
}
export async function resolvePhotoPlace(env,family,data,fetcher=fetch,report=()=>{}){
 if(!data||data.locationHidden){report("hidden");return false}
 if(data.photoLocation){report("already_named");return false}
 if(data.manualLocation&&data.photoLocation){report("manual");return false}
 if(!Number.isFinite(data.latitude)||!Number.isFinite(data.longitude)||Math.abs(data.latitude)>90||Math.abs(data.longitude)>180){report("no_gps");return false}
 if(!await memoryIntelligenceEnabled(env,family)){report("feature_off");return false}
 if(!placeLookupConfigured(env)){report("key_missing");return false}
 if(!await placeLookupEnabled(env,family)){report("lookup_off");return false}
 // Area-level labels only: reuse a roughly 100m grid, not each camera GPS point.
 const lat=data.latitude.toFixed(3),lon=data.longitude.toFixed(3);
 const cacheKey=prefix("place",family)+lat+":"+lon;
 let cached=await getSetting(env,family,cacheKey);
 if(cached?.noMatchUntil>Date.now()){report("no_match");return false;}
 if(!cached?.name){
  const result=await requestPlace(env,lat,lon,fetcher);
  if(!result.place){if(result.status==="no_match")await writeSetting(env,family,cacheKey,{noMatchUntil:Date.now()+86400000});report(result.status);return false}
  cached=result.place;await writeSetting(env,family,cacheKey,cached);
 }
 data.photoLocation=cached.area?cleanPlaceArea(String(cached.area).split(",")):cached.name;data.locationArea="";data.manualLocation=false;data.locationSource="geoapify";report("resolved");return true;
}
export async function importDriveMetadata(env,session,media,raw,{allowLocation=false,report=()=>{}}={}){
 const parsed=extractDriveMetadata(raw);const data=await readMemoryMetadata(env,session.family_id,"photo",media.id);
 let changed=false;let date=media.photo_date||null;
 if(parsed.date&&!date&&!data.manualDate){date=parsed.date;await env.DB.prepare("UPDATE family_media SET photo_date=? WHERE id=? AND family_id=? AND photo_date IS NULL").bind(date,media.id,session.family_id).run();changed=true}
 if(parsed.date===date&&parsed.time&&!data.photoTime&&!data.manualDate){data.photoTime=parsed.time;changed=true}
 if(allowLocation&&parsed.gps&&!data.manualLocation&&!data.locationHidden&&data.latitude==null&&data.longitude==null){
  Object.assign(data,parsed.gps);changed=true;
 }
 if(allowLocation)try{if(await resolvePhotoPlace(env,session.family_id,data,fetch,report))changed=true;}catch{report("lookup_error");}
 if(changed)await writeMemoryMetadata(env,session.family_id,"photo",media.id,data);
 return changed;
}
export async function getAdminMemoryAccess(request,env,session){
 if(!session)return reply({error:"Sign in first."},401);
 if(!await isAppearanceAdmin(env,session))return reply({error:"Global Admin only."},403);
 if(request.method==="GET"){
  const rows=await env.DB.prepare("SELECT id,name FROM families ORDER BY name COLLATE NOCASE").all();
  return reply({configured:placeLookupConfigured(env),families:await Promise.all((rows.results||[]).map(async f=>({...f,enabled:await memoryIntelligenceEnabled(env,f.id),placeLookup:await getSetting(env,f.id,geoKey(f.id))===true})))});
 }
 if(request.method!=="POST")return reply({error:"Method not allowed."},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 let body;try{body=await request.json()}catch{return reply({error:"Invalid JSON."},400)}
 if(body?.action==="test"){try{const result=await requestPlace(env,51.21710,6.77829);return reply({status:result.status,httpStatus:result.httpStatus||null,place:result.place?.name||null});}catch{return reply({status:"lookup_error"});}}
 if(typeof body?.familyId!=="string"||(typeof body?.enabled!=="boolean"&&typeof body?.placeLookup!=="boolean"))return reply({error:"Choose a family and access setting."},400);
 const f=await env.DB.prepare("SELECT id FROM families WHERE id=?").bind(body.familyId).first();
 if(!f)return reply({error:"Family not found."},404);
 const enabled=typeof body.enabled==="boolean"?body.enabled:await memoryIntelligenceEnabled(env,f.id);
 if(body.placeLookup===true&&(!enabled||!placeLookupConfigured(env)))return reply({error:"Enable Memory Intelligence and configure the Geoapify Worker secret first."},400);
 if(typeof body.enabled==="boolean")await writeSetting(env,f.id,featureKey(f.id),enabled);
 if(typeof body.placeLookup==="boolean")await writeSetting(env,f.id,geoKey(f.id),body.placeLookup);
 if(!enabled)await writeSetting(env,f.id,geoKey(f.id),false);
 const placeLookup=await getSetting(env,f.id,geoKey(f.id))===true;
 await env.DB.prepare("INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES (?,?,?,'memory_intelligence_access_updated','family',?,?,?)").bind(crypto.randomUUID(),f.id,session.user_id,f.id,JSON.stringify({enabled,placeLookup}),new Date().toISOString()).run();
 return reply({ok:true,enabled,placeLookup});
}
