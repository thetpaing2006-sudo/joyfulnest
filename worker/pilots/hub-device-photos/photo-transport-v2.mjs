// 08A.8–10 versioned, local-only server contract. NOT installed as a Worker route.
// Imports pure local validators for parity testing; bundling/runtime audit pending.
import {extractPhotoExif,inspectPrivateJpegEnvelope,cleanMetadataFreeDisplayJpeg} from '../../../assets/js/v8/photo-exif.mjs';
import {inspectRasterHeader} from '../../../assets/js/v8/photo-archive.mjs';
import {DISPLAY_POLICY,displayDimensions,cleanDisplayWebp} from '../../../assets/js/v8/photo-display-derivatives.mjs';
import {verifyPrivateJpegSupplement} from '../../../assets/js/v8/photo-original-supplement.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const keys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const MAX_TOTAL=32*1024*1024,MAX_SUPPLEMENT=152+65526+8*1024*1024;
async function digest(bytes,cp){
 check(typeof cp?.subtle?.digest==='function','sha256-unavailable');
 const h=new Uint8Array(await cp.subtle.digest('SHA-256',bytes));check(h.length===32,'invalid-sha256');return Array.from(h,x=>x.toString(16).padStart(2,'0')).join('');
}
async function read(blob,max,mime){
 check(blob instanceof Blob&&blob.size>0&&blob.size<=max&&mime.includes(blob.type),'invalid-asset');
 const b=new Uint8Array(await blob.arrayBuffer());check(b.length===blob.size,'asset-size-mismatch');return b;
}
function archiveCheck(b){
 const exif=extractPhotoExif(b);check(exif.format==='jpeg','archive-jpeg-required');
 const h=inspectRasterHeader(b,'jpeg');check(h.width>0&&h.height>0&&Math.max(h.width,h.height)<=2560,'archive-dimensions');
 check(inspectPrivateJpegEnvelope(b).trailingBytes===0,'archive-trailing-data');
 if(exif.hasExif){const m=exif.metadata,n=m.normalized;check(m.orientation===1&&!m.omitted.length&&n[0x100]===h.width&&n[0x101]===h.height&&n[0xa002]===h.width&&n[0xa003]===h.height&&n[0xa001]===1,'archive-exif-not-normalized');}
 return h;
}
// resolveContext must be a server-owned verified primary membership/album/
// restriction resolver; no request-supplied identity is trusted. This is a
// local contract, not a substitute for integration with actual family routing.
export async function planPhotoTransportV2(session,input,{enabled=false,resolveContext,cryptoProvider=globalThis.crypto,allowJpegFallback=false}={}){
 check(enabled===true,'v2-disabled');
 check(session&&id(session.family_id)&&id(session.user_id)&&['owner','family_admin','parent','child'].includes(session.role),'primary-membership-required');
 check(keys(input,['version','requestId','destination','albumId','audience','photos'])&&input.version===2&&id(input.requestId)&&['memory','living'].includes(input.destination),'invalid-envelope');
 const {destination,albumId=null,audience='family'}=input;
 check(destination==='memory'?id(albumId)&&audience==='family':albumId===null&&['family','guests'].includes(audience),'invalid-destination-scope');
 check(typeof resolveContext==='function','verified-context-required');
 const c=await resolveContext(session,{destination,albumId});
 check(c?.active===true&&c.familyId===session.family_id&&c.primaryFamilyId===session.family_id&&c.userId===session.user_id&&c.role===session.role&&c.canWrite===true&&c.writeUnlocked===true,'verified-primary-write-required');
 if(destination==='memory')check(c.albumId===albumId&&c.albumFamilyId===session.family_id,'album-scope-mismatch');
 if(audience==='guests')check(c.canShareWithGuests===true,'guest-audience-not-authorized');
 check(Array.isArray(input.photos)&&input.photos.length>0&&input.photos.length<=9,'invalid-photo-count');
 let total=0;const planned=[],archiveHashes=new Set();
 for(const p of input.photos){
  check(keys(p,['archive','supplement','viewer','thumbnail','caption'])&&typeof p.caption==='string'&&p.caption.length<=300,'invalid-photo-fields');
  const sizes=[p.archive,p.supplement,p.viewer,p.thumbnail].filter(x=>x!==null);
  check(sizes.every(x=>x instanceof Blob),'invalid-assets');
  total+=sizes.reduce((n,x)=>n+x.size,0);check(total<=MAX_TOTAL,'batch-byte-limit');
  const archive=await read(p.archive,2_000_000,['image/jpeg']),h=archiveCheck(archive),archiveHash=await digest(archive,cryptoProvider);
  check(!archiveHashes.has(archiveHash),'duplicate-archive-in-batch');archiveHashes.add(archiveHash);
  const drive=[{role:'archive',mime:'image/jpeg',bytes:archive,sha256:archiveHash}];
  let supplementVerified=false;
  if(p.supplement!==null){
   const data=await read(p.supplement,MAX_SUPPLEMENT,['application/octet-stream']);
   await verifyPrivateJpegSupplement(data,archive,{cryptoProvider});supplementVerified=true;
   drive.push({role:'privateSupplement',mime:'application/octet-stream',bytes:data,sha256:await digest(data,cryptoProvider)});
  }
  const cache=[],reviewReasons=['local-contract-only','original-source-not-server-verified'];
  if(archive.length>1200000)reviewReasons.push('archive-above-preferred-size');
  for(const role of ['viewer','thumbnail']){
   const pol=DISPLAY_POLICY[role],b=await read(p[role],pol.reviewMaxBytes,allowJpegFallback===true?['image/webp','image/jpeg']:['image/webp']);
   const target=displayDimensions(h.width,h.height,pol.maxEdge),mime=p[role].type;
   const clean=mime==='image/webp'?cleanDisplayWebp(b,target):cleanMetadataFreeDisplayJpeg(b,target);
   check(equal(clean.bytes,b),'display-metadata-or-noncanonical');
   if(mime==='image/jpeg')reviewReasons.push(role+'-jpeg-fallback');
   if(b.length>pol.targetBytes)reviewReasons.push(role+'-above-target');
   cache.push({role,mime,bytes:b,sha256:await digest(b,cryptoProvider)});
  }
  planned.push({caption:p.caption,drive,cache,reviewReasons,supplementVerified});
 }
 const manifest={version:2,requestId:input.requestId,familyId:session.family_id,userId:session.user_id,destination,albumId,audience,
  photos:planned.map(p=>({caption:p.caption,drive:p.drive.map(({role,mime,bytes,sha256})=>({role,mime,size:bytes.length,sha256})),cache:p.cache.map(({role,mime,bytes,sha256})=>({role,mime,size:bytes.length,sha256}))}))};
 const manifestHash=await digest(new TextEncoder().encode(JSON.stringify(manifest)),cryptoProvider);
 return {productionReady:false,manifest,manifestHash,planned,totalBytes:total};
}
export function publicPhotoPlanSummary(plan){
 // Never return private supplement contents/IDs, raw hashes, or storage paths.
 return {version:2,productionReady:false,count:plan.planned.length,destination:plan.manifest.destination,audience:plan.manifest.audience,
  photos:plan.planned.map(p=>({review:true,viewerMime:p.cache[0].mime,thumbnailMime:p.cache[1].mime}))};
}

// Memory-only fixture ledger for retry/readback contract tests. No DB/storage
// operations; never publish or persist from this ledger.
export function createLocalPhotoReservationLedger({cryptoProvider=globalThis.crypto}={}){
 const entries=new Map();
 const key=(s,r)=>{check(s&&id(s.family_id)&&id(s.user_id)&&id(r),'invalid-reservation-scope');return JSON.stringify([s.family_id,s.user_id,r]);};
 const get=(s,r)=>{const e=entries.get(key(s,r));check(e,'reservation-not-found');return e;};
 const state=e=>({state:e.state,verified:e.verified.size,expected:e.expected.size,productionReady:false});
 return {
  reserve(plan){
   check(plan?.productionReady===false&&typeof plan.manifestHash==='string','local-plan-required');
   const m=plan.manifest,k=key({family_id:m.familyId,user_id:m.userId},m.requestId);
   const prior=entries.get(k);
   if(prior){check(prior.hash===plan.manifestHash,'reservation-payload-changed');return state(prior);}
   const expected=new Map();
   m.photos.forEach((p,i)=>{
    for(const storage of ['drive','cache'])for(const a of p[storage])expected.set(JSON.stringify([i,storage,a.role]),{sha256:a.sha256,size:a.size});
   });
   const e={hash:plan.manifestHash,state:'reserved',expected,verified:new Set()};entries.set(k,e);return state(e);
  },
  async recordReadback(session,requestId,{index,storage,role,bytes}){
   const e=get(session,requestId),k=JSON.stringify([index,storage,role]),want=e.expected.get(k);
   check(e.state!=='sealed'&&want&&bytes instanceof Uint8Array&&bytes.length===want.size,'invalid-readback');
   check(await digest(bytes,cryptoProvider)===want.sha256,'readback-hash-mismatch');
   if(e.state==='sealed')return state(e);
   e.verified.add(k);if(e.verified.size===e.expected.size)e.state='verified';return state(e);
  },
  seal(session,requestId,{writeUnlocked=false}={}){
   const e=get(session,requestId);
   check(writeUnlocked===true&&['verified','sealed'].includes(e.state),'reservation-not-sealable');
   e.state='sealed';return state(e);
  },
  inspect(session,requestId){return state(get(session,requestId));}
 };
}
