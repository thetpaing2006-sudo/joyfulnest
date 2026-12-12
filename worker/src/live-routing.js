// Logical buckets are a routing/observability foundation, not physical DO partitions.
// Version 1 deliberately preserves deployed object names and the existing binding.
export const LIVE_ROUTING_VERSION=1;
export const LIVE_LOGICAL_SHARDS=256;
export function liveRoute(scope,id){
 if(!["family","account"].includes(scope)||typeof id!=="string"||!id)throw new TypeError("Invalid live routing identity");
 const name=scope==="account"?"inbox:"+id:id;
 let hash=2166136261;
 for(let i=0;i<name.length;i++)hash=Math.imul(hash^name.charCodeAt(i),16777619);
 return {version:LIVE_ROUTING_VERSION,shardId:(hash>>>0)%LIVE_LOGICAL_SHARDS,scope,objectName:name};
}
export function liveChannel(env,scope,id){
 const route=liveRoute(scope,id);
 return env.HUB_LIVE.get(env.HUB_LIVE.idFromName(route.objectName));
}
