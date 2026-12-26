import {geoConfigured,requestGeoLocation} from "./geo-client.mjs";
import {storagePolicy} from "./storage-policy.js";
import { isAppearanceAdmin } from "./platform-appearance.js";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const prefix=(kind,family)=>"memory_metadata:"+kind+":"+family+":";
const featureKey=family=>"feature:memory_intelligence:"+family;
const geoKey=family=>"feature:memory_place_lookup:"+family;
export async function placeLookupEnabled(env,family){return Boolean(placeLookupConfigured(env)&&await getSetting(env,family,geoKey(family))===true)}
export function placeLookupConfigured(env){return geoConfigured(env)}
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
const META_CACHE_TTL_MS=120000;
const metaCache=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
let cachedInitialOwnerFamilyId=null;
let initialOwnerFamilyInFlight=null;
async function getSetting(env,family,key){
 const useCache=inWorkersRuntime(),ck=family+":"+key,now=Date.now();
 if(useCache&&key.startsWith("feature:")){
  const hit=metaCache.get(ck);
  if(hit&&hit.until>now)return hit.value;
 }
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='family' AND family_id=?").bind(key,family).first();
 let val=null;
 try{val=JSON.parse(row?.value_json||"null")}catch{val=null}
 if(useCache&&key.startsWith("feature:"))metaCache.set(ck,{value:val,until:now+META_CACHE_TTL_MS});
 return val;
}
async function writeSetting(env,family,key,value){
 await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES (?,?,'family',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE scope='family' AND family_id=excluded.family_id").bind(key,JSON.stringify(value),family,new Date().toISOString()).run();
 metaCache.delete(family+":"+key);
}
export function invalidateMemoryMetadataCache(family,kind,id){
 if(!family)return;
 const target=kind&&id?family+":"+prefix(kind,family)+id:null;
 if(target){metaCache.delete(target);return;}
 const match=family+":"+prefix(kind||"",family);
 for(const k of metaCache.keys()){if(k.startsWith(match))metaCache.delete(k);}
}
export async function memoryIntelligenceEnabled(env,family){
 const flag=await getSetting(env,family,featureKey(family));
 if(typeof flag==="boolean")return flag;
 const useCache=inWorkersRuntime();
 if(useCache&&cachedInitialOwnerFamilyId)return cachedInitialOwnerFamilyId===family;
 if(useCache&&initialOwnerFamilyInFlight){const fid=await initialOwnerFamilyInFlight;return Boolean(fid&&fid===family);}
 const work=(async()=>{
  const initial=await env.DB.prepare("SELECT family_id FROM audit_logs WHERE action='initial_owner_created' AND target_type='user' AND actor_user_id=target_id ORDER BY created_at ASC LIMIT 1").first();
  const fid=initial?.family_id||null;
  if(useCache&&fid)cachedInitialOwnerFamilyId=fid;
  return fid;
 })().finally(()=>{if(useCache)initialOwnerFamilyInFlight=null;});
 if(useCache)initialOwnerFamilyInFlight=work;
 const ownerFamilyId=await work;
 return Boolean(ownerFamilyId&&ownerFamilyId===family);
}
export async function readMemoryMetadata(env,family,kind,id){return await getSetting(env,family,prefix(kind,family)+id)||{}}
export async function writeMemoryMetadata(env,family,kind,id,value){await writeSetting(env,family,prefix(kind,family)+id,value)}
export async function readMemoryMetadataMap(env,family,kind,ids){
 const result=new Map();const base=prefix(kind,family);
 const useCache=inWorkersRuntime(),now=Date.now(),missingSet=new Set();
 for(const id of ids){
  if(!id)continue;
  const ck=family+":"+base+id;
  if(useCache){
   const hit=metaCache.get(ck);
   if(hit&&hit.until>now){if(hit.value!==null)result.set(id,hit.value);continue;}
  }
  missingSet.add(id);
 }
 const missing=[...missingSet].sort();
 for(let i=0;i<missing.length;i+=75){
  const chunk=missing.slice(i,i+75);
  const rows=await env.DB.prepare("SELECT key,value_json FROM app_settings WHERE family_id=? AND scope='family' AND key IN ("+chunk.map(()=>"?").join(",")+")").bind(family,...chunk.map(id=>base+id)).all();
  const found=new Set();
  for(const row of rows.results||[]){
   const id=row.key.slice(base.length);
   found.add(id);
   try{
    const parsed=JSON.parse(row.value_json);
    result.set(id,parsed);
    if(useCache)metaCache.set(family+":"+row.key,{value:parsed,until:now+META_CACHE_TTL_MS});
   }catch{}
  }
  if(useCache){
   for(const id of chunk){if(!found.has(id))metaCache.set(family+":"+base+id,{value:null,until:now+META_CACHE_TTL_MS});}
   if(metaCache.size>2000){for(const [k,v] of metaCache){if(v.until<=now)metaCache.delete(k);}}
  }
 }
 return result;
}
// Preserve platform/family opt-in. Central Geo D1 owns cache and no legacy
// Geoapify request or per-family place cache is written by this path.
async function requestPlace(env,lat,lon,fetcher=fetch){
 const policy=await storagePolicy(env);if(!policy.geoEnabled)return {status:"lookup_off"};
 return requestGeoLocation(env,lat,lon,fetcher);
}
export async function resolvePhotoPlace(env,family,data,fetcher=fetch,report=()=>{}){
 if(!data||data.locationHidden){report("hidden");return false}
 if(data.manualLocation){report("manual");return false}
 if(data.photoLocation){report("already_named");return false}
 if(!Number.isFinite(data.latitude)||!Number.isFinite(data.longitude)||Math.abs(data.latitude)>90||Math.abs(data.longitude)>180){report("no_gps");return false}
 if(!await memoryIntelligenceEnabled(env,family)){report("feature_off");return false}
 if(!await placeLookupConfigured(env)){
  report(env.JN_GEO_SERVICE_URL&&env.JN_GEO_SERVICE_TOKEN?"key_invalid_format":"key_missing");return false
 }
 if(!await placeLookupEnabled(env,family)){report("lookup_off");return false}
 const result=await requestPlace(env,data.latitude,data.longitude,fetcher);
 if(!result.place){report(result.status);return false}
 data.photoLocation=result.place.name;data.locationArea="";data.manualLocation=false;data.locationSource=result.place.source;report("resolved");return true;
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
 if(body.placeLookup===true&&(!enabled||!placeLookupConfigured(env)))return reply({error:"Enable Memory Intelligence and configure the Joyfulnest Geo service first."},400);
 if(typeof body.enabled==="boolean")await writeSetting(env,f.id,featureKey(f.id),enabled);
 if(typeof body.placeLookup==="boolean")await writeSetting(env,f.id,geoKey(f.id),body.placeLookup);
 if(!enabled)await writeSetting(env,f.id,geoKey(f.id),false);
 const placeLookup=await getSetting(env,f.id,geoKey(f.id))===true;
 await env.DB.prepare("INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES (?,?,?,'memory_intelligence_access_updated','family',?,?,?)").bind(crypto.randomUUID(),f.id,session.user_id,f.id,JSON.stringify({enabled,placeLookup}),new Date().toISOString()).run();
 return reply({ok:true,enabled,placeLookup});
}
