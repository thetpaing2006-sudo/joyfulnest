import {storagePolicy} from "./storage-policy.js";
// Application request budget, not Google's weighted quota units.
const MIN=60000,DAY=86400000;
const inFlight=new Map();
export async function countKpis(env,keys,now=Date.now()){try{const day=Math.floor(now/DAY)*DAY;await env.DB.batch(keys.map(key=>env.DB.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,1) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+1").bind('kpi:'+key,day,DAY)));}catch{console.warn('Usage telemetry write failed');}}

export const driveLimits={familyMinute:120,globalMinute:1200,familyDay:2000,globalDay:100000};
export async function reserveDriveRequest(env,family,now=Date.now(),policy=null){
 const driveLimits=policy||await storagePolicy(env);
 const minute=Math.floor(now/MIN)*MIN,day=Math.floor(now/DAY)*DAY;
 const keys=[["global",minute,MIN,driveLimits.globalMinute],["family:"+family,minute,MIN,driveLimits.familyMinute],["global",day,DAY,driveLimits.globalDay],["family:"+family,day,DAY,driveLimits.familyDay]];
 const query="WITH budget(scope,bucket,period,cap) AS (VALUES (?,?,?,?),(?,?,?,?),(?,?,?,?),(?,?,?,?)) INSERT INTO drive_request_budget(scope,bucket,period,requests) SELECT scope,bucket,period,1 FROM budget WHERE (?=0 OR NOT EXISTS (SELECT 1 FROM budget b JOIN drive_request_budget d ON d.scope=b.scope AND d.bucket=b.bucket AND d.period=b.period WHERE d.requests>=b.cap)) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+1";
 const result=await env.DB.prepare(query).bind(...keys.flat(),driveLimits.driveEnforced).run();
 return Number(result.meta?.changes)===4;
}
export async function budgetedDriveFetch(env,family,url,options={},source="other"){
 const policy=await storagePolicy(env),{driveEnforced}=policy;
 const admitted=await reserveDriveRequest(env,family,Date.now(),policy).catch(e=>{if(driveEnforced)throw e;return true;});
 if(driveEnforced&&!admitted){
  await countKpis(env,["drive:blocked"]);
  return new Response(JSON.stringify({error:{message:"Family storage is busy. Please try again later."}}),{status:429,headers:{"Content-Type":"application/json","Retry-After":"60"}});
 }
 const u=new URL(url),method=(options.method||"GET").toUpperCase();
 const kind=method!=="GET"?"write":u.searchParams.get("alt")==="media"?"media":u.pathname.includes("/drive/v3")?"metadata":"thumbnail";
 const key=family+"|"+method+"|"+url+"|"+(new Headers(options.headers).get("Range")||"");
 const duplicate=method==="GET"&&inFlight.has(key);if(method==="GET")inFlight.set(key,(inFlight.get(key)||0)+1);
 const metrics=["drive:attempt","drive:kind:"+kind,"drive:source:"+source,"family:"+family];if(duplicate)metrics.push("drive:overlap");
 try{const response=await fetch(url,options);metrics.push(response.ok?"drive:success":"drive:error");if(response.status===429)metrics.push("drive:429");if(response.status===403)metrics.push("drive:403");return response;}
 catch(e){metrics.push("drive:error","drive:network");throw e;}
 finally{if(method==="GET"){const n=inFlight.get(key)-1;if(n)inFlight.set(key,n);else inFlight.delete(key);}await countKpis(env,metrics);}
}
export async function driveUsage(env,family,now=Date.now()){
 const day=Math.floor(now/DAY)*DAY;
 const row=await env.DB.prepare("SELECT requests FROM drive_request_budget WHERE scope=? AND bucket=? AND period=?").bind("family:"+family,day,DAY).first();
 return {requestsToday:Number(row?.requests||0),dailyLimit:(await storagePolicy(env)).familyDay};
}
export async function expireDriveBudget(env){
 
 const cutoff=Date.now()-2*DAY;
 // Use the existing bucket index; preserve monthly and any other budget periods.
 await env.DB.prepare("DELETE FROM drive_request_budget WHERE bucket<? AND bucket+period<? AND scope NOT LIKE 'kpi:%'").bind(cutoff,cutoff).run();
 await env.DB.prepare("DELETE FROM drive_request_budget WHERE scope LIKE 'kpi:%' AND bucket<?").bind(Date.now()-31*DAY).run();
}
