import {isAppearanceAdmin} from "./platform-appearance.js";
const KEY="platform.storage.policy.v1";
export const defaults=Object.freeze({driveEnforced:0,r2MB:8000,familyMB:500,thumbnailMB:1000,thumbnailHours:720,viewerHours:168,familyMinute:300,globalMinute:2000,familyDay:20000,globalDay:500000,geoDay:500,cacheWrites:1,geoEnabled:1,driveReserveMB:500,driveReservePercent:5,r2WriteMonth:100000,r2ReadMonth:500000});
const bounds={driveEnforced:[0,1],r2MB:[1,1000000],familyMB:[1,1000000],thumbnailMB:[1,1000000],thumbnailHours:[1,720],viewerHours:[1,720],familyMinute:[1,1500],globalMinute:[1,4000],familyDay:[1,100000],globalDay:[1,1000000],geoDay:[1,100000],cacheWrites:[0,1],geoEnabled:[0,1],driveReserveMB:[0,100000],driveReservePercent:[1,50],r2WriteMonth:[1,100000000],r2ReadMonth:[1,1000000000]};
export function validatePolicy(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid settings.");
 const out={};for(const [k,[min,max]] of Object.entries(bounds)){const v=input[k];if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid "+k);out[k]=v;}
 if(out.familyMB>out.r2MB||out.thumbnailMB>=out.r2MB||out.familyMinute>out.globalMinute||out.familyDay>out.globalDay||out.familyMinute>out.familyDay||out.globalMinute>out.globalDay)throw Error("Family and partition limits must fit within global limits.");
 return out;
}
const POLICY_CACHE_TTL_MS=120000;
let cachedPolicy=null;
let cachedPolicyUntil=0;
let cachedPolicyInFlight=null;
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
export function parseStoragePolicyRow(row){
 if(!row)return {...defaults};
 const saved=JSON.parse(row.value_json);
 // Upgrade only the exact former default budget, preserving customized policies.
 if(saved.familyMinute===120&&saved.globalMinute===1200&&saved.familyDay===2000&&saved.globalDay===100000){Object.assign(saved,{familyMinute:300,globalMinute:2000,familyDay:20000,globalDay:500000});}
 return validatePolicy({...defaults,...saved});
}
export function invalidateStoragePolicyCache(){
 cachedPolicy=null;
 cachedPolicyUntil=0;
 cachedPolicyInFlight=null;
}
export async function storagePolicy(env){
 const useCache=inWorkersRuntime();
 if(useCache&&cachedPolicy&&cachedPolicyUntil>Date.now())return {...cachedPolicy};
 if(useCache&&cachedPolicyInFlight)return {...(await cachedPolicyInFlight)};
 const work=(async()=>{
  const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL").bind(KEY).first();
  const result=parseStoragePolicyRow(row);
  if(useCache){cachedPolicy={...result};cachedPolicyUntil=Date.now()+POLICY_CACHE_TTL_MS;}
  return result;
 })().finally(()=>{if(useCache)cachedPolicyInFlight=null;});
 if(useCache)cachedPolicyInFlight=work;
 return {...(await work)};
}
// UTC calendar-month counters, conservative attempted operations; no provider billing claims.
export function r2MonthBucket(now=Date.now()){const d=new Date(now);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);}
export async function reserveR2Operation(env,kind,policy){
 const bucket=r2MonthBucket(),cap=kind==="write"?policy.r2WriteMonth:policy.r2ReadMonth;
 const r=await env.DB.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,1) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+1 WHERE requests<?").bind("r2:"+kind,bucket,32*86400000,cap).run();
 return Number(r.meta?.changes)===1;
}
// Read-only provider analytics, independent of application counters. Never expose the token.
let providerCache=null,providerInFlight=null;
async function providerMetrics(env){
 if(!env.CF_ANALYTICS_TOKEN||!env.CF_ANALYTICS_ACCOUNT_ID)return {status:"not_configured"};
 const now=Date.now(),start=new Date(Math.floor(now/86400000)*86400000).toISOString(),end=new Date(now).toISOString();
 if(providerCache?.start===start&&now-providerCache.at<300000)return providerCache.data;
 if(providerInFlight)return providerInFlight;
 const query=async(dataset,fields)=>{
  const body={query:`query Usage($account:String!,$start:Time!,$end:Time!){viewer{accounts(filter:{accountTag:$account}){${dataset}(limit:1,filter:{datetime_geq:$start,datetime_leq:$end}){${fields}}}}}`,variables:{account:env.CF_ANALYTICS_ACCOUNT_ID,start,end}};
  try{const response=await fetch("https://api.cloudflare.com/client/v4/graphql",{method:"POST",headers:{Authorization:"Bearer "+env.CF_ANALYTICS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   const value=await response.json();if(!response.ok||value.errors?.length)return {status:"unavailable"};
   const account=value.data?.viewer?.accounts?.[0];if(!account||!Array.isArray(account[dataset]))return {status:"unavailable"};
   const row=account[dataset][0];return row?{status:"ok",sum:row.sum||{},quantiles:row.quantiles||{}}:{status:"no_data"};
  }catch{return {status:"unavailable"};}
 };
 providerInFlight=(async()=>{
  const [workers,d1]=await Promise.all([query("workersInvocationsAdaptive","sum{requests errors} quantiles{cpuTimeP50 cpuTimeP99}"),query("d1AnalyticsAdaptiveGroups","sum{rowsRead rowsWritten}")]);
  const metric=(v)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
  const data={status:workers.status==="ok"||d1.status==="ok"?"connected":"unavailable",asOf:end,windowStart:start,scope:"account",workers:{status:workers.status,requests:metric(workers.sum?.requests),errors:metric(workers.sum?.errors),cpuP50:metric(workers.quantiles?.cpuTimeP50),cpuP99:metric(workers.quantiles?.cpuTimeP99)},d1:{status:d1.status,rowsRead:metric(d1.sum?.rowsRead),rowsWritten:metric(d1.sum?.rowsWritten)}};
  providerCache={start,at:Date.now(),data};return data;
 })();try{return await providerInFlight;}finally{providerInFlight=null;}
}
// Provider history is fetched on admin demand, not by a recurring job.
let historyCache=null;
async function providerHistory(env){
 if(!env.CF_ANALYTICS_TOKEN||!env.CF_ANALYTICS_ACCOUNT_ID)return {status:"not_configured",days:[]};
 const now=Date.now(),end=new Date(Math.floor(now/86400000)*86400000).toISOString(),start=new Date(Date.parse(end)-30*86400000).toISOString();
 if(historyCache?.end===end&&now-historyCache.at<900000)return historyCache.data;
 const query=async(dataset,fields)=>{
  try{
   const body={query:`query History($account:String!,$start:Time!,$end:Time!){viewer{accounts(filter:{accountTag:$account}){${dataset}(limit:31,filter:{datetime_geq:$start,datetime_lt:$end},orderBy:[date_ASC]){dimensions{date} sum{${fields}}}}}}`,variables:{account:env.CF_ANALYTICS_ACCOUNT_ID,start,end}};
   const response=await fetch("https://api.cloudflare.com/client/v4/graphql",{method:"POST",headers:{Authorization:"Bearer "+env.CF_ANALYTICS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
   const data=await response.json(),rows=data.data?.viewer?.accounts?.[0]?.[dataset];
   return response.ok&&!data.errors?.length&&Array.isArray(rows)?rows:null;
  }catch{return null;}
 };
 const [w,d]=await Promise.all([query("workersInvocationsAdaptive","requests errors"),query("d1AnalyticsAdaptiveGroups","rowsRead rowsWritten")]);
 const metric=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
 const days=Array.from({length:30},(_,i)=>{const date=new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),a=w?.find(x=>x.dimensions?.date===date),b=d?.find(x=>x.dimensions?.date===date);return {date,requests:metric(a?.sum?.requests),errors:metric(a?.sum?.errors),rowsRead:metric(b?.sum?.rowsRead),rowsWritten:metric(b?.sum?.rowsWritten)};});
 const data={status:w&&d?"connected":w||d?"partial":"unavailable",days};historyCache={end,at:now,data};return data;
}
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
export async function storageAdmin(request,env,session){
 if(!await isAppearanceAdmin(env,session))return reply({error:"Global Admin only."},403);
 if(request.method==="PUT"){
  if(request.headers.get("Origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
  let policy;try{const input=await request.json();if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Invalid settings.");policy=validatePolicy({...await storagePolicy(env),...input});}catch(e){return reply({error:e.message},400);}
  await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES (?,?,'platform',NULL,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at WHERE scope='platform' AND family_id IS NULL").bind(KEY,JSON.stringify(policy),new Date().toISOString()).run();
  invalidateStoragePolicyCache();
  return reply({policy});
 }
 if(request.method!=="GET")return reply({error:"Method not allowed."},405);
 if(new URL(request.url).searchParams.get("history")==="1")return reply(await providerHistory(env));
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
 const samples=await env.DB.prepare("SELECT scope,requests FROM drive_request_budget WHERE scope IN ('cache-sample:hit','cache-sample:miss') AND bucket=? AND period=86400000").bind(day).all();
 const cacheSamples={hit:0,miss:0};for(const row of samples.results||[])cacheSamples[row.scope.endsWith(":hit")?"hit":"miss"]=Number(row.requests||0);
 const kpiRows=(await env.DB.prepare("SELECT scope,bucket,requests FROM drive_request_budget WHERE scope LIKE 'kpi:%' AND period=86400000 AND bucket>=? ORDER BY bucket DESC").bind(day-29*86400000).all()).results||[];
 const kpiDays={};for(const row of kpiRows){const date=new Date(row.bucket).toISOString().slice(0,10);const d=kpiDays[date]??={};const key=row.scope.slice(4);if(key.startsWith('family:')){d.driveActiveFamilies=(d.driveActiveFamilies||0)+1;continue;}d[key]=(d[key]||0)+Number(row.requests||0);}
 restoreObservedDriveKpis(kpiDays);
 const minute=Math.floor(Date.now()/60000)*60000;
 const estimated=await env.DB.prepare("SELECT MAX(requests) AS peak, MAX(CASE WHEN bucket=? THEN requests END) AS current, COUNT(*) AS observedMinutes FROM drive_request_budget WHERE scope='kpi:drive:estimated-units' AND period=60000 AND bucket>=?").bind(minute,minute-7*86400000).first();
 const googleHealth={estimatedUnitsCurrentMinute:estimated?.current??null,estimatedUnitsPeak7d:estimated?.peak??null,observedMinutes:Number(estimated?.observedMinutes||0),asOf:new Date().toISOString()};
 return reply({googleHealth,kpiDays,cacheSamples,provider:await providerMetrics(env),activity,policy,enabled:env.PHOTO_R2_PILOT==="true"&&!!env.PHOTOS,cache,r2Operations,driveRequests:Number(drive?.requests||0),geoRequests:Number(geo?.value_json||0)});
}


// Preserve the public KPI contract without redundant D1 writes.
export function restoreObservedDriveKpis(days){
 for(const day of Object.values(days)){
  const classified=Number(day["drive:classified"]||0);
  const unclassified=Number(day["drive:unclassified"]||0);
  const observed=Number(day["drive:observed-v2"]||0);
  const derived=classified+unclassified;
  if(observed>0||derived>0){
   day["drive:observed-v2"]=Math.max(observed,derived);
  }
 }
 return days;
}
