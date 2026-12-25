import {storagePolicy} from "./storage-policy.js";
import {invalidateDriveToken} from "./drive-token.js";
// Application request budget, not Google's weighted quota units.
const MIN=60000,DAY=86400000;
const inFlight=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object";
const kpiBuffer={counts:new Map(),activeFamilies:new Set(),units:new Map(),pending:0,flushedAt:0};
const budgetBuffer={counts:new Map(),pending:0,flushedAt:0};
const KPI_FLUSH_COUNT=25,KPI_FLUSH_MS=60000;
async function flushKpiBuffer(env,force=false,now=Date.now()){
 if(!kpiBuffer.pending)return;
 if(!force&&kpiBuffer.pending<KPI_FLUSH_COUNT&&now-kpiBuffer.flushedAt<KPI_FLUSH_MS)return;
 const counts=new Map(kpiBuffer.counts),families=new Set(kpiBuffer.activeFamilies),units=new Map(kpiBuffer.units);
 kpiBuffer.counts.clear();kpiBuffer.activeFamilies.clear();kpiBuffer.units.clear();kpiBuffer.pending=0;kpiBuffer.flushedAt=now;
 try{
  const sql="INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,?) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+excluded.requests";
  const activeFamilySql="INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,1) ON CONFLICT(scope,bucket,period) DO NOTHING";
  const rows=[];
  for(const [k,count] of counts){const [scope,bucket]=k.split("\0");rows.push(env.DB.prepare(sql).bind(scope,Number(bucket),DAY,count));}
  for(const k of families){const [scope,bucket]=k.split("\0");rows.push(env.DB.prepare(activeFamilySql).bind(scope,Number(bucket),DAY));}
  for(const [k,sum] of units){const [scope,bucket]=k.split("\0");rows.push(env.DB.prepare(sql).bind(scope,Number(bucket),MIN,sum));}
  if(rows.length)await env.DB.batch(rows);
 }catch{console.warn('Usage telemetry write failed');}
}
export async function countKpis(env,keys,now=Date.now(),units=null){try{
 const day=Math.floor(now/DAY)*DAY;
 if(inWorkersRuntime()){
  for(const key of keys){
   const scope='kpi:'+key;
   if(scope.startsWith('kpi:family:'))kpiBuffer.activeFamilies.add(scope+"\0"+day);
   else{const bk=scope+"\0"+day;kpiBuffer.counts.set(bk,(kpiBuffer.counts.get(bk)||0)+1);}
  }
  if(units!==null){const uk='kpi:drive:estimated-units'+"\0"+(Math.floor(now/MIN)*MIN);kpiBuffer.units.set(uk,(kpiBuffer.units.get(uk)||0)+units);}
  kpiBuffer.pending++;
  await flushKpiBuffer(env,false,now);
  return;
 }
 const sql="INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,?) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+excluded.requests";
 // Aggregate identical counters before durable D1 writes.
 const increments=new Map();
 for(const key of keys){
  const scope='kpi:'+key;
  increments.set(scope,(increments.get(scope)||0)+1);
 }
 // Active-family KPIs represent daily membership, not volume.
 const activeFamilySql="INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,1) ON CONFLICT(scope,bucket,period) DO NOTHING";
 const rows=Array.from(increments,([scope,count])=>
  scope.startsWith('kpi:family:')
   ?env.DB.prepare(activeFamilySql).bind(scope,day,DAY)
   :env.DB.prepare(sql).bind(scope,day,DAY,count));
 if(units!==null)rows.push(env.DB.prepare(sql).bind('kpi:drive:estimated-units',Math.floor(now/MIN)*MIN,MIN,units));
 await env.DB.batch(rows);
 }catch{console.warn('Usage telemetry write failed');}}
 // Only classify documented methods; exclude resumable chunks and CDN thumbnails.
export function estimatedDriveUnits(u,method){
 if(u.hostname!=="www.googleapis.com"||u.searchParams.has("upload_id"))return null;
 const p=u.pathname;
 if(method==="GET"&&p==="/drive/v3/about")return 5;
 if(method==="GET"&&p==="/drive/v3/files")return 100;
 if(method==="GET"&&/^\/drive\/v3\/files\/[^/]+$/.test(p))return u.searchParams.get("alt")==="media"?200:5;
 if(method==="POST"&&["/drive/v3/files","/upload/drive/v3/files"].includes(p))return 50;
 if(["DELETE","PATCH","PUT"].includes(method)&&/^\/drive\/v3\/files\/[^/]+$/.test(p))return 50;
 return null;
}
export async function retryableDriveResponse(response){
 if(response.status===429||[500,502,503,504].includes(response.status))return true;
 if(response.status!==403)return false;
 try{const data=await response.clone().json();return data?.error?.errors?.some(e=>["rateLimitExceeded","userRateLimitExceeded"].includes(e.reason))===true;}catch{return false;}
}
export function retryWait(response,attempt,now=Date.now(),random=Math.random){
 const header=response?.headers.get("Retry-After");
 if(header){const seconds=Number(header);const delay=Number.isFinite(seconds)?seconds*1000:Date.parse(header)-now;if(Number.isFinite(delay)&&delay>0)return delay>3000?null:delay;}
 return 1000*2**attempt+Math.floor(random()*500);
}


export const driveLimits={familyMinute:120,globalMinute:1200,familyDay:2000,globalDay:100000};
export async function reserveDriveRequest(env,family,now=Date.now(),policy=null){
 const driveLimits=policy||await storagePolicy(env);
 const minute=Math.floor(now/MIN)*MIN,day=Math.floor(now/DAY)*DAY;
 // In advisory (unenforced) mode on Workers runtime, coalesce telemetry budget rows to prevent per-thumbnail D1 write storms.
 if(inWorkersRuntime()&&!driveLimits.driveEnforced){
  for(const [scope,bucket,period] of [["global",minute,MIN],["family:"+family,minute,MIN],["global",day,DAY],["family:"+family,day,DAY]]){
   const bk=scope+"\0"+bucket+"\0"+period;
   budgetBuffer.counts.set(bk,(budgetBuffer.counts.get(bk)||0)+1);
  }
  budgetBuffer.pending++;
  if(budgetBuffer.pending>=KPI_FLUSH_COUNT||now-budgetBuffer.flushedAt>=KPI_FLUSH_MS){
   const snapshot=new Map(budgetBuffer.counts);
   budgetBuffer.counts.clear();budgetBuffer.pending=0;budgetBuffer.flushedAt=now;
   const sql="INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES(?,?,?,?) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+excluded.requests";
   const rows=Array.from(snapshot,([k,n])=>{const [scope,bucket,period]=k.split("\0");return env.DB.prepare(sql).bind(scope,Number(bucket),Number(period),n);});
   if(rows.length)await env.DB.batch(rows).catch(()=>{});
  }
  return true;
 }
 const keys=[["global",minute,MIN,driveLimits.globalMinute],["family:"+family,minute,MIN,driveLimits.familyMinute],["global",day,DAY,driveLimits.globalDay],["family:"+family,day,DAY,driveLimits.familyDay]];
 const query="WITH budget(scope,bucket,period,cap) AS (VALUES (?,?,?,?),(?,?,?,?),(?,?,?,?),(?,?,?,?)) INSERT INTO drive_request_budget(scope,bucket,period,requests) SELECT scope,bucket,period,1 FROM budget WHERE (?=0 OR NOT EXISTS (SELECT 1 FROM budget b JOIN drive_request_budget d ON d.scope=b.scope AND d.bucket=b.bucket AND d.period=b.period WHERE d.requests>=b.cap)) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+1";
 const result=await env.DB.prepare(query).bind(...keys.flat(),driveLimits.driveEnforced).run();
 return Number(result.meta?.changes)===4;
}
export async function budgetedDriveFetch(env,family,url,options={},source="other",runtime={}){
 const policy=await storagePolicy(env),{driveEnforced}=policy;
 const u=new URL(url),method=(options.method||"GET").toUpperCase();
 const kind=method!=="GET"?"write":u.searchParams.get("alt")==="media"?"media":u.pathname.includes("/drive/v3")?"metadata":"thumbnail";
 const key=family+"|"+method+"|"+url+"|"+(new Headers(options.headers).get("Range")||"");
 const duplicate=method==="GET"&&inFlight.has(key);if(method==="GET")inFlight.set(key,(inFlight.get(key)||0)+1);
 const readOnly=method==="GET"&&!options.signal;
 const fetcher=runtime.fetcher||fetch,sleep=runtime.sleep||((ms)=>new Promise(resolve=>setTimeout(resolve,ms)));
 try{
  for(let attempt=0;;attempt++){
   const start=Date.now();
   const admitted=await reserveDriveRequest(env,family,start,policy).catch(e=>{if(driveEnforced)throw e;return true;});
   if(driveEnforced&&!admitted){
    await countKpis(env,["drive:blocked"]);
    return new Response(JSON.stringify({error:{message:"Family storage is busy. Please try again later."}}),{status:429,headers:{"Content-Type":"application/json","Retry-After":"60"}});
   }
   const units=estimatedDriveUnits(u,method),metrics=["drive:attempt","drive:kind:"+kind,"drive:source:"+source,"family:"+family,units===null?"drive:unclassified":"drive:classified"];
   if(duplicate&&attempt===0)metrics.push("drive:overlap");if(attempt>0)metrics.push("drive:retry");
   let response,error,retry=false;
   const fetchStart=Date.now();
   try{response=await fetcher(url,options);
    metrics.push(response.ok?"drive:success":response.status===308&&kind==="write"?"drive:resume":"drive:error");
    if(response.status===401)invalidateDriveToken(env,new Headers(options.headers).get("Authorization"));
    if([401,403,429].includes(response.status))metrics.push("drive:"+response.status);
    if(response.status>=500)metrics.push("drive:5xx");
    if(readOnly&&attempt<2)retry=await retryableDriveResponse(response);
   }catch(e){error=e;metrics.push("drive:error","drive:network");retry=readOnly&&attempt<2;}
   const elapsed=Date.now()-fetchStart;metrics.push("drive:latency:"+(elapsed<250?"lt250":elapsed<1000?"lt1000":elapsed<3000?"lt3000":"gte3000"));
   const delay=retry?retryWait(response,attempt):null;
   if(attempt>0&&response?.ok)metrics.push("drive:retry-recovered");
   await countKpis(env,metrics,start,units);
   if(delay!==null){if(response?.body)void response.body.cancel().catch(()=>{});await sleep(delay);continue;}
   if(error)throw error;return response;
  }
 }finally{if(method==="GET"){const n=inFlight.get(key)-1;if(n)inFlight.set(key,n);else inFlight.delete(key);}}
}
export async function driveUsage(env,family,now=Date.now()){
 const day=Math.floor(now/DAY)*DAY;
 const row=await env.DB.prepare("SELECT requests FROM drive_request_budget WHERE scope=? AND bucket=? AND period=?").bind("family:"+family,day,DAY).first();
 return {requestsToday:Number(row?.requests||0),dailyLimit:(await storagePolicy(env)).familyDay};
}
export async function expireDriveBudget(env){
 
 const cutoff=Date.now()-2*DAY;
 await env.DB.prepare("DELETE FROM drive_request_budget WHERE scope='kpi:drive:estimated-units' AND bucket<?").bind(Date.now()-7*DAY).run();
 // Use the existing bucket index; preserve monthly and any other budget periods.
 await env.DB.prepare("DELETE FROM drive_request_budget WHERE bucket<? AND bucket+period<? AND scope NOT LIKE 'kpi:%'").bind(cutoff,cutoff).run();
 await env.DB.prepare("DELETE FROM drive_request_budget WHERE scope LIKE 'kpi:%' AND bucket<?").bind(Date.now()-31*DAY).run();
}
