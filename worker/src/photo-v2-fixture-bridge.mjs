// Worker entrypoint wire/staging fixture ONLY. No deploy flag,
// Node imports or production registration. Scoped providers require explicit
// local callbacks. Cloudflare env variables alone cannot install a fixture: a trusted local JS harness must register the exact
// env object and explicit callbacks. The only allowed origin is reserved .test.
import {familyFeedAllowed,feedDenied} from './family-beta-access.mjs';
import {decodePhotoTransportWireV2} from '../../assets/js/v8/photo-transport-wire-v2.mjs';
import {createLocalPhotoStorageExecutor} from '../pilots/hub-device-photos/photo-storage-v2.mjs';
import {createLocalPhotoContextV2} from '../pilots/hub-device-photos/photo-context-v2.local.mjs';
import {createGuardedPhotoV2StorageRuntime} from './photo-v2-guarded-runtime.mjs';
import {createPhotoV2GeoReceipt,safePhotoV2GeoPlaces} from './photo-v2-geo-receipt.mjs';
export const PHOTO_V2_FIXTURE_ORIGIN='https://photo-v2.fixture.test';
export const PHOTO_V2_FIXTURE_BASE='/api/family/photo-v2/';
const fixtures=new WeakMap();
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const unavailable=()=>json({error:'Photo V2 fixture unavailable.'},404);
export function registerLocalPhotoV2Fixture(env,{enabled=false,familyId,resolveFolders,authorizeGuestAudience,approveArchive,drive,cache,journal,allowJpegFallback=false,publication=null}={}){
 if(enabled!==true||!env?.DB||!id(familyId)||typeof resolveFolders!=='function'||typeof approveArchive!=='function'||![drive,cache].every(a=>typeof a?.read==='function'&&typeof a?.putIfAbsent==='function')||!['claim','refresh','seal','release'].every(k=>typeof journal?.[k]==='function')||fixtures.has(env))throw Error('Invalid local fixture configuration');
 const resolveContext=createLocalPhotoContextV2({enabled:true,db:env.DB,resolveFolders,authorizeGuestAudience,requireSession:true});
 const executor=createLocalPhotoStorageExecutor({enabled:true,resolveContext,drive,cache,journal,approveArchive,allowJpegFallback});
 if(publication!==null&&!['execute','albumPage','postPage','saveToMemories','readMedia'].every(k=>typeof publication[k]==='function'))throw Error('Invalid local publication configuration');
 const value=Object.freeze({familyId,executor,publication});fixtures.set(env,value);
 return ()=>{if(fixtures.get(env)===value)fixtures.delete(env);};
}
// 08H.2: explicit local-only composition of the already reviewed provider
// runtime and fixture publication service. No env flag, public route, real
// binding installation or implicit network fallback. Stage is intentionally
// unavailable: this registration only exposes publication and gallery reads.
export function registerLocalPhotoV2ProviderFixture(env,{
 enabled=false,familyId,journalNamespace,decrypt,oauthFetcher,driveFetcher,
 approveArchive,authorizeGuestAudience=async()=>false,publishVerified,gallery,geoFetcher=null
}={}){
 if(enabled!==true||!env?.DB||!id(familyId)||fixtures.has(env)||
    !['get','put'].every(k=>typeof env.PHOTOS?.[k]==='function')||
    !['idFromName','get'].every(k=>typeof journalNamespace?.[k]==='function')||
    ![decrypt,oauthFetcher,driveFetcher,approveArchive,authorizeGuestAudience,publishVerified].every(fn=>typeof fn==='function')||
    !['albumPage','postPage','saveToMemories','readMedia'].every(k=>typeof gallery?.[k]==='function')||
    (geoFetcher!==null&&typeof geoFetcher!=='function'))
  throw Error('Invalid local provider fixture configuration');
 const geo=geoFetcher===null?null:createPhotoV2GeoReceipt({enabled:true,env,familyId,geoFetcher});
 const publication=Object.freeze({
  async execute(session,input,body){
   // Body belongs to this request's verified publication callback, never a
   // shared mutable runtime. Existing fixture owns atomic D1 publication.
   const runtime=createGuardedPhotoV2StorageRuntime({
    enabled:true,env,familyId,journalNamespace,decrypt,oauthFetcher,
    driveRuntime:{fetcher:driveFetcher},approveArchive,authorizeGuestAudience,
    publicationBody:body,publishVerified:proof=>publishVerified(proof,{body})
   });
   const outcome=await runtime.execute(session,input);
   const geoPlaces=geo?await geo.enrich(session,input,outcome):[];
   return geoPlaces.length?{...outcome,geoPlaces}:outcome;
  },
  albumPage:gallery.albumPage.bind(gallery),
  postPage:gallery.postPage.bind(gallery),
  saveToMemories:gallery.saveToMemories.bind(gallery),
  readMedia:gallery.readMedia.bind(gallery)
 });
 const value=Object.freeze({familyId,executor:null,publication});
 fixtures.set(env,value);
 return ()=>{if(fixtures.get(env)===value)fixtures.delete(env);};
}
const forbidden=new Set(['save-not-authorized','save-photo-not-authorized','publication-not-authorized','publication-recovery-lock','invalid-storage-scope','primary-membership-required','verified-primary-write-required','album-scope-mismatch','guest-audience-not-authorized','verified-drive-routing-required']);
const conflicts=new Set(['save-account-mismatch','save-album-unavailable','publication-payload-changed','duplicate-publication-archive','reservation-busy','session-lease-lost','reservation-payload-changed','publication-receipt-conflict','drive-routing-changed','sealed-asset-missing','duplicate-archive-in-batch']);
async function boundedJson(request){
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json'||!request.body)throw Object.assign(Error('Invalid JSON'),{code:'invalid-save-request'});
 const reader=request.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096)throw Object.assign(Error('Invalid JSON'),{code:'invalid-save-request'});parts.push(value);}
 return JSON.parse(await new Blob(parts).text());
 }catch{throw Object.assign(Error('Invalid JSON'),{code:'invalid-save-request'});}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function handleLocalPhotoV2Fixture(request,env,getSession){
 const url=new URL(request.url),fixture=fixtures.get(env);
 if(!fixture||url.origin!==PHOTO_V2_FIXTURE_ORIGIN)return unavailable();
 const action=url.pathname.slice(PHOTO_V2_FIXTURE_BASE.length);
 const writing=['stage','publish','save'].includes(action);
 const reading=['album','post','media'].includes(action);
 if(!url.pathname.startsWith(PHOTO_V2_FIXTURE_BASE)||(!writing&&!reading)||(action==='stage'?!fixture.executor:!fixture.publication)||request.method!==(writing?'POST':'GET')||writing&&url.search)return unavailable();
 const origin=request.headers.get('Origin');
 if(writing?origin!==PHOTO_V2_FIXTURE_ORIGIN:origin!==null&&origin!==PHOTO_V2_FIXTURE_ORIGIN)return json({error:'Invalid request origin.'},403);
 try{
  const session=await getSession(request,env);
  if(!session)return json({error:'Unauthorized.'},401);
  if(session.family_id!==fixture.familyId||!(writing?['owner','family_admin','parent','child']:['owner','family_admin','parent','child','guest']).includes(session.role))return json({error:'Photo access not permitted.'},403);
  // Feed reads follow Advanced Sharing. Album scope is decided by the gallery.
  if((action==='post'||action==='media'&&url.searchParams.get('scope')!=='album')&&!await familyFeedAllowed(env,session))return feedDenied();
  const service=fixture.publication;
  if(action==='publish'){
   const {input,body}=await decodePhotoTransportWireV2(request,{publication:true});
   const outcome=await service.execute(session,input,body),p=outcome?.publication;
   if(outcome?.state!=='sealed'||p?.published!==true||!id(p.batchId)||p.postId!==null&&!id(p.postId)||!Array.isArray(p.photoIds)||p.photoIds.length<1||p.photoIds.length>9||!p.photoIds.every(id))throw Error('Publication receipt unavailable');
   const geoPlaces=input.audience==='family'?safePhotoV2GeoPlaces(outcome.geoPlaces,p.photoIds):[];
   return json({state:'sealed',published:true,productionReady:false,batchId:p.batchId,postId:p.postId,photoIds:p.photoIds,reused:p.reused===true,...(geoPlaces.length?{geoPlaces}:{})});
  }
  if(action==='save'){
   const payload=await boundedJson(request);
   if(!payload||Object.keys(payload).length!==3||!['postId','albumId','photoIds'].every(k=>Object.hasOwn(payload,k)))return json({error:'Invalid save request.'},400);
   const saved=await service.saveToMemories(session,payload);
   return json({saved:true,added:saved.added,reused:saved.reused,photoIds:saved.photoIds,productionReady:false});
  }
  if(reading){
   const params=url.searchParams,expected=action==='album'?['albumId','offset']:action==='post'?['postId']:['scope','scopeId','photoId','kind'];
   if([...params.keys()].some(k=>!expected.includes(k))||expected.some(k=>params.getAll(k).length>1))return json({error:'Invalid gallery parameters.'},400);
   if(action==='media'){
    const q=Object.fromEntries(params);
    if(!['post','album'].includes(q.scope)||!id(q.scopeId)||!id(q.photoId)||!['viewer','thumbnail'].includes(q.kind))return json({error:'Invalid media scope.'},400);
    const blob=await service.readMedia(session,q);
    if(!(blob instanceof Blob)||!['image/jpeg','image/webp'].includes(blob.type)||!blob.size||blob.size>(q.kind==='viewer'?600000:80000))return unavailable();
    return new Response(blob,{headers:{'Content-Type':blob.type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
   }
   const offset=params.get('offset')??'0';
   if(!/^\d{1,4}$/.test(offset)||Number(offset)>5000)return json({error:'Invalid gallery offset.'},400);
   const page=action==='album'?await service.albumPage(session,params.get('albumId'),Number(offset)):await service.postPage(session,params.get('postId'));
   if(!page)return unavailable();
   // Serialize only public fields, never provider paths or EXIF.
   return json({photos:page.photos.map(p=>({photoId:p.photoId,position:p.position,caption:p.caption,version:2})),hasMore:page.hasMore===true,productionReady:false});
  }
  const input=await decodePhotoTransportWireV2(request);
  const result=await fixture.executor.execute(session,input);
  // Never disclose paths, bytes, hashes, private supplement metadata or session.
  return json({state:result.state,verified:result.verified,expected:result.expected,productionReady:false,published:false});
 }catch(e){
  const code=e?.code;
  if(code==='wire-byte-limit'||code==='batch-byte-limit')return json({error:'Upload too large.'},413);
  if(forbidden.has(code))return json({error:'Photo upload not permitted.'},403);
  if(conflicts.has(code))return json({error:'Upload conflict. Retry the same request safely.'},409);
  if(code==='archive-moderation-required')return json({error:'Photo moderation review required.'},422);
  if(typeof code==='string'&&(code.startsWith('invalid-')||code.startsWith('wire-')||code==='unexpected-wire-part'))return json({error:'Invalid photo upload.'},400);
  return json({error:'Photo staging unavailable. Retry safely.'},503);
 }
}
