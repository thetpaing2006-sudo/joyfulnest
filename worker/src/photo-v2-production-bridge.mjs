import {invalidateCanonicalAlbumStatsCache} from './canonical-photos.mjs';
import { uatModerationSkipped } from './family-beta-access.mjs';
import {
 inspectOwnerReviewState
} from './secure-owner-review.mjs';

import {runOwnerReviewStaging} from "./owner-review-staging-intents.mjs";
import {assertOwnerReviewStagingAllowed} from "./secure-owner-review.mjs";
import {metadataEditBindings} from './photo-v2-metadata-edit.mjs';
import {persistPublishedMetadata} from './photo-v2-upload-metadata.mjs';
import {readScopedPhotoV2Metadata} from './photo-v2-metadata-provider.mjs';
import {createPhotoV2DurableJournal} from './photo-v2-durable-journal.mjs';
import {rejectionPayloadHash} from './photo-v2-rejection-recovery.mjs';

// 08H.8.8.3B: default-off, primary-family-only production bridge candidate.
// Separate from the reserved .test fixture. Provisioning is explicitly gated.
import {decodePhotoTransportWireV2} from '../../assets/js/v8/photo-transport-wire-v2.mjs';
import {inspectRasterHeader} from '../../assets/js/v8/photo-archive.mjs';
import {inspectPrivateJpegEnvelope,cleanMetadataFreeDisplayJpeg} from '../../assets/js/v8/photo-exif.mjs';
import {createPhotoV2CacheReader} from '../pilots/hub-device-photos/photo-provider-v2.mjs';
import {createGuardedPhotoV2StorageRuntime} from './photo-v2-guarded-runtime.mjs';
import {createPhotoV2Publication} from './photo-v2-publication.mjs';
import {createPhotoV2Gallery} from './photo-v2-gallery.mjs';
import {verifyPhotoV2Schema} from './photo-v2-schema-readiness.mjs';
import {isAssumeSchemaReady} from './schema-ready-flag.mjs';
import {photoV2UiConfigured,photoV2UiCapability} from './photo-v2-ui-readiness.mjs';
import {createPhotoV2FolderProvisioner} from './photo-v2-folder-provision.mjs';
import {createPhotoV2GeoReceipt,safePhotoV2GeoPlaces} from './photo-v2-geo-receipt.mjs';
import {createOwnerReviewRequest,assertOwnerReviewApproval} from './secure-owner-review.mjs';
import {createOwnerReviewStaging} from './owner-review-staging.mjs';
export const PHOTO_V2_PRODUCTION_ORIGIN='https://joyfulnest.life';
const BASE='/api/family/photo-v2/';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const primary=x=>['owner','family_admin','parent','child'].includes(x);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
const unavailable=()=>json({error:'Photo V2 unavailable.'},404);
const notReady=()=>json({error:'Photo V2 not ready. Retry safely.'},503);
let ownerReviewSchemaCount=null;
const denied=()=>json({error:'Photo access not permitted.'},403);

// The canonical archive, not a client-supplied derivative, must be moderated.
// Strip the opaque trailing payload and all private metadata before AI sees it.
// Unsupported/oversized/ambiguous JPEGs fail closed; do not modify the archive.
export function photoV2ModerationJpeg(bytes,mime){
 if(!(bytes instanceof Uint8Array)||mime!=='image/jpeg')throw Error('invalid-moderation-archive');
 const envelope=inspectPrivateJpegEnvelope(bytes);
 const raster=bytes.subarray(0,bytes.length-envelope.trailingBytes);
 const shape=inspectRasterHeader(raster,'jpeg');
 return cleanMetadataFreeDisplayJpeg(raster,shape,{stripModerationIcc:true}).bytes;
}
function writeBindings(env,decrypt,approve){
 return typeof env.DB?.batch==='function'&&typeof env.PHOTOS?.put==='function'&&
  typeof env.PHOTO_V2_JOURNAL?.idFromName==='function'&&typeof env.PHOTO_V2_JOURNAL?.get==='function'&&
  typeof env.OPENAI_API_KEY==='string'&&env.OPENAI_API_KEY.length>0&&typeof decrypt==='function'&&typeof approve==='function'&&
  !!env.TOKEN_ENCRYPTION_KEY&&!!env.GOOGLE_CLIENT_ID&&!!env.GOOGLE_CLIENT_SECRET;
}
// A fresh authoritative read prevents capability and route use by a stale,
// secondary primary, locked or archived member. Existing inner guards still
// recheck destination permissions, registry, album pin, ACL and publication.
async function authorized(db,s){
 const row=await db.prepare(`SELECT 1 AS ok FROM family_members m
 JOIN users u ON u.id=m.user_id AND u.status='active'
 JOIN sessions x ON x.user_id=m.user_id AND x.family_id=m.family_id
 WHERE m.family_id=? AND m.user_id=? AND m.role=? AND m.status='active'
 AND x.id=? AND x.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (SELECT count(*) FROM family_members z WHERE z.user_id=m.user_id AND z.role<>'guest' AND z.status IN ('active','suspended'))=1
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks j WHERE j.family_id=m.family_id)
 AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=m.family_id)`).bind(s.family_id,s.user_id,s.role,s.session_id).first();
 return row?.ok===1;
}
const forbidden=new Set(['save-not-authorized','save-photo-not-authorized','publication-not-authorized','publication-recovery-lock','invalid-storage-scope','primary-membership-required','verified-primary-write-required','album-scope-mismatch','guest-audience-not-authorized','verified-drive-routing-required']);
const conflicts=new Set(['save-account-mismatch','save-album-unavailable','publication-payload-changed','duplicate-publication-archive','reservation-busy','session-lease-lost','reservation-payload-changed','publication-receipt-conflict','drive-routing-changed','sealed-asset-missing','duplicate-archive-in-batch']);
const ownerReviewId=(requestId,index)=>'or-'+requestId.slice(0,120)+'-'+index;
async function boundedJson(request,maxBytes=4096){
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json'||!request.body)throw Object.assign(Error('Invalid JSON'),{code:'invalid-save-request'});
 const reader=request.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes)throw Object.assign(Error('Invalid JSON'),{code:'invalid-save-request'});parts.push(value);}
 return JSON.parse(await new Blob(parts).text());
 }catch{throw Object.assign(Error('Invalid JSON'),{code:'invalid-save-request'});}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function handleProductionPhotoV2(request,env,{getSession,decrypt,approveArchive,oauthFetcher,driveRuntime,geoFetcher}={}){
 const url=new URL(request.url),familyId=env?.PHOTO_V2_FAMILY_ID;
 // Explicit string flags only. Missing or malformed configuration cannot
 // authenticate, parse a request body, read D1 or reach any provider.
 if(url.origin!==PHOTO_V2_PRODUCTION_ORIGIN||env?.APP_ORIGIN!==PHOTO_V2_PRODUCTION_ORIGIN||
  env.PHOTO_V2_HISTORY_REVIEW_ENABLED==='true'||(familyId&&!id(familyId))||!url.pathname.startsWith(BASE))return unavailable();
 const action=url.pathname.slice(BASE.length);
 if(action==='capability'&&env.PHOTO_V2_UI_ENABLED!=='true')return unavailable();
 const uiCapability=action==='ui-capability';
 const provisioning=['provision-plan','provision'].includes(action);
 const editing=action==='metadata-edit';
 const writing=['publish','save'].includes(action);
 if(editing&&(env.PHOTO_V2_METADATA_EDIT_ENABLED!=='true'||env.PHOTO_V2_METADATA_ENABLED!=='true'||env.PHOTO_V2_METADATA_PERSISTENCE_ENABLED!=='true'||env.PHOTO_V2_UI_ENABLED!=='true'||env.PHOTO_V2_WRITES_ENABLED!=='true'||env.PHOTO_V2_PROVISIONING_ENABLED==='true'))return unavailable();
 const reading=['album','post','media','metadata'].includes(action);
 if(action==='metadata'&&(env.PHOTO_V2_METADATA_ENABLED!=='true'||env.PHOTO_V2_UI_ENABLED!=='true'||env.PHOTO_V2_PROVISIONING_ENABLED==='true'))return unavailable();
 if((!editing&&!writing&&!reading&&!provisioning&&!uiCapability&&action!=='capability')||request.method!==((editing||writing||provisioning)?'POST':'GET')||
    ((editing||writing||provisioning||action==='capability')&&url.search))return unavailable();
 if(uiCapability&&(env.PHOTO_V2_UI_ENABLED!=='true'||[...url.searchParams.keys()].some(k=>k!=='albumId')||url.searchParams.getAll('albumId').length>1||(url.searchParams.has('albumId')&&!id(url.searchParams.get('albumId')))))return unavailable();
 if(writing&&(env.PHOTO_V2_UI_ENABLED!=='true'||env.PHOTO_V2_WRITES_ENABLED!=='true'||env.PHOTO_V2_PROVISIONING_ENABLED==='true'))return unavailable();
 if(provisioning&&(env.PHOTO_V2_PROVISIONING_ENABLED!=='true'||env.PHOTO_V2_WRITES_ENABLED!=='false'))return unavailable();
 const origin=request.headers.get('Origin');
 if((editing||writing||provisioning)?origin!==PHOTO_V2_PRODUCTION_ORIGIN:origin!==null&&origin!==PHOTO_V2_PRODUCTION_ORIGIN)return denied();
 if(typeof getSession!=='function'||typeof env.DB?.prepare!=='function'||typeof env.PHOTOS?.get!=='function')return notReady();
 try{
  const session=await getSession(request,env);
  if(!session)return json({error:'Unauthorized.'},401);
if((familyId&&session.family_id!==familyId)||!primary(session.role)||!id(session.user_id)||!id(session.session_id))return denied();  
if(editing&&!'owner,family_admin'.split(',').includes(session.role))return denied();
if(!await verifyPhotoV2Schema(env.DB))return notReady();
  if(!await authorized(env.DB,session))return denied();
const activeFamilyId=familyId||session.family_id;
  if(provisioning){
   if(session.role!=='owner')return denied();
   if(typeof decrypt!=='function'||!env.TOKEN_ENCRYPTION_KEY||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return notReady();
   const input=await boundedJson(request);
  const provisioner=createPhotoV2FolderProvisioner({enabled:true,env,familyId:activeFamilyId,decrypt,oauthFetcher,driveRuntime});
   return json(action==='provision-plan'?await provisioner.plan(session,input):await provisioner.provision(session,input));
  }
  const writesConfigured=env.PHOTO_V2_UI_ENABLED==='true'&&env.PHOTO_V2_PROVISIONING_ENABLED!=='true'&&env.PHOTO_V2_WRITES_ENABLED==='true'&&writeBindings(env,decrypt,approveArchive);
  if(uiCapability){
   if(!photoV2UiConfigured(env,request,session))return unavailable();
   return json(await photoV2UiCapability(env.DB,session,{albumId:url.searchParams.get('albumId'),writesConfigured}));
  }
  // Not a release approval: this only reports route/binding availability.
  if(action==='capability')return json({earlyAccess:true,reads:true,writesConfigured,productionReady:false});
  if(writing&&!writesConfigured)return notReady();
 const readCache=createPhotoV2CacheReader({enabled:true,env,familyId:activeFamilyId});
  const service=createPhotoV2Gallery({enabled:true,db:env.DB,familyId:activeFamilyId,readCache,readRetainedCache:readCache});
  if(action==='publish'){
   const {input,body}=await decodePhotoTransportWireV2(request,{publication:true});
   if(input.audience!=='family')return denied();

   // 7M.67F: recover a lost moderation rejection response.
   const recoveryJournal=createPhotoV2DurableJournal({
    enabled:true,
    namespace:env.PHOTO_V2_JOURNAL,
    familyId:activeFamilyId
   });
   const recovery=await recoveryJournal.lookupRejection(
    session,input.requestId
   );

   if(recovery!==null){
    const payloadHash=await rejectionPayloadHash(input,body);

    // B2.05A: recover immutable duplicate retirement receipt.
    if(recovery.kind==='duplicate-archive'){
     const indices=recovery.duplicateIndices;

     if(recovery.payloadHash!==payloadHash||
        !Array.isArray(indices)||
        indices.length<1||
        indices.length>input.photos.length||
        !indices.every((i,n)=>Number.isInteger(i)&&
         i>=0&&i<input.photos.length&&
         (n===0||indices[n-1]<i))){
      throw Object.assign(Error('reservation-payload-changed'),{
       code:'reservation-payload-changed'
      });
     }

     if(!await authorized(env.DB,session))return denied();

     throw Object.assign(Error('duplicate-publication-archive'),{
      code:'duplicate-publication-archive',
      duplicateIndices:[...indices],
      draftUnlockAllowed:true
     });
    }

    if(recovery.payloadHash!==payloadHash||
       !Number.isInteger(recovery.photoIndex)||
       recovery.photoIndex<0||
       recovery.photoIndex>=input.photos.length){
     throw Object.assign(Error('reservation-payload-changed'),{
      code:'reservation-payload-changed'
     });
    }

    if(!await authorized(env.DB,session))return denied();

    const moderationStatus=recovery.reason==='moderation-unavailable'?'unavailable':
     ['uncertain-content','child-protection-review'].includes(recovery.reason)?'review':'blocked';
    throw Object.assign(Error('archive-moderation-required'),{
     code:'archive-moderation-required',
     photoIndex:recovery.photoIndex,
     reason:recovery.reason,
     moderationStatus,
     draftUnlockAllowed:true
    });
   }

   const skipUatModeration=await uatModerationSkipped(env,activeFamilyId);
   const publication=createPhotoV2Publication({enabled:true,db:env.DB,authorizeGuestAudience:async()=>false});
   const runtime=createGuardedPhotoV2StorageRuntime({
    duplicatePreflightEnabled:true,
   enabled:true,env,familyId:activeFamilyId,journalNamespace:env.PHOTO_V2_JOURNAL,decrypt,oauthFetcher,driveRuntime,
    authorizeGuestAudience:async()=>false,publicationBody:body,
    approveArchive:async(bytes,mime)=>{
     const cleanJpeg=photoV2ModerationJpeg(bytes,mime);
     if(skipUatModeration)return {approved:true,status:'approved',reason:null};
     return await approveArchive(cleanJpeg,'image/jpeg');
    },
    onOwnerReviewRequired:env.OWNER_REVIEW_ENABLED!=='true'?null:async({session:reviewSession,input:reviewInput,photoIndex,reason,archiveSha256,archiveBytes,mimeType,manifestHash,routeHash,destination,stagedBatchId,position,reviewBytes})=>{
     const requestId=ownerReviewId(input.requestId,photoIndex),identity={destination:destination==='memory'?'photo-v2':'living-room',stagedBatchId,stagedPhotoId:'photo-'+photoIndex,position,archiveSha256,archiveBytes,mimeType,policyVersion:'photo-v2-moderation-v1',routeHash,manifestHash,payloadHash:await rejectionPayloadHash(input,body)};
     const staging=createOwnerReviewStaging(env.PHOTOS);

     const reviewInputData={
      requestId,...identity,moderationReason:reason
     };

     const guard=()=>assertOwnerReviewStagingAllowed({
      db:env.DB,
      session:reviewSession,
      input:reviewInputData
     });

     await guard();

     const mediaIdentity={
      familyId:reviewSession.family_id,
      requestId,
      sha256:archiveSha256,
      size:archiveBytes
     };

     const identityHash=Array.from(
      new Uint8Array(await crypto.subtle.digest(
       'SHA-256',
       new TextEncoder().encode(JSON.stringify([
        'owner-review-staging-v1',
        reviewSession.family_id,
        reviewSession.user_id,
        reviewInputData
       ]))
      )),
      b=>b.toString(16).padStart(2,'0')
     ).join('');

     const coordinated=await runOwnerReviewStaging({
      db:env.DB,

      identity:{
       ...mediaIdentity,
       requesterUserId:reviewSession.user_id,
       identityHash
      },

      stage:async()=>{
       await guard();
       return staging.stage(mediaIdentity,reviewBytes);
      },

      attach:async()=>{
       await guard();

       const result=await createOwnerReviewRequest({
        db:env.DB,
        session:reviewSession,
        input:reviewInputData,
        ttlMs:86400000
       });

       const current=await guard();

       if(current.existing!==true)
        throw Error('review-attachment-not-verified');

       return {
        attached:true,
        created:result.created,
        reused:result.reused
       };
      },

      replay:async()=>{
       const current=await guard();

       if(current.existing!==true)
        throw Error('review-attachment-not-found');

       const bytes=await staging.read(mediaIdentity);

       if(!bytes)
        throw Error('review-storage-not-verified');

       const latest=await guard();

       if(latest.existing!==true)
        throw Error('review-attachment-not-found');

       return {
        verified:true,
        attached:true,
        created:false,
        reused:true
       };
      }
     });

     return {
      requestId,identity,approved:false,
      created:coordinated.result.created,
      reused:coordinated.result.reused
     };
    },
    ownerReviewApproval:async({session:reviewSession,photoIndex,archiveSha256,archiveBytes,mimeType,manifestHash,routeHash,destination,stagedBatchId,position,input:reviewInput,allowApproval=true})=>{
     const requestId=ownerReviewId(reviewInput.requestId,photoIndex),identity={destination:destination==='memory'?'photo-v2':'living-room',stagedBatchId,stagedPhotoId:'photo-'+photoIndex,position,archiveSha256,archiveBytes,mimeType,policyVersion:'photo-v2-moderation-v1',routeHash,manifestHash,payloadHash:await rejectionPayloadHash(reviewInput,body)};
     const enabled=env.OWNER_REVIEW_ENABLED==='true';
     const useSchemaCache=typeof globalThis.caches?.default==='object'||typeof globalThis.WebSocketPair==='function';
     const schema=isAssumeSchemaReady()?{n:2}:(useSchemaCache&&ownerReviewSchemaCount===2?{n:2}:await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('owner_review_requests','owner_review_staging_intents')").bind().first());
     if(useSchemaCache&&schema?.n===2)ownerReviewSchemaCount=2;
     if(!enabled&&schema?.n===0)return {state:'absent',approved:false};
     if(schema?.n!==2)return {state:'invalid',approved:false};
     const current=await inspectOwnerReviewState({db:env.DB,session:reviewSession,requestId});
     if(current.state==='absent'){
      const intent=await env.DB.prepare('SELECT request_id FROM owner_review_staging_intents WHERE request_id=?').bind(requestId).first();
      return {state:intent?'invalid':'absent',approved:false};
     }
     if(!enabled||!allowApproval)return {state:'invalid',approved:false};
     if(!['pending','approved'].includes(current.state))return {state:current.state,approved:false};
     try{
      if(current.state==='pending'){
       const guard=await assertOwnerReviewStagingAllowed({db:env.DB,session:reviewSession,input:{requestId,...identity,moderationReason:'uncertain-content'}});
       if(!guard.existing)return {state:'invalid',approved:false};
      }else await assertOwnerReviewApproval({db:env.DB,session:reviewSession,requestId,identity});
      const staging=createOwnerReviewStaging(env.PHOTOS);
      const verified=await staging.read({familyId:reviewSession.family_id,requestId,sha256:archiveSha256,size:archiveBytes});
      if(!verified)return {state:'invalid',approved:false};
      const latest=await inspectOwnerReviewState({db:env.DB,session:reviewSession,requestId});
      if(latest.state!==current.state)return {state:'invalid',approved:false};
      return {requestId,identity,state:current.state,approved:current.state==='approved'};
     }catch{return {state:'invalid',approved:false};}
    },
    publishVerified:proof=>publication.publishVerified(proof,{body})
   });
   const outcome=await runtime.execute(session,input),p=outcome?.publication;
   if(outcome?.state!=='sealed'||p?.published!==true||!id(p.batchId)||p.postId!==null&&!id(p.postId)||!Array.isArray(p.photoIds)||p.photoIds.length<1||p.photoIds.length>9||!p.photoIds.every(id))return notReady();
   let geoPlaces=[];
   // Geo optional and best-effort. Never send requests when the separate
   // service is unconfigured, never fall back to a third-party API.
  if(typeof geoFetcher==='function'&&env.JN_GEO_SERVICE_URL&&env.JN_GEO_SERVICE_TOKEN){
  try{const geo=createPhotoV2GeoReceipt({enabled:true,env,familyId:activeFamilyId,geoFetcher});
    geoPlaces=safePhotoV2GeoPlaces(await geo.enrich(session,input,outcome),p.photoIds);
  }catch{}
}
try{await persistPublishedMetadata({env,session,input,outcome,gallery:service,geoPlaces});}catch{}
return json({state:'sealed',published:true,earlyAccess:true,productionReady:false,batchId:p.batchId,postId:p.postId,photoIds:p.photoIds,reused:p.reused===true,...(geoPlaces.length?{geoPlaces}:{})});
}
if(action==='save'){
 
   const payload=await boundedJson(request);
   if(!payload||Object.keys(payload).length!==3||!['postId','albumId','photoIds'].every(k=>Object.hasOwn(payload,k)))return json({error:'Invalid save request.'},400);
   const saved=await service.saveToMemories(session,payload);
   return json({saved:true,added:saved.added,reused:saved.reused,photoIds:saved.photoIds,earlyAccess:true,productionReady:false});
  }
  if(editing){
   const payload=await boundedJson(request,16384);
   if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).length!==4||!['scope','scopeId','photoId','edit'].every(k=>Object.hasOwn(payload,k)))return json({error:'Invalid metadata edit.'},400);
   const {scope,scopeId,photoId,edit}=payload;
   if(!['album','post'].includes(scope)||!id(scopeId)||!id(photoId))return json({error:'Invalid metadata scope.'},400);
   try{metadataEditBindings({photoId,familyId:activeFamilyId,archiveSha256:'0'.repeat(64)},edit,new Date().toISOString());}catch{return json({error:'Invalid metadata edit.'},400);}
   if(!await service.editMetadata(session,{scope,scopeId,photoId},edit)||!await authorized(env.DB,session))return unavailable();
   invalidateCanonicalAlbumStatsCache(activeFamilyId);
   return json({saved:true});
  }
  if(action==='metadata'){
   const params=url.searchParams,keys=['scope','scopeId','photoId'];
   if([...params.keys()].some(k=>!keys.includes(k))||keys.some(k=>params.getAll(k).length!==1))return json({error:'Invalid metadata parameters.'},400);
   const query=Object.fromEntries(params);
   if(!['album','post'].includes(query.scope)||!id(query.scopeId)||!id(query.photoId))return json({error:'Invalid metadata scope.'},400);
   const metadata=await readScopedPhotoV2Metadata({enabled:true,env,session,query,gallery:service,decrypt,oauthFetcher,driveRuntime,geoFetcher});
   if(metadata===null||!await authorized(env.DB,session))return unavailable();
   let locationEdit;
   if(['owner','family_admin'].includes(session.role)&&env.PHOTO_V2_METADATA_EDIT_ENABLED==='true'&&env.PHOTO_V2_METADATA_PERSISTENCE_ENABLED==='true'&&env.PHOTO_V2_WRITES_ENABLED==='true'){
    const row=await service.persistedMetadata(session,query);
    if(row&&[0,1].includes(row.location_hidden)&&await authorized(env.DB,session))locationEdit={hidden:row.location_hidden===1};
   }
   return json({metadata,...(locationEdit?{locationEdit}:{})});
  }
  if(reading){
   const params=url.searchParams,expected=action==='album'?['albumId','offset']:action==='post'?['postId']:['scope','scopeId','photoId','kind'];
   if([...params.keys()].some(k=>!expected.includes(k))||expected.some(k=>params.getAll(k).length>1))return json({error:'Invalid gallery parameters.'},400);
   if(action==='media'){
    const q=Object.fromEntries(params);
    if(!['post','album'].includes(q.scope)||!id(q.scopeId)||!id(q.photoId)||!['viewer','thumbnail'].includes(q.kind))return json({error:'Invalid media scope.'},400);
    const blob=await service.readMedia(session,q);
    if(!(blob instanceof Blob)||!['image/jpeg','image/webp'].includes(blob.type)||!blob.size||blob.size>(q.kind==='viewer'?600000:80000))return unavailable();
    return new Response(blob,{headers:{'Content-Type':blob.type,'Cache-Control':'private, max-age=300','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'}});
   }
   const offset=params.get('offset')??'0';
   if(!/^\d{1,4}$/.test(offset)||Number(offset)>5000)return json({error:'Invalid gallery offset.'},400);
   const page=action==='album'?await service.albumPage(session,params.get('albumId'),Number(offset)):await service.postPage(session,params.get('postId'));
   if(!page)return unavailable();
   // Serialize only public fields, never provider paths or EXIF.
   return json({photos:page.photos.map(p=>({photoId:p.photoId,position:p.position,caption:p.caption,version:2})),hasMore:page.hasMore===true,earlyAccess:true,productionReady:false});
  }
  return unavailable();
 }catch(e){
  const code=e?.code;
  const safeCode=typeof code==='string'&&(/^[a-z][a-z0-9-]{0,79}$/.test(code)||['drive_reconnect_required','drive_unavailable'].includes(code))?code:null;
  if(provisioning){
   console.warn('[JN-7M-PROVISION]', {
    action,
    code: safeCode || 'unclassified-error'
   });
  }else if(action==='publish'&&code!=='archive-moderation-required'&&code!=='duplicate-publication-archive'){
   console.warn('[JN-PHOTO-V2-PUBLISH-ERR]', {
    name: typeof e?.name==='string'?e.name.slice(0,40):'Error',
    code: safeCode || 'unclassified-error',
    message: typeof e?.message==='string'?e.message.slice(0,120):''
   });
  }
  if(code==='provision-denied')return denied();
  if(code==='provision-conflict')return json({error:'Drive route or registry changed. Review the same plan before retrying.',code},409);
  if(code==='wire-byte-limit'||code==='batch-byte-limit')return json({error:'Upload too large.',code},413);
  if(forbidden.has(code))return json({error:'Photo upload not permitted.',code},403);
  if(conflicts.has(code)){
   if(action==='publish')console.warn('[JN-PHOTO-V2-CONFLICT]',{action:'publish',code});
   if(action==='publish'&&code==='duplicate-publication-archive'&&Array.isArray(e.duplicateIndices)&&e.duplicateIndices.length>0&&e.duplicateIndices.length<=9&&e.duplicateIndices.every(i=>Number.isInteger(i)&&i>=0&&i<9))return json({error:'Photos already saved in this family.',code,duplicateIndices:[...new Set(e.duplicateIndices)],draftUnlockAllowed:e?.draftUnlockAllowed===true},409);
   return json({error:'Upload conflict. Retry the same request safely.',code},409);
  }
  if(code==='archive-moderation-required'){
   const reasons=new Set([
    'sexual-content','graphic-violence',
    'child-protection','child-protection-review',
    'uncertain-content','moderation-unavailable',
    'unsupported-image','unsafe-content'
   ]);
   const reason=reasons.has(e?.reason)?e.reason:'moderation-unavailable';
   const photoIndex=Number.isInteger(e?.photoIndex)&&e.photoIndex>=0&&e.photoIndex<9?e.photoIndex:null;
   const moderationStatus=reason==='moderation-unavailable'?'unavailable':
    ['uncertain-content','child-protection-review'].includes(reason)?'review':'blocked';
   if(moderationStatus==='unavailable')return json({error:'Photo moderation is temporarily unavailable; the image was not published.',code:'photo-moderation-unavailable',photoIndex,reason,moderationStatus,draftUnlockAllowed:e?.draftUnlockAllowed===true},503);
   if(moderationStatus==='review'&&
       (typeof e?.ownerReviewRequestId!=='string'||
        !e.ownerReviewRequestId.trim()))
     return json({
      error:'Owner Review is temporarily unavailable; the image was not published.',
      code:'photo-owner-review-unavailable',
      photoIndex,reason,moderationStatus,
      draftUnlockAllowed:e?.draftUnlockAllowed===true
     },503);
    if(moderationStatus==='review')return json({error:'This image is waiting for a same-family Owner Review decision; it remains private.',code:'photo-owner-review-pending',photoIndex,reason,moderationStatus,ownerReviewPending:true,...(e?.ownerReviewRequestId?{ownerReviewRequestId:e.ownerReviewRequestId}:{}),draftUnlockAllowed:e?.draftUnlockAllowed===true},202);
   return json({error:'Photo moderation rejected this image.',code:'photo-moderation-rejected',photoIndex,reason,moderationStatus,draftUnlockAllowed:e?.draftUnlockAllowed===true},422);
  }
  if(typeof code==='string'&&(code.startsWith('invalid-')||code.startsWith('wire-')||code==='unexpected-wire-part'))return json({error:'Invalid photo upload.',code},400);
  if(safeCode)return json({error:'Photo V2 not ready. Retry safely.',code:safeCode},503);
  return notReady();
 }
}
