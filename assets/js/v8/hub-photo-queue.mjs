/* JN-V8-004A: in-memory preparation only; original File references released after successful compression. */
import {HUB_PHOTO_LIMITS as L,validateHubPhoto} from './hub-photo-policy.mjs';
export function createHubPhotoQueue({compress=globalThis.JN726Compress,isHeic=globalThis.JN726IsHeic||(()=>false),onChange=()=>{},createURL=b=>URL.createObjectURL(b),revokeURL=u=>URL.revokeObjectURL(u),id=()=>crypto.randomUUID()}={}){
 if(typeof compress!=='function')throw new TypeError('JN726Compress unavailable');
 let entries=[],running=0,closed=false;
 const waiters=new Set();
 const snapshot=()=>entries.map(({id,state,caption,url,blob,error})=>({id,state,caption,url,bytes:blob?.size||0,error}));
 const notify=()=>{try{onChange(snapshot());}catch{}};
 const settled=()=>running===0&&!entries.some(e=>e.state==='queued');
 const flush=()=>{if(settled()){for(const resolve of waiters)resolve(snapshot());waiters.clear();}};
 const find=k=>entries.find(e=>e.id===k);
 const clearEntry=e=>{if(e.url)revokeURL(e.url);e.url=null;e.file=null;e.blob=null;};
 function pump(){
  while(!closed&&running<L.concurrency){
   const e=entries.find(x=>x.state==='queued');if(!e)break;
   e.state='working';running++;
   (async()=>{
    try{
     const blob=await compress(e.file);
     if(closed||!entries.includes(e))return;
     if(!blob||typeof blob.arrayBuffer!=='function')throw new Error('Invalid compressor output');
     validateHubPhoto(await blob.arrayBuffer(),blob.type);
     if(closed||!entries.includes(e))return;
     const total=entries.reduce((sum,x)=>sum+(x.blob?.size||0),0)+blob.size;
     if(total>L.totalBytes)throw new Error('Post photo limit exceeded');
     e.url=createURL(blob);e.blob=blob;e.file=null;e.state='ready';e.error=null;
    }catch(err){if(!closed&&entries.includes(e)){e.state='failed';e.error=String(err?.message||err).slice(0,180);}}
    finally{running--;pump();notify();flush();}
   })();
  }
  notify();flush();
 }
 return Object.freeze({
  add(files){
   if(closed)throw new Error('Photo queue closed');
   let accepted=0,rejected=0;
   for(const f of files){
    if(entries.length>=L.count||!f||!Number.isFinite(f.size)||f.size<=0||f.size>L.sourceBytes||!(['image/jpeg','image/png','image/webp'].includes(f.type)||isHeic(f))){rejected++;continue;}
    entries.push({id:id(),file:f,state:'queued',caption:'',url:null,blob:null,error:null});accepted++;
   }
   pump();return {accepted,rejected};
  },
  snapshot,
  caption(k,value){const e=find(k);if(!e) return false;if(typeof value!=='string'||value.length>L.captionLength)throw new TypeError('Invalid caption');e.caption=value;notify();return true;},
  move(k,to){const from=entries.findIndex(e=>e.id===k);if(from<0||!Number.isInteger(to)||to<0||to>=entries.length)return false;const [e]=entries.splice(from,1);entries.splice(to,0,e);notify();return true;},
  retry(k){const e=find(k);if(!e||e.state!=='failed'||!e.file)return false;e.error=null;e.state='queued';pump();return true;},
  remove(k){const e=find(k);if(!e)return false;entries=entries.filter(x=>x!==e);clearEntry(e);pump();return true;},
  whenIdle(){return settled()?Promise.resolve(snapshot()):new Promise(resolve=>waiters.add(resolve));},
  ready(){if(closed||running||entries.some(e=>e.state!=='ready'))throw new Error('Photo preparation incomplete');return entries.map(({id,blob,caption})=>({id,blob,caption}));},
  clear(){for(const e of entries)clearEntry(e);entries=[];notify();flush();},
  dispose(){closed=true;for(const e of entries)clearEntry(e);entries=[];notify();flush();}
 });
}
