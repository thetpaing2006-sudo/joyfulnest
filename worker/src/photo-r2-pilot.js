import {storagePolicy,reserveR2Operation,r2MonthBucket} from "./storage-policy.js";
import {countKpis} from './drive-budget.js';
// Private, Drive-backed, byte-bounded cache. Never stores the only copy.
const MAX=2*1024*1024, DAY=86400000, CACHE_LEASE=2*3600000, EDGE_TTL_SEC=300;
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object";
const r2EdgeKey=key=>new Request("https://joyfulnest.internal/__jn_r2_edge/"+encodeURIComponent(key));
const r2ReadBuffer={reads:0,hits:0,misses:0,flushedAt:0,bucket:0,knownTotal:0};
const recentRenewals=new Map();
const RENEW_COOLDOWN_MS=6*3600000;
async function flushR2ReadCounters(env,cap,force=false){
 const now=Date.now(),bucket=r2MonthBucket(now);
 if(r2ReadBuffer.bucket!==bucket){r2ReadBuffer.bucket=bucket;r2ReadBuffer.reads=0;r2ReadBuffer.hits=0;r2ReadBuffer.misses=0;r2ReadBuffer.knownTotal=0;}
 if(!force&&r2ReadBuffer.reads<50&&(r2ReadBuffer.hits+r2ReadBuffer.misses)<50&&now-r2ReadBuffer.flushedAt<60000)return true;
 const reads=r2ReadBuffer.reads,hits=r2ReadBuffer.hits,misses=r2ReadBuffer.misses;
 if(!reads&&!hits&&!misses)return true;
 r2ReadBuffer.reads=0;r2ReadBuffer.hits=0;r2ReadBuffer.misses=0;r2ReadBuffer.flushedAt=now;
 const day=Math.floor(now/DAY)*DAY;
 const stmts=[];
 if(reads>0)stmts.push(env.DB.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES('r2:read',?,?,?) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+excluded.requests WHERE requests+excluded.requests<=?").bind(bucket,32*DAY,reads,cap));
 if(hits>0)stmts.push(env.DB.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES('kpi:r2:hit',?,?,?) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+excluded.requests").bind(day,DAY,hits));
 if(misses>0)stmts.push(env.DB.prepare("INSERT INTO drive_request_budget(scope,bucket,period,requests) VALUES('kpi:r2:miss',?,?,?) ON CONFLICT(scope,bucket,period) DO UPDATE SET requests=requests+excluded.requests").bind(day,DAY,misses));
 try{
  const res=await env.DB.batch(stmts);
  if(reads>0){
   r2ReadBuffer.knownTotal+=reads;
   if(Number(res?.[0]?.meta?.changes)!==1)return false;
  }
 }catch{}
 return true;
}
export const enabled=env=>!!env.PHOTOS&&env.PHOTO_R2_PILOT==="true";
export function photoKey(family,id,kind,driveId){return ["families",family,id,kind,driveId].map(encodeURIComponent).join("/");}
// Exact counters replaced the redundant 1-in-16 sample writes; coalesce in Workers runtime to avoid per-thumbnail D1 write storms.
async function sampleLookup(env,hit,cap=500000){
 if(inWorkersRuntime()){
  if(hit)r2ReadBuffer.hits++;else r2ReadBuffer.misses++;
  await flushR2ReadCounters(env,cap);
  return;
 }
 await countKpis(env,[hit?'r2:hit':'r2:miss']);
}
export async function readPhoto(env,family,id,kind,driveId){
 if(!enabled(env)||!driveId||!["thumbnail","viewer"].includes(kind))return null;
 const key=photoKey(family,id,kind,driveId);
 const useEdge=inWorkersRuntime();
 if(useEdge){
  try{
   const hit=await caches.default.match(r2EdgeKey(key));
   if(hit){
    const exp=Number(hit.headers.get("X-JN-R2-Exp")||0);
    if(exp>Date.now()){
     return new Response(hit.body,{headers:{"Content-Type":hit.headers.get("Content-Type")||"image/jpeg","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
    }
    void hit.body?.cancel?.().catch(()=>{});
    await caches.default.delete(r2EdgeKey(key)).catch(()=>{});
   }
  }catch{}
 }
 const row=await env.DB.prepare("SELECT object_key,expires_at FROM photo_r2_pilot_objects WHERE object_key=? AND state='ready' AND expires_at>?").bind(key,Date.now()).first();
 if(!row){await sampleLookup(env,false);return null;}
 const policy=await storagePolicy(env);
 if(useEdge){
  if(r2ReadBuffer.knownTotal+r2ReadBuffer.reads+1>policy.r2ReadMonth){await sampleLookup(env,false,policy.r2ReadMonth);return null;}
  r2ReadBuffer.reads++;
  if(!await flushR2ReadCounters(env,policy.r2ReadMonth)){await sampleLookup(env,false,policy.r2ReadMonth);return null;}
 }else{
  if(!await reserveR2Operation(env,"read",policy)){await sampleLookup(env,false);return null;}
 }
 const obj=await env.PHOTOS.get(key);await sampleLookup(env,!!obj,policy.r2ReadMonth);if(!obj)return null;
 const ttl=(kind==="thumbnail"?policy.thumbnailHours:policy.viewerHours)*3600000;
 const nowMs=Date.now();
 if(row.expires_at-nowMs<ttl/4&&(!useEdge||nowMs-(recentRenewals.get(key)||0)>=RENEW_COOLDOWN_MS)){
  if(recentRenewals.size>=1000)recentRenewals.delete(recentRenewals.keys().next().value);
  recentRenewals.set(key,nowMs);
  await env.DB.prepare("UPDATE photo_r2_pilot_objects SET expires_at=? WHERE object_key=? AND state='ready' AND expires_at>?").bind(nowMs+ttl,key,nowMs).run().catch(()=>{recentRenewals.delete(key);});
 }
 const contentType=obj.httpMetadata?.contentType||"image/jpeg";
 const response=new Response(obj.body,{headers:{"Content-Type":contentType,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
 if(useEdge){
  try{
   const edgeExp=Math.min(row.expires_at,Date.now()+EDGE_TTL_SEC*1000);
   const edgeSec=Math.max(1,Math.floor((edgeExp-Date.now())/1000));
   await caches.default.put(r2EdgeKey(key),new Response(response.clone().body,{headers:{"Content-Type":contentType,"Cache-Control":"public, max-age="+edgeSec,"X-JN-R2-Exp":String(edgeExp)}}));
  }catch{}
 }
 return response;
}
export async function savePhoto(env,family,id,kind,file,driveId){
 if(!enabled(env)||!driveId||!file||!["thumbnail","viewer"].includes(kind)||!["image/jpeg","image/webp"].includes(file.type)||file.size>MAX||!file.size)return false;
 const policy=await storagePolicy(env);if(!policy.cacheWrites)return false;
 const key=photoKey(family,id,kind,driveId),now=Date.now(),familyCap=policy.familyMB*1000000,kindCap=(kind==="thumbnail"?policy.thumbnailMB:policy.r2MB-policy.thumbnailMB)*1000000;
 const lease=now+CACHE_LEASE,readyExpiry=now+(kind==="thumbnail"?policy.thumbnailHours:policy.viewerHours)*3600000;
 const admit=()=>env.DB.prepare("INSERT INTO photo_r2_pilot_objects(object_key,family_id,media_id,kind,bytes,drive_file_id,state,expires_at) SELECT ?,?,?,?,?,?,'pending',? WHERE NOT EXISTS (SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?) AND (SELECT COALESCE(SUM(bytes),0)+?<=? AND COALESCE(SUM(CASE WHEN family_id=? THEN bytes ELSE 0 END),0)+?<=? AND COALESCE(SUM(CASE WHEN kind=? THEN bytes ELSE 0 END),0)+?<=? FROM photo_r2_pilot_objects) ON CONFLICT(object_key) DO NOTHING").bind(key,family,id,kind,file.size,driveId,lease,family,file.size,policy.r2MB*1000000,family,file.size,familyCap,kind,file.size,kindCap).run();
 let reserve=await admit();
 if(!reserve.meta?.changes){
  if(file.size>familyCap||file.size>kindCap||await env.DB.prepare("SELECT family_id FROM photo_r2_pilot_archives WHERE family_id=?").bind(family).first())return false;
  const exists=await env.DB.prepare("SELECT object_key,state,expires_at FROM photo_r2_pilot_objects WHERE object_key=?").bind(key).first();if(exists){if(exists.state!=="ready"||exists.expires_at>now||!await release(env,exists,false,{mode:"expired"}))return false;reserve=await admit();if(!reserve.meta?.changes)return false;}
  // Never evict another family's fresh cache for a per-family limit. Expired copies are always safe to release.
  if(!reserve.meta?.changes){const rows=await env.DB.prepare("SELECT object_key,expires_at FROM photo_r2_pilot_objects WHERE state='ready' AND (expires_at<=? OR (family_id=? AND kind=?)) ORDER BY CASE WHEN expires_at<=? THEN 0 ELSE 1 END,expires_at LIMIT 8").bind(now,family,kind,now).all();
  for(const row of rows.results||[]){await release(env,row,false,{mode:"capacity",family,kind});reserve=await admit();if(reserve.meta?.changes)break;}}
 }
 if(!reserve.meta?.changes)return false;
 if(!await reserveR2Operation(env,"write",policy)){await env.DB.prepare("DELETE FROM photo_r2_pilot_objects WHERE object_key=? AND state='pending' AND expires_at=?").bind(key,lease).run();return false;}
 // On an ambiguous write failure keep the reservation; never undercount R2 bytes.
 await env.PHOTOS.put(key,file.stream(),{httpMetadata:{contentType:file.type}});
 await env.DB.prepare("UPDATE photo_r2_pilot_objects SET state='ready',expires_at=? WHERE object_key=? AND state='pending' AND expires_at=?").bind(readyExpiry,key,lease).run();return true;
}
export async function cacheResponse(env,family,id,kind,driveId,response){
 if(!enabled(env)||!driveId||response.status!==200||!["thumbnail","viewer"].includes(kind)){void response.body?.cancel();return;}
 const type=(response.headers.get("Content-Type")||"").split(";")[0].toLowerCase();
 const length=Number(response.headers.get("Content-Length"));if(length>MAX||!["image/jpeg","image/webp"].includes(type)||!response.body){void response.body?.cancel();return;}
 const reader=response.body.getReader(),parts=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){void reader.cancel().catch(()=>{});return;}parts.push(value);}}catch{void reader.cancel().catch(()=>{});return;}
 if(!size||(length&&size!==length))return;await savePhoto(env,family,id,kind,new Blob(parts,{type}),driveId);
}
// Opportunistic eviction works from a snapshot, so the destructive claim
// must revalidate the selection, not just state='ready'. A concurrent
// renewal may have extended the same object while this request was waiting.
// Explicit archive/purge/recovery operations keep their existing behavior.
async function claimSelectedReady(env,row,lease,now,guard){
 if(!Number.isSafeInteger(row.expires_at))return null;
 const base="UPDATE photo_r2_pilot_objects SET state='deleting',expires_at=? WHERE object_key=? AND state='ready' AND expires_at=?";
 const args=[lease,row.object_key,row.expires_at];
 if(guard.mode==="expired")
  return env.DB.prepare(base+" AND expires_at<=?").bind(...args,now).run();
 if(guard.mode==="capacity")
  return env.DB.prepare(base+" AND (expires_at<=? OR (family_id=? AND kind=?))").bind(...args,now,guard.family,guard.kind).run();
 if(guard.mode==="inactive")
  return env.DB.prepare(base+" AND family_id=? AND expires_at>? AND EXISTS(SELECT 1 FROM app_settings a WHERE a.key='platform.storage.activity:'||photo_r2_pilot_objects.family_id AND a.scope='platform' AND a.family_id IS NULL AND a.updated_at<=?)").bind(...args,row.family_id,now,new Date(now-90*DAY).toISOString()).run();
 return null;
}
async function release(env,row,recovery=false,guard=null){
 const now=Date.now(),lease=now+CACHE_LEASE;
 const claimed=guard
  ?await claimSelectedReady(env,row,lease,now,guard)
  :recovery
   ?await env.DB.prepare("UPDATE photo_r2_pilot_objects SET state='deleting',expires_at=? WHERE object_key=? AND state IN ('pending','deleting') AND expires_at<=?").bind(lease,row.object_key,now).run()
   :await env.DB.prepare("UPDATE photo_r2_pilot_objects SET state='deleting',expires_at=? WHERE object_key=? AND state='ready'").bind(lease,row.object_key).run();
 if(!claimed?.meta?.changes)return false;
 try{
  if(inWorkersRuntime())await caches.default.delete(r2EdgeKey(row.object_key)).catch(()=>{});
  await env.PHOTOS.delete(row.object_key);
  await env.DB.prepare("DELETE FROM photo_r2_pilot_objects WHERE object_key=? AND state='deleting' AND expires_at=?").bind(row.object_key,lease).run();
  return true;
 }catch{
  // Keep unavailable and reserved until the bounded recovery job retries.
  return false;
 }
}
// No bucket-wide enumeration, no Drive operations, only expired cache claims.
export async function recoverPendingCache(env){
 if(!env.PHOTOS)return;
 let rows;
 try{rows=await env.DB.prepare("SELECT object_key FROM photo_r2_pilot_objects WHERE state IN ('pending','deleting') AND expires_at<=? ORDER BY expires_at LIMIT 10").bind(Date.now()).all();}
 catch(error){if(/no such table.*photo_r2_pilot_objects/i.test(String(error?.message)))return;throw error;}
 for(const row of rows.results||[])await release(env,row,true);
}
export async function expireCache(env,includeInactive=true){
 if(!enabled(env))return;
 const now=Date.now();
 const rows=await env.DB.prepare("SELECT object_key,expires_at FROM photo_r2_pilot_objects WHERE state='ready' AND expires_at<=? ORDER BY expires_at LIMIT 100").bind(now).all();
 for(const row of rows.results||[])await release(env,row,false,{mode:"expired"});
 const remaining=100-(rows.results||[]).length;
 if(includeInactive&&remaining>0){
  const inactive=await env.DB.prepare("SELECT o.object_key,o.expires_at,o.family_id FROM photo_r2_pilot_objects o WHERE o.state='ready' AND o.expires_at>? AND EXISTS(SELECT 1 FROM app_settings a WHERE a.key='platform.storage.activity:'||o.family_id AND a.scope='platform' AND a.family_id IS NULL AND a.updated_at<=?) ORDER BY o.expires_at LIMIT ?").bind(now,new Date(now-90*DAY).toISOString(),remaining).all();
  for(const row of inactive.results||[])await release(env,row,false,{mode:"inactive"});
 }
}
export async function archivePilot(env,session){
 if(session.role!=="owner"||!enabled(env))throw Error("Unavailable.");
 const family=session.family_id;
 // Every cache entry is disposable; the original remains in Drive (legacy derivative IDs may also exist).
 const rows=await env.DB.prepare("SELECT object_key FROM photo_r2_pilot_objects WHERE family_id=? AND state='ready' LIMIT 20").bind(family).all();
 let released=0;for(const row of rows.results||[])if(await release(env,row))released++;
 const pending=await env.DB.prepare("SELECT COUNT(*) AS n FROM photo_r2_pilot_objects WHERE family_id=?").bind(family).first();
 return {released,remaining:Number(pending?.n||0),archived:Number(pending?.n||0)===0};
}
export async function cacheStatus(env,family){
 if(!enabled(env))return {enabled:false};
 const row=await env.DB.prepare("SELECT COALESCE(SUM(bytes),0) AS bytes, COUNT(*) AS objects FROM photo_r2_pilot_objects WHERE family_id=?").bind(family).first();
 return {enabled:true,bytes:Number(row?.bytes||0),objects:Number(row?.objects||0),familyLimitBytes:(await storagePolicy(env)).familyMB*1000000};
}

// Delete only disposable cache entries recorded for this exact family/media pair.
// A pending writer or failed release keeps the durable delete job retryable.
export async function purgeDeletedMediaCache(env,family,id){
 if(!env.PHOTOS)return;
 let rows;
 try{rows=await env.DB.prepare("SELECT object_key,state FROM photo_r2_pilot_objects WHERE family_id=? AND media_id=? LIMIT 100").bind(family,id).all();}
 catch(error){if(/no such table.*photo_r2_pilot_objects/i.test(String(error?.message)))return;throw error;}
 for(const row of rows.results||[]){
  if(!await release(env,row,row.state!=="ready"))throw Error("Memory cache cleanup deferred");
 }
 if((rows.results||[]).length===100)throw Error("Memory cache cleanup continuation");
}

export async function releaseRecoveryCache(env,row){return release(env,row,row.state!=="ready");}
