import {isAppearanceAdmin} from "./platform-appearance.js";
const KEY="platform.storage.policy.v1";
export const defaults=Object.freeze({r2MB:8000,familyMB:500,thumbnailMB:1000,thumbnailHours:168,viewerHours:24,familyMinute:120,globalMinute:1200,familyDay:2000,globalDay:100000,geoDay:500,cacheWrites:1,geoEnabled:1,driveReserveMB:500,driveReservePercent:5,r2WriteMonth:100000,r2ReadMonth:500000});
const bounds={r2MB:[1,1000000],familyMB:[1,1000000],thumbnailMB:[1,1000000],thumbnailHours:[1,720],viewerHours:[1,720],familyMinute:[1,1500],globalMinute:[1,4000],familyDay:[1,100000],globalDay:[1,1000000],geoDay:[1,100000],cacheWrites:[0,1],geoEnabled:[0,1],driveReserveMB:[0,100000],driveReservePercent:[1,50],r2WriteMonth:[1,100000000],r2ReadMonth:[1,1000000000]};
export function validatePolicy(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid settings.");
 const out={};for(const [k,[min,max]] of Object.entries(bounds)){const v=input[k];if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid "+k);out[k]=v;}
 if(out.familyMB>out.r2MB||out.thumbnailMB>=out.r2MB||out.familyMinute>out.globalMinute||out.familyDay>out.globalDay||out.familyMinute>out.familyDay||out.globalMinute>out.globalDay)throw Error("Family and partition limits must fit within global limits.");
 return out;
}
export async function storagePolicy(env){
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL").bind(KEY).first();
 return row?validatePolicy({...defaults,...JSON.parse(row.value_json)}):{...defaults};
}
// UTC calendar-month counters, conservative attempted operations; no provider billing claims.
export function r2MonthBucket(now=Date.now()){const d=new Date(now);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);}
export async function reserveR2Operation(env,kind,policy){
 const bucket=r2MonthBucket(),cap=kind==="write"?policy.r2WriteMonth:policy.r2ReadMonth;
 const r=await env.DB.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,1) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+1 WHERE requests<?").bind("r2:"+kind,bucket,32*86400000,cap).run();
 return Number(r.meta?.changes)===1;
}
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function storageAdmin(request,env,session){
 if(!await isAppearanceAdmin(env,session))return reply({error:"Global Admin only."},403);
 if(request.method==="PUT"){
  if(request.headers.get("Origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
  let policy;try{const input=await request.json();if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid settings.");policy=validatePolicy({...await storagePolicy(env),...input});}catch(e){return reply({error:e.message},400);}
  await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES (?,?,'platform',NULL,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE scope='platform' AND family_id IS NULL").bind(KEY,JSON.stringify(policy),new Date().toISOString()).run();
  return reply({policy});
 }
 if(request.method!=="GET")return reply({error:"Method not allowed."},405);
 const policy=await storagePolicy(env),day=Math.floor(Date.now()/86400000)*86400000,date=new Date().toISOString().slice(0,10);
 const geo=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL").bind("platform.geoapify.daily:"+date).first();
 let cache=null,drive=null;const r2Operations={write:0,read:0};
 if(env.PHOTO_R2_PILOT==="true"){
  cache=await env.DB.prepare("SELECT COALESCE(SUM(bytes),0) AS bytes,COUNT(*) AS objects,SUM(CASE WHEN state!='ready' THEN bytes ELSE 0 END) AS reserved FROM photo_r2_pilot_objects").first();
  const ops=await env.DB.prepare("SELECT scope,requests FROM drive_request_budget WHERE scope IN ('r2:write','r2:read') AND bucket=? AND period=?").bind(r2MonthBucket(),32*86400000).all();
  for(const row of ops.results||[])r2Operations[row.scope.slice(3)]=Number(row.requests||0);
  drive=await env.DB.prepare("SELECT requests FROM drive_request_budget WHERE scope='global' AND bucket=? AND period=86400000").bind(day).first();
 }
 const activity=await env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN a.updated_at IS NULL THEN 1 ELSE 0 END),0) AS unknown,COALESCE(SUM(CASE WHEN a.updated_at<=? THEN 1 ELSE 0 END),0) AS inactive,COALESCE(SUM(CASE WHEN a.updated_at>? THEN 1 ELSE 0 END),0) AS active FROM families f LEFT JOIN app_settings a ON a.key='platform.storage.activity:'||f.id AND a.scope='platform' AND a.family_id IS NULL").bind(new Date(Date.now()-90*86400000).toISOString(),new Date(Date.now()-90*86400000).toISOString()).first();
 return reply({activity,policy,enabled:env.PHOTO_R2_PILOT==="true"&&!!env.PHOTOS,cache,r2Operations,driveRequests:Number(drive?.requests||0),geoRequests:Number(geo?.value_json||0)});
}
