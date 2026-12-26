// 07B: fail closed on altered SQL definitions, missing indexes, or schema errors.
// Reads only. Exact SQL is intentional: any different definition requires review,
// even if it is functionally similar. This is not a migration or approval.
import {sharedSchemaManifest} from './hub-device-schema-manifest.mjs';
import {isAssumeSchemaReady} from './schema-ready-flag.mjs';
const names=Object.keys(sharedSchemaManifest);
const encode=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const inWorkersRuntime=()=>typeof globalThis.caches?.default==='object'||typeof globalThis.WebSocketPair==='function';
const NEGATIVE_CACHE_MS=300000;
let sharedSchemaVerified=false;
let sharedSchemaFailedUntil=0;
let sharedSchemaInFlight=null;
export async function verifySharedSchema(db){
 if(isAssumeSchemaReady())return true;
 const useCache=inWorkersRuntime();
 if(useCache&&sharedSchemaVerified)return true;
 if(useCache&&sharedSchemaFailedUntil>Date.now())return false;
 if(useCache&&sharedSchemaInFlight)return sharedSchemaInFlight;
 const work=(async()=>{
  try{
   const {results=[]}=await db.prepare(`SELECT type,name,tbl_name,sql FROM sqlite_schema
    WHERE name IN (SELECT value FROM json_each(?)) ORDER BY name`).bind(JSON.stringify(names)).all();
   if(results.length!==names.length){if(useCache)sharedSchemaFailedUntil=Date.now()+NEGATIVE_CACHE_MS;return false;}
   const seen=new Set();
   for(const r of results){
    if(!Object.hasOwn(sharedSchemaManifest,r.name)||seen.has(r.name)||typeof r.sql!=='string'){if(useCache)sharedSchemaFailedUntil=Date.now()+NEGATIVE_CACHE_MS;return false;}
    seen.add(r.name);
    const definition=JSON.stringify([r.type,r.name,r.tbl_name,r.sql.replace(/\r\n/g,'\n').trim()]);
    if(hex(await crypto.subtle.digest('SHA-256',encode.encode(definition)))!==sharedSchemaManifest[r.name]){if(useCache)sharedSchemaFailedUntil=Date.now()+NEGATIVE_CACHE_MS;return false;}
   }
   if(useCache){sharedSchemaVerified=true;sharedSchemaFailedUntil=0;}
   return true;
  }catch{if(useCache)sharedSchemaFailedUntil=Date.now()+NEGATIVE_CACHE_MS;return false;}
 })().finally(()=>{if(useCache)sharedSchemaInFlight=null;});
 if(useCache)sharedSchemaInFlight=work;
 return work;
}
