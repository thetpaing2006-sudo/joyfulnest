/* Joyfulnest private device photo cache: demand-loaded, bounded, account scoped. */
const CACHE="jn-private-photo-v1", LIMIT=1024*1024*1024, MAX_ENTRY=16*1024*1024;
const LEASE=60*1000, DAY=86400000;
let entries=null, total=0, chain=Promise.resolve(), auth=null, checking=null, epoch=0, approved=new Set();
const serial=fn=>{const p=chain.then(fn,fn);chain=p.catch(()=>{});return p;};
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
function media(url){
 let m=url.pathname.match(/^\/api\/memories\/([a-f0-9-]{36})\/(thumbnail|viewer)$/i);
 if(m)return {id:m[1],kind:m[2]};
 m=url.pathname.match(/^\/media\/family\/([a-f0-9-]{36})\/([a-f0-9-]{36})\/(thumbnail|viewer)\/(\d+)\/[A-Za-z0-9_-]+$/i);
 if(m&&Number(m[4])*1000>Date.now())return {family:m[1],id:m[2],kind:m[3]};
 return null;
}
function key(user,m){return self.location.origin+"/__jn_device_cache/"+encodeURIComponent(user.familyId)+"/"+encodeURIComponent(user.id)+"/"+m.id+"/"+m.kind;}
async function init(cache){
 if(entries)return;entries=new Map();total=0;
 for(const req of await cache.keys()){
   const res=await cache.match(req);const size=Number(res?.headers.get("X-JN-Cache-Size")),at=Number(res?.headers.get("X-JN-Cache-At"));
   if(!(size>0&&size<=MAX_ENTRY&&at>0)){await cache.delete(req);continue;}
   entries.set(req.url,{size,at,touched:at});total+=size;
 }
}
async function remove(cache,k){const e=entries.get(k);if(e)total-=e.size;entries.delete(k);await cache.delete(k);}
async function purge(predicate=()=>true){
 return serial(async()=>{const cache=await caches.open(CACHE);await init(cache);for(const k of [...entries.keys()])if(predicate(k))await remove(cache,k);});
}
function reset(){epoch++;auth=null;checking=null;approved.clear();return purge();}
async function session(){
 if(auth&&auth.until>Date.now())return auth;
 if(checking)return checking;
 const generation=epoch;
 const pending=(async()=>{
   try{
     const r=await fetch("/api/auth/me",{credentials:"same-origin",cache:"no-store"});
     if(generation!==epoch)return null;
     const data=await r.json();
     if(!r.ok||!data.authenticated||!data.user?.id||!data.user?.familyId||data.user.role==="guest"){await reset();return null;}
     const u=data.user, previous=auth;
     auth={id:u.id,familyId:u.familyId,until:Date.now()+LEASE};
     if(!previous||previous.id!==u.id||previous.familyId!==u.familyId){approved.clear();const prefix=self.location.origin+"/__jn_device_cache/"+encodeURIComponent(u.familyId)+"/"+encodeURIComponent(u.id)+"/";await purge(k=>!k.startsWith(prefix));}
     return generation===epoch?auth:null;
   }catch{return null;}
 })();checking=pending;
 try{return await pending;}finally{if(checking===pending)checking=null;}
}
async function read(k,kind){
 return serial(async()=>{const cache=await caches.open(CACHE);await init(cache);const e=entries.get(k);if(!e)return null;
 if(Date.now()-e.at>(kind==="thumbnail"?7:3)*DAY){await remove(cache,k);return null;}
 const res=await cache.match(k);if(!res){await remove(cache,k);return null;}e.touched=Date.now();return res;});
}
async function save(k,res,generation){
 const declared=Number(res.headers.get("Content-Length"));if(declared>MAX_ENTRY)return;
 const reader=res.body?.getReader();if(!reader)return;let bytes=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_ENTRY){await reader.cancel();return;}chunks.push(value);}}finally{reader.releaseLock();}if(!bytes||generation!==epoch)return;const data=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.byteLength;}
 return serial(async()=>{if(generation!==epoch)return;const cache=await caches.open(CACHE);await init(cache);
 if(entries.has(k))await remove(cache,k);
 for(const [old] of [...entries].sort((a,b)=>a[1].touched-b[1].touched)){if(total+data.byteLength<=LIMIT)break;await remove(cache,old);}
 if(total+data.byteLength>LIMIT)return;
 const headers=new Headers(res.headers);headers.delete("Content-Encoding");headers.delete("Content-Length");headers.set("X-JN-Cache-Size",String(data.byteLength));headers.set("X-JN-Cache-At",String(Date.now()));
 const copy=new Response(data,{status:200,headers});try{await cache.put(k,copy);}catch{return;}
 entries.set(k,{size:data.byteLength,at:Date.now(),touched:Date.now()});total+=data.byteLength;
 });
}
self.addEventListener("message",e=>{if(e.data?.type==="JN_DEVICE_CACHE_CLEAR")e.waitUntil(reset());});
self.addEventListener("fetch",e=>{
 const request=e.request,url=new URL(request.url);if(url.origin!==self.location.origin)return;
 if(request.method!=="GET"){
   if(/^\/api\/auth\/(?:logout|login|register|bootstrap)/.test(url.pathname)){e.respondWith((async()=>{await reset();return fetch(request);})());return;}
   const item=url.pathname.match(/^\/api\/memories\/([a-f0-9-]{36})(?:\/viewer)?$/i);
   const album=url.pathname.match(/^\/api\/memory-albums\/[^/]+$/);
   if((item&&["DELETE","PATCH","POST"].includes(request.method))||(album&&request.method==="DELETE")){
     e.respondWith((async()=>{epoch++;const response=await fetch(request);if(response.ok){if(album)approved.clear();else approved.delete(item[1]);await purge(k=>album||k.includes("/"+item[1]+"/"));}return response;})());return;
   }
   return;
 }
 if(url.pathname==="/api/memories"){e.respondWith((async()=>{const u=await session();const response=await fetch(request);if(u&&response.ok){try{const data=await response.clone().json();if(Array.isArray(data.memories)){const offset=Number(url.searchParams.get("offset")||0);if(offset===0)approved.clear();for(const item of data.memories)if(item.id)approved.add(item.id);if(offset===0&&data.nextOffset===null){const prefix=self.location.origin+"/__jn_device_cache/"+encodeURIComponent(u.familyId)+"/"+encodeURIComponent(u.id)+"/";e.waitUntil(purge(k=>k.startsWith(prefix)&&!approved.has(k.split("/").at(-2))).catch(()=>{}));}}}catch{}}return response;})());return;}
 const m=media(url);if(!m||request.headers.has("Range"))return;
 e.respondWith((async()=>{
   const u=await session(); if(!u||(m.family&&m.family!==u.familyId))return fetch(request);
   const generation=epoch,k=key(u,m);
   try{const hit=await read(k,m.kind);if(hit&&generation===epoch&&approved.has(m.id))return hit;}catch{}
   const response=await fetch(request);
   if(response.status===200&&/^image\//i.test(response.headers.get("Content-Type")||"")){
      const copy=response.clone();e.waitUntil(save(k,copy,generation).catch(()=>{}));
   }else if([401,403,404].includes(response.status)){e.waitUntil(purge(x=>x===k).catch(()=>{}));}
   return response;
 })());
});
