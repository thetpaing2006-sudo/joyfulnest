import {PhotoV2DurableJournal} from '../worker/src/photo-v2-durable-journal.mjs';
// Transactional, persistent DO-storage double. A new object instance can be
// constructed on the same backing state to simulate isolate eviction.
export function fakeJournalNamespace(){
 const stores=new Map(),instances=new Map();
 const makeState=entry=>({storage:{transaction(fn){
  const run=entry.tail.then(async()=>{const work=new Map([...entry.data].map(([k,v])=>[k,structuredClone(v)]));const out=await fn({get:async key=>structuredClone(work.get(key)),put:async(key,value)=>{work.set(key,structuredClone(value));}});entry.data=work;return out;});
  entry.tail=run.catch(()=>{});return run;
 }}});
 return {idFromName:name=>name,get(name){
  if(!stores.has(name))stores.set(name,{data:new Map(),tail:Promise.resolve()});
  if(!instances.has(name))instances.set(name,new PhotoV2DurableJournal(makeState(stores.get(name)),{}));
  return {fetch:(url,options)=>instances.get(name).fetch(new Request(url,options))};
 },restart(){instances.clear();},expire(){for(const e of stores.values())for(const v of e.data.values())v.expires=0;},stores};
}
