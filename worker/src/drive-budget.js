import {storagePolicy} from "./storage-policy.js";
// Application request budget, not Google's weighted quota units.
const MIN=60000,DAY=86400000;
export const driveLimits={familyMinute:120,globalMinute:1200,familyDay:2000,globalDay:100000};
export async function reserveDriveRequest(env,family,now=Date.now()){
 const driveLimits=await storagePolicy(env);
 const minute=Math.floor(now/MIN)*MIN,day=Math.floor(now/DAY)*DAY;
 const keys=[["global",minute,MIN,driveLimits.globalMinute],["family:"+family,minute,MIN,driveLimits.familyMinute],["global",day,DAY,driveLimits.globalDay],["family:"+family,day,DAY,driveLimits.familyDay]];
 const query="WITH budget(scope,bucket,period,cap) AS (VALUES (?,?,?,?),(?,?,?,?),(?,?,?,?),(?,?,?,?)) INSERT INTO drive_request_budget(scope,bucket,period,requests) SELECT scope,bucket,period,1 FROM budget WHERE NOT EXISTS (SELECT 1 FROM budget b JOIN drive_request_budget d ON d.scope=b.scope AND d.bucket=b.bucket AND d.period=b.period WHERE d.requests>=b.cap) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+1";
 const result=await env.DB.prepare(query).bind(...keys.flat()).run();
 return Number(result.meta?.changes)===4;
}
export async function budgetedDriveFetch(env,family,url,options={}){
 if(env.PHOTO_R2_PILOT==="true"&&!await reserveDriveRequest(env,family)){
  return new Response(JSON.stringify({error:{message:"Family storage is busy. Please try again later."}}),{status:429,headers:{"Content-Type":"application/json","Retry-After":"60"}});
 }
 return fetch(url,options);
}
export async function driveUsage(env,family,now=Date.now()){
 const day=Math.floor(now/DAY)*DAY;
 const row=await env.DB.prepare("SELECT requests FROM drive_request_budget WHERE scope=? AND bucket=? AND period=?").bind("family:"+family,day,DAY).first();
 return {requestsToday:Number(row?.requests||0),dailyLimit:(await storagePolicy(env)).familyDay};
}
export async function expireDriveBudget(env){
 if(env.PHOTO_R2_PILOT!=="true")return;
 const cutoff=Date.now()-2*DAY;
 // Use the existing bucket index; preserve monthly and any other budget periods.
 await env.DB.prepare("DELETE FROM drive_request_budget WHERE bucket<? AND bucket+period<?").bind(cutoff,cutoff).run();
}
