// Only the Worker can reach the object. The browser never chooses the family.
export class FamilyHubLive {
 constructor(ctx){
  this.ctx=ctx;
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping","pong"));
 }
 fetch(request){
  if(request.method==="POST"){
   for(const socket of this.ctx.getWebSockets()){
    try{const path=new URL(request.url).pathname;socket.send(path==="/hub-change"?"hub":/^\/room-(calendar|calendar-private|kitchen|personal)$/.test(path)?path.slice(1):"refresh")}catch{/* disconnected */}
   }
   return new Response(null,{status:204});
  }
  if(request.headers.get("Upgrade")?.toLowerCase()!=="websocket")return new Response(null,{status:426});
  const [client,server]=Object.values(new WebSocketPair());
  this.ctx.acceptWebSocket(server);
  return new Response(null,{status:101,webSocket:client});
 }
 webSocketMessage(socket){socket.close(1008,"Receive only")}
 webSocketClose(socket){try{socket.close(1000)}catch{}}
 webSocketError(socket){try{socket.close(1011)}catch{}}
}
function channel(env,familyId){
 return env.HUB_LIVE.get(env.HUB_LIVE.idFromName(familyId));
}
export async function connectHub(request,env,session){
 if(!session?.family_id||session.role==="guest")return new Response(null,{status:403});
 if(!env.HUB_LIVE)return new Response(null,{status:503});
 return channel(env,session.family_id).fetch(request);
}
export async function notifyHub(env,familyId){
 if(!env.HUB_LIVE)return;
 const response=await channel(env,familyId).fetch("https://hub.internal/change",{method:"POST"});
 if(!response.ok)throw Error("Hub broadcast unavailable");
}

// The identity is resolved from the session cookie, never from a URL parameter.
export function connectInbox(request,env,uid){
 if(!uid)return new Response(null,{status:401});
 if(!env.HUB_LIVE)return new Response(null,{status:503});
 return channel(env,"inbox:"+uid).fetch(request);
}
export async function notifyInboxes(env,ids){
 if(!env.HUB_LIVE)return;
 const recipients=[...new Set(ids.filter(Boolean))];
 for(let i=0;i<recipients.length;i+=5){
  const results=await Promise.allSettled(recipients.slice(i,i+5).map(id=>notifyHub(env,"inbox:"+id)));
  if(results.some(r=>r.status==="rejected"))console.warn("Inbox signal unavailable; recover on next sync");
 }
}

// The author's other devices need a feed update even though no self-notification is stored.
export async function notifyAuthorHub(env,uid){
 if(!env.HUB_LIVE||!uid)return;
 const response=await channel(env,"inbox:"+uid).fetch("https://hub.internal/hub-change",{method:"POST"});
 if(!response.ok)throw Error("Author hub signal unavailable");
}

// Account-scoped invalidation only; no private payload or resource ID leaves the API.
export async function notifyRoomAccounts(env,ids,scope){
 if(!env.HUB_LIVE||!["calendar","calendar-private","kitchen","personal"].includes(scope))return;
 const recipients=[...new Set(ids.filter(Boolean))];
 for(let i=0;i<recipients.length;i+=5){
  await Promise.allSettled(recipients.slice(i,i+5).map(id=>channel(env,"inbox:"+id).fetch("https://hub.internal/room-"+scope,{method:"POST"})));
 }
}
