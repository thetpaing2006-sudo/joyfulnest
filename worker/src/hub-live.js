import {liveChannel} from "./live-routing.js";
// Only the Worker can reach the object. The browser never chooses the family.
export class FamilyHubLive {
 constructor(ctx){
  this.ctx=ctx;
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping","pong"));
 }
 fetch(request){
  if(request.method==="POST"){
   const url=new URL(request.url);
   if(url.pathname==="/revoke"){
    const tag=url.searchParams.get("tag");
    if(!tag||! /^(session|family|user|waiting):[a-zA-Z0-9_-]{1,80}$/.test(tag))return new Response(null,{status:400});
    let failed=false;
    for(const socket of this.ctx.getWebSockets()){
     try{
      const tags=this.ctx.getTags(socket);
      if(!tags.length||tags.includes(tag)){
       if(socket.readyState===0||socket.readyState===1){
        socket.close(1008,"Access changed");
       }
      }
     }catch{failed=true;}
    }
    return new Response(null,{status:failed?503:204});
   }
   if(url.pathname==="/hub-interactions"){
    const familyId=url.searchParams.get("family");
    const userId=url.searchParams.get("user");
    if(!familyId||!userId)return new Response(null,{status:400});
    for(const socket of this.ctx.getWebSockets()){
     try{
      if(socket.readyState!==1)continue;
      const tags=this.ctx.getTags(socket);
      if(!tags.length){socket.close(1008,"Reconnect required");continue;}
      if(tags.includes("family:"+familyId)&&tags.includes("user:"+userId))socket.send("hub-interactions");
     }catch{/* disconnected */}
    }
    return new Response(null,{status:204});
   }
   for(const socket of this.ctx.getWebSockets()){
    try{if(socket.readyState!==1)continue;if(!this.ctx.getTags(socket).length){socket.close(1008,"Reconnect required");continue;}const url=new URL(request.url),path=url.pathname;if(path==="/signals"){for(const kind of url.searchParams.getAll("kind"))if(["refresh","hub","room-memories"].includes(kind))socket.send(kind);continue;}socket.send(path==="/hub-change"?"hub":/^\/room-(calendar|calendar-private|kitchen|personal|memories)$/.test(path)?path.slice(1):"refresh")}catch{/* disconnected */}
   }
   return new Response(null,{status:204});
  }
  if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return new Response(null,{status:426});
  const [client,server]=Object.values(new WebSocketPair());
  const tags=(request.headers.get("X-JN-Live-Tags")||"").split(",").filter(Boolean);
  if(!tags.length)return new Response(null,{status:403});
  this.ctx.acceptWebSocket(server,tags);
  if(tags.some(tag=>tag.startsWith("user:"))&&
     tags.some(tag=>tag.startsWith("family:"))){
   try{server.send("hub-interactions-v1")}catch{}
  }
  return new Response(null,{status:101,webSocket:client});
 }
 webSocketMessage(socket){socket.close(1008,"Receive only")}
 webSocketClose(socket){try{socket.close(1000)}catch{}}
 webSocketError(socket){try{socket.close(1011)}catch{}}
}

export async function connectHub(request,env,session){
 if(!session?.family_id||session.role==="guest")return new Response(null,{status:403});
 if(!env.HUB_LIVE)return new Response(null,{status:503});
 return liveChannel(env,"family",session.family_id).fetch(taggedRequest(request,session));
}
export async function notifyHub(env,familyId){
 if(!env.HUB_LIVE)return;
 const response=await liveChannel(env,"family",familyId).fetch("https://hub.internal/change",{method:"POST"});
 if(!response.ok)throw Error("Hub broadcast unavailable");
}

async function notifyAccount(env,id){
 const response=await liveChannel(env,"account",id).fetch("https://hub.internal/change",{method:"POST"});
 if(!response.ok)throw Error("Inbox broadcast unavailable");
}

// The identity is resolved from the session cookie, never from a URL parameter.
export function connectInbox(request,env,uid,session,waitingHash){
 if(!uid)return new Response(null,{status:401});
 if(!env.HUB_LIVE)return new Response(null,{status:503});
 return liveChannel(env,"account",uid).fetch(taggedRequest(request,session,waitingHash));
}
export async function notifyInboxes(env,ids){
 if(!env.HUB_LIVE)return;
 const recipients=[...new Set(ids.filter(Boolean))];
 for(let i=0;i<recipients.length;i+=5){
  const results=await Promise.allSettled(recipients.slice(i,i+5).map(id=>notifyAccount(env,id)));
  if(results.some(r=>r.status==="rejected"))console.warn("Inbox signal unavailable; recover on next sync");
 }
}

// The author's other devices need a feed update even though no self-notification is stored.
export async function notifyAuthorHub(env,uid){
 if(!env.HUB_LIVE||!uid)return;
 const response=await liveChannel(env,"account",uid).fetch("https://hub.internal/hub-change",{method:"POST"});
 if(!response.ok)throw Error("Author hub signal unavailable");
}

// Account-scoped invalidation only; no private payload or resource ID leaves the API.
export async function notifyRoomAccounts(env,ids,scope){
 if(!env.HUB_LIVE||!["calendar","calendar-private","kitchen","personal","memories"].includes(scope))return;
 const recipients=[...new Set(ids.filter(Boolean))];
 for(let i=0;i<recipients.length;i+=5){
  const results=await Promise.allSettled(recipients.slice(i,i+5).map(async id=>{const response=await liveChannel(env,"account",id).fetch("https://hub.internal/room-"+scope,{method:"POST"});if(!response.ok)throw Error("Room signal rejected");}));if(scope==="memories"&&results.some(r=>r.status==="rejected"))console.warn("Memory live delivery failed",{failed:results.filter(r=>r.status==="rejected").length});
 }
}

// Combine multiple logical invalidations into one DO invocation per account.
export async function notifyDeliveredEvents(env,ids,signals){
 if(!env.HUB_LIVE)return;
 if(!signals)return notifyInboxes(env,ids);
 const entries=[...signals];
 for(let i=0;i<entries.length;i+=5){
  const results=await Promise.allSettled(entries.slice(i,i+5).map(async([id,kinds])=>{
   const url=new URL("https://hub.internal/signals");for(const kind of kinds)url.searchParams.append("kind",kind);
   const response=await liveChannel(env,"account",id).fetch(url.toString(),{method:"POST"});
   if(!response.ok)throw Error("Live event signal unavailable");
  }));
  if(results.some(r=>r.status==="rejected"))console.warn("Account live event signal failed; reconnect sync available");
 }
}

function taggedRequest(request,session,waitingHash){
 const headers=new Headers(request.headers);
 const tags=session?["user:"+session.user_id,"family:"+session.family_id,"session:"+session.session_id]:waitingHash?["waiting:"+waitingHash]:[];
 headers.set("X-JN-Live-Tags",tags.join(","));
 return new Request(request,{headers});
}
import {evictSessionCache} from "./session-cache.js";
export async function revokeLiveAccess(env,{userId,familyId,sessionId,waitingHash,strict=false}){
 evictSessionCache({userId,familyId,sessionId});
 if(!env.HUB_LIVE||!userId){
  if(strict)throw Error("Live revocation unavailable");
  return;
 }
 const close=async(scope,id,tag)=>{
  const url=new URL("https://hub.internal/revoke");url.searchParams.set("tag",tag);
  const response=await liveChannel(env,scope,id).fetch(url.toString(),{method:"POST"});
  if(!response.ok)throw Error("Live revocation unavailable");
 };
 const accountTag=waitingHash?"waiting:"+waitingHash:sessionId?"session:"+sessionId:familyId?"family:"+familyId:null;
 const jobs=accountTag?[close("account",userId,accountTag)]:[];
 if(familyId)jobs.push(close("family",familyId,sessionId?"session:"+sessionId:"user:"+userId));
 const failed=(await Promise.allSettled(jobs)).some(
  result=>result.status==="rejected"
 );
 if(failed){
  if(strict)throw Error("Live revocation failed");
  console.warn("Live revocation failed; HTTP authorization remains enforced");
 }
 return !failed;
}


export async function notifyHubInteractions(env,ids,familyId){
 if(!env.HUB_LIVE||!familyId)return;
 const recipients=[...new Set(ids.filter(Boolean))];
 for(let i=0;i<recipients.length;i+=5){
  const results=await Promise.allSettled(
   recipients.slice(i,i+5).map(async id=>{
    const url=new URL("https://hub.internal/hub-interactions");
    url.searchParams.set("family",familyId);
    url.searchParams.set("user",id);
    const response=await liveChannel(env,"account",id)
     .fetch(url.toString(),{method:"POST"});
    if(!response.ok)throw Error("Interaction signal unavailable");
   })
  );
  if(results.some(r=>r.status==="rejected"))
   console.warn("Interaction signal unavailable; polling fallback retained");
 }
}
