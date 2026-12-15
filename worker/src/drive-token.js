// Per-isolate only. Never persist or log access tokens. A connection lookup must
// precede each call; a changed encrypted credential cannot reuse an old token.
// Do not share pending fetch promises across Worker request contexts.
const caches=new WeakMap();
const MAX_ENTRIES=256, MARGIN=60_000;
export async function cachedDriveToken(env,family,account,connection,decrypt,record,fetcher=fetch,now=Date.now){
 if(!connection?.refresh_token_encrypted){
  throw Object.assign(
   new Error("Google Drive is disconnected."),
   {code:"drive_reconnect_required"}
  );
 }
 let cache=caches.get(env);if(!cache){cache=new Map();caches.set(env,cache);}
 const key=JSON.stringify([family,account,connection.refresh_token_encrypted,connection.updated_at]);
 const metric=async name=>{try{await record(env,["oauth:refresh:"+name]);}catch{}};
 const previous=cache.get(key);
 if(previous?.invalidUntil>now()){
  throw Object.assign(
   new Error("Google Drive reconnection required."),
   {code:"drive_reconnect_required"}
  );
 }
 if(previous?.expires>now()){await metric("cache-hit");return previous.token;}
 cache.delete(key);
 const started=now();
 try{
  const refresh=await decrypt(connection.refresh_token_encrypted,env);
  const response=await fetcher("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,refresh_token:refresh,grant_type:"refresh_token"})});
  const data=await response.json();
  if(!response.ok||!data.access_token)throw Object.assign(new Error("Google Drive authorization unavailable."),{code:data.error==="invalid_grant"?"drive_reconnect_required":"drive_unavailable"});
  const ttl=Math.min(3600,Number(data.expires_in))*1000-MARGIN,expires=started+ttl;
  if(Number.isFinite(expires)&&expires>now()){
   if(!cache.has(key)&&cache.size>=MAX_ENTRIES)cache.delete(cache.keys().next().value);
   cache.set(key,{token:data.access_token,expires});
  }
  await metric("success");return data.access_token;
 }catch(e){
  const reconnect=e.code==="drive_reconnect_required";
  await metric(reconnect?"invalid-grant":"error");
  cache.delete(key);

  if(reconnect){
   if(cache.size>=MAX_ENTRIES)
    cache.delete(cache.keys().next().value);

   cache.set(key,{invalidUntil:now()+300000});
  }

  throw Object.assign(
   new Error(reconnect
    ?"Google Drive reconnection required."
    :"Google Drive authorization unavailable."),
   {code:reconnect
    ?"drive_reconnect_required"
    :"drive_unavailable"}
  );
 }
}
// A rejected token is never reused by a later request in this isolate.
// Do not automatically replay a write after a 401.
export function invalidateDriveToken(env,authorization){
 if(!authorization?.startsWith("Bearer "))return;
 const token=authorization.slice(7),cache=caches.get(env);
 if(!cache)return;
 for(const [key,entry] of cache)if(entry.token===token)cache.delete(key);
}

// Remove cached credentials for one family in this isolate.
export function invalidateFamilyDriveTokens(env,familyId){
 const cache=caches.get(env);
 if(!cache)return;
 for(const key of cache.keys()){
  if(JSON.parse(key)[0]===familyId)cache.delete(key);
 }
}
