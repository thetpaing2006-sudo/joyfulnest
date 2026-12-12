// Only the Worker can reach the object. The browser never chooses the family.
export class FamilyHubLive {
 constructor(ctx){
  this.ctx=ctx;
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping","pong"));
 }
 fetch(request){
  if(request.method==="POST"){
   for(const socket of this.ctx.getWebSockets()){
    try{socket.send("refresh")}catch{/* disconnected */}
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
