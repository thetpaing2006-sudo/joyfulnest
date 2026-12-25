// Local-only storage lifecycle fixture; no Worker route, durable ledger or remote adapters.
import {planPhotoTransportV2,createLocalPhotoReservationLedger} from './photo-transport-v2.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const scope=(s,r)=>JSON.stringify([s.family_id,s.user_id,r]);
async function sha(bytes,cp){
 return Array.from(new Uint8Array(await cp.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
}

// Adapter contract: read(location) returns Uint8Array or null ONLY for confirmed
// absence. putIfAbsent(location,bytes,mime) must never replace an existing object.
// Locations come from verified context, never the request. No deletion/publication.
export function createLocalPhotoStorageExecutor({enabled=false,resolveContext,drive,cache,cryptoProvider=globalThis.crypto,allowJpegFallback=false,journal=null,approveArchive=null,publishVerified=null,publicationIntentHash=null,rejectionFingerprint=null,duplicatePreflight=null,onOwnerReviewRequired=null,ownerReviewApproval=null}={}){
 const memoryLedger=createLocalPhotoReservationLedger({cryptoProvider}),pins=new Map(),busy=new Set();
 async function context(s,q,audience){
  check(typeof resolveContext==='function','verified-context-required');
  const c=await resolveContext(s,q);
  check(c?.active===true&&c.familyId===s.family_id&&c.primaryFamilyId===s.family_id&&c.userId===s.user_id&&c.role===s.role&&c.canWrite===true&&c.writeUnlocked===true,'verified-primary-write-required');
  if(q.destination==='memory')check(c.albumId===q.albumId&&c.albumFamilyId===s.family_id,'album-scope-mismatch');
  if(audience==='guests')check(c.canShareWithGuests===true,'guest-audience-not-authorized');
  check((c.driveAccountId===null||id(c.driveAccountId))&&id(c.archiveFolderId)&&id(c.privateFolderId)&&c.archiveFolderId!==c.privateFolderId&&c.driveFamilyId===s.family_id&&c.privateFolderRestricted===true,'verified-drive-routing-required');
  return {driveAccountId:c.driveAccountId,archiveFolderId:c.archiveFolderId,privateFolderId:c.privateFolderId,authority:c};
 }
 const route=x=>JSON.stringify([x.driveAccountId,x.archiveFolderId,x.privateFolderId]);
 async function adapterCall(adapter,method,...args){
  try{return await adapter[method](...args);}catch{throw Object.assign(new Error('storage-adapter-failed'),{code:'storage-adapter-failed'});}
 }
 return {
  async execute(session,input){
   check(enabled===true,'local-storage-disabled');
   check(session&&id(session.family_id)&&id(session.user_id)&&['owner','family_admin','parent','child'].includes(session.role)&&id(input?.requestId),'invalid-storage-scope');
   check([drive,cache].every(a=>typeof a?.read==='function'&&typeof a?.putIfAbsent==='function'),'fixture-adapters-required');
   const s={family_id:session.family_id,user_id:session.user_id,role:session.role,...(id(session.session_id)?{session_id:session.session_id}:{})};
   const r=input.requestId,k=scope(s,r);
   check(!busy.has(k),'reservation-busy');busy.add(k);
   let claim=null;
   const verifiedAssets=[],archiveRefs=new Map(),ownerReviewProofs=new Map();
   const ledger=journal?createLocalPhotoReservationLedger({cryptoProvider}):memoryLedger;
   try{
    check(!journal||['claim','refresh','seal','release'].every(k=>typeof journal[k]==='function'),'invalid-session-journal');
    check(publishVerified===null||(typeof publishVerified==='function'&&journal&&typeof approveArchive==='function'),'local-publication-gates-required');
    check(publicationIntentHash===null||typeof publicationIntentHash==='string'&&/^[0-9a-f]{64}$/.test(publicationIntentHash)&&typeof publishVerified==='function'&&typeof journal?.publicationFence==='function'&&typeof journal?.confirmPublication==='function','local-publication-gates-required');
    // Plan freshly from original envelope; never accept a client-supplied plan/hash.
    let routing;
    const plan=await planPhotoTransportV2(s,input,{enabled:true,cryptoProvider,allowJpegFallback,
     resolveContext:async(s,q)=>{routing=await context(s,q,input.audience);return routing.authority;}});
    const m=plan.manifest,q={destination:m.destination,albumId:m.albumId};
    const pinned=route(routing);
    async function gate(){
     const fresh=await context(s,q,m.audience);
     check(route(fresh)===pinned,'drive-routing-changed');
     if(claim)await journal.refresh(claim);
    }
    const prior=pins.get(k);check(!prior||prior===pinned,'drive-routing-changed');
    await gate();
    // B2.05D: preflight after verified planning and routing.
    if(duplicatePreflight!==null){
     check(typeof duplicatePreflight==='function',
      'invalid-duplicate-preflight');

     const archiveHashes=plan.planned.map(p=>{
      const archive=p.drive.find(a=>a.role==='archive');
      check(archive&&/^[0-9a-f]{64}$/.test(archive.sha256),
       'invalid-duplicate-lookup');
      return archive.sha256;
     });

     await gate();
     const duplicateResult=await duplicatePreflight(archiveHashes);
     await gate();

     // B2.05F: retire only an unstarted duplicate request.
     if(duplicateResult?.checked===true){
      const indices=duplicateResult.duplicateIndices;

      check(duplicateResult.state==='unstarted'&&
       Array.isArray(indices)&&
       indices.every((i,n)=>Number.isInteger(i)&&
        i>=0&&i<archiveHashes.length&&
        (n===0||indices[n-1]<i)),
       'invalid-duplicate-preflight');

      if(indices.length>0){
       let draftUnlockAllowed=false;

       if(typeof journal?.rejectDuplicateUnstarted==='function'&&
          typeof rejectionFingerprint==='function'){
        try{
         const payloadHash=await rejectionFingerprint();
         await gate();

         draftUnlockAllowed=
          await journal.rejectDuplicateUnstarted(s,r,{
           kind:'duplicate-archive',
           payloadHash,
           duplicateIndices:[...indices]
          })===true;
        }catch{
         draftUnlockAllowed=false;
        }
       }

       await gate();

       throw Object.assign(Error('duplicate-publication-archive'),{
        code:'duplicate-publication-archive',
        duplicateIndices:[...indices],
        draftUnlockAllowed
       });
      }
     }
    }

    // An explicitly installed moderation adapter receives only the validated
    // archive image. Private TIFF/suffix data and cache assets are never sent.
    // Two-pass design: Pass 1 evaluates all photos & existing owner proofs with
    // zero staging writes (fail closed on blocked/unavailable/terminal reviews);
    // Pass 2 stages every remaining review-eligible photo in a single batch so
    // multi-photo uploads do not force N separate review-retry round trips.
    if(approveArchive!==null){
     check(typeof approveArchive==='function','moderation-unavailable');
     const reasons=new Set(['sexual-content','graphic-violence','child-protection','child-protection-review','uncertain-content','moderation-unavailable','unsupported-image','unsafe-content']);
     const evaluated=[];
     let hasExistingReview=false;
     let firstPending=null;
     for(const [photoIndex,p] of plan.planned.entries()){
      await gate();
      const archive=p.drive.find(a=>a.role==='archive');
      check(archive&&/^[0-9a-f]{64}$/.test(archive.sha256),'invalid-publication-proof');
      const reviewInput={session:s,input,photoIndex,archiveSha256:archive.sha256,archiveBytes:archive.bytes.length,mimeType:archive.mime,manifestHash:plan.manifestHash,routeHash:await sha(new TextEncoder().encode(pinned),cryptoProvider),destination:m.destination,stagedBatchId:input.requestId,position:photoIndex};
      let verdict=null;
      try{
       verdict=await approveArchive(
        new Uint8Array(p.drive[0].bytes),
        p.drive[0].mime
       );
      }catch{}
      const approved=verdict===true||
       (verdict?.approved===true&&verdict?.status==='approved');
      const status=['blocked','review','unavailable'].includes(verdict?.status)?verdict.status:verdict===false?'review':'unavailable';
      const reason=verdict===false?'uncertain-content':reasons.has(verdict?.reason)?verdict.reason:'moderation-unavailable';
      const reviewEligible=status==='review'&&['uncertain-content','child-protection-review'].includes(reason);
      let ownerProof={state:'absent'};
      if(typeof ownerReviewApproval==='function'){
       try{ownerProof=await ownerReviewApproval({...reviewInput,allowApproval:approved||reviewEligible});}catch{ownerProof=null;}
      }
      if(ownerProof?.approved===true&&(approved||reviewEligible)){
       hasExistingReview=true;
       ownerReviewProofs.set(photoIndex,ownerProof);
       evaluated.push({photoIndex,archive,reviewInput,approved,status,reason,reviewEligible,ownerProof,handled:true});
       continue;
      }
      if(ownerProof?.state!=='absent'){
       hasExistingReview=true;
       const pending=ownerProof?.state==='pending'&&!!ownerProof.requestId&&(approved||reviewEligible);
       if(pending){
        firstPending||={photoIndex,reason:'uncertain-content',status:'review',requestId:ownerProof.requestId};
        evaluated.push({photoIndex,archive,reviewInput,approved,status,reason,reviewEligible,ownerProof,handled:true});
        continue;
       }
       throw Object.assign(new Error('archive-moderation-required'),{
        code:'archive-moderation-required',photoIndex,
        reason:approved||reviewEligible?'uncertain-content':reason,
        moderationStatus:approved||reviewEligible?'review':status,
        draftUnlockAllowed:false
       });
      }
      if(!approved&&!reviewEligible){
       let draftUnlockAllowed=false;
       if(!hasExistingReview&&typeof journal?.rejectUnstarted==='function'){
        try{
         await gate();
         draftUnlockAllowed=
          await journal.rejectUnstarted(
           s,r,
           typeof rejectionFingerprint==='function'?{
            payloadHash:await rejectionFingerprint(),
            photoIndex,
            reason
           }:null
          )===true;
        }catch{
         draftUnlockAllowed=false;
        }
       }
       throw Object.assign(
        new Error('archive-moderation-required'),
        {
         code:'archive-moderation-required',
         photoIndex,
         reason,
         moderationStatus:status,
         draftUnlockAllowed
        }
       );
      }
      evaluated.push({photoIndex,archive,reviewInput,approved,status,reason,reviewEligible,ownerProof,handled:false});
     }
     for(const entry of evaluated){
      if(entry.handled||entry.approved||!entry.reviewEligible)continue;
      let draftUnlockAllowed=false;
      if(typeof onOwnerReviewRequired==='function'){
       try{
        await gate();
        const created=await onOwnerReviewRequired({
         ...entry.reviewInput,reason:entry.reason,moderationStatus:entry.status,
         reviewBytes:new Uint8Array(entry.archive.bytes)
        });
        if(created?.requestId){
         ownerReviewProofs.set(entry.photoIndex,{...created,approved:false});
         firstPending||={photoIndex:entry.photoIndex,reason:entry.reason,status:entry.status,requestId:created.requestId};
        }
       }catch{}
      }
      if(!ownerReviewProofs.get(entry.photoIndex)?.requestId){
       if(!hasExistingReview&&!firstPending&&typeof journal?.rejectUnstarted==='function'){
        try{
         await gate();
         draftUnlockAllowed=
          await journal.rejectUnstarted(
           s,r,
           typeof rejectionFingerprint==='function'?{
            payloadHash:await rejectionFingerprint(),
            photoIndex:entry.photoIndex,
            reason:entry.reason
           }:null
          )===true;
        }catch{
         draftUnlockAllowed=false;
        }
       }
       throw Object.assign(
        new Error('archive-moderation-required'),
        {
         code:'archive-moderation-required',
         photoIndex:entry.photoIndex,
         reason:entry.reason,
         moderationStatus:entry.status,
         draftUnlockAllowed
        }
       );
      }
     }
     if(firstPending){
      throw Object.assign(
       new Error('archive-moderation-required'),
       {
        code:'archive-moderation-required',
        photoIndex:firstPending.photoIndex,
        reason:firstPending.reason,
        moderationStatus:firstPending.status,
        draftUnlockAllowed:false,
        ownerReviewRequestId:firstPending.requestId
       }
      );
     }
     await gate();
    }
    const reservation=ledger.reserve(plan);
    if(journal){
     const routeHash=await sha(new TextEncoder().encode(pinned),cryptoProvider);
     await gate();
     claim=await journal.claim(s,r,{manifestHash:plan.manifestHash,routeHash,expected:reservation.expected,route:[routing.driveAccountId,routing.archiveFolderId,routing.privateFolderId],...(publicationIntentHash!==null?{publicationIntentHash}:{})});
    }else pins.set(k,pinned);
    const wasSealed=claim?claim.sealed:reservation.state==='sealed';
    // After retry, re-read all assets including previously verified ones. A
    // successful write response alone never means that an asset is verified.
    for(const storage of ['drive','cache']){
     const adapter=storage==='drive'?drive:cache;
     for(let index=0;index<plan.planned.length;index++)for(const asset of plan.planned[index][storage]){
      const key=[s.family_id,s.user_id,r,String(index),asset.role].join('/');
      const location=Object.freeze(storage==='drive'?{key,accountId:routing.driveAccountId,folderId:asset.role==='privateSupplement'?routing.privateFolderId:routing.archiveFolderId}:{key,familyId:s.family_id});
      // Internal provider-only proof. Existing fixture adapters ignore it.
      const proof=Object.freeze({claim,expected:Object.freeze({role:asset.role,mime:asset.mime,size:asset.bytes.length,sha256:asset.sha256}),archiveRef:archiveRefs.get(index)??null,guard:gate});
      await gate();
      let bytes=await adapterCall(adapter,'read',location,proof);
      if(bytes===null){
       // Sealed state is a completed local staging receipt, not authority to
       // recreate missing content after completion.
       check(!wasSealed,'sealed-asset-missing');
       await gate();
       await adapterCall(adapter,'putIfAbsent',location,new Uint8Array(asset.bytes),asset.mime,proof);
       bytes=await adapterCall(adapter,'read',location,proof);
      }
      check(bytes instanceof Uint8Array&&bytes.length===asset.bytes.length&&await sha(bytes,cryptoProvider)===asset.sha256,'storage-readback-mismatch');
      if(claim)await journal.refresh(claim);
      const providerRef=typeof adapter.reference==='function'?await adapterCall(adapter,'reference',location,proof):null;
      if(storage==='drive'&&asset.role==='archive'&&providerRef)archiveRefs.set(index,providerRef);
      if(publishVerified)verifiedAssets.push({index,storage,role:asset.role,mime:asset.mime,sha256:asset.sha256,size:bytes.length,location,...(providerRef?{providerRef}: {})});
      if(reservation.state!=='sealed')await ledger.recordReadback(s,r,{index,storage,role:asset.role,bytes});
     }
    }
    await gate();
    ledger.seal(s,r,{writeUnlocked:true});
    const result={...ledger.inspect(s,r),published:false};
    if(claim){
     const sealed=await journal.seal(claim,{verified:result.verified});
     if(publishVerified){
      await gate();
      // Guarded provider publication requires a sealed, current DO lease and
      // immutable publication intent. The legacy local fixture stays unbound.
      // The canonical D1 adapter checks the lease deadline in its atomic batch.
      const publicationFence=publicationIntentHash===null?null:await journal.publicationFence(claim,publicationIntentHash);
      const ownerReviewProofList=[...ownerReviewProofs.values()].filter(x=>x?.approved===true&&x.requestId&&x.identity).map(x=>({requestId:x.requestId,identity:x.identity}));
      const receipt=await publishVerified({actor:s,manifest:structuredClone(m),manifestHash:plan.manifestHash,route:{driveAccountId:routing.driveAccountId,archiveFolderId:routing.archiveFolderId,privateFolderId:routing.privateFolderId},verifiedAssets,...(ownerReviewProofList.length?{ownerReviewProofs:ownerReviewProofList}:{}),...(publicationFence?{publicationFence}:{})});
      // A lost confirmation is retryable, never a public success receipt.
      // D1 unique request key remains authoritative on ambiguous commit.
      if(publicationIntentHash!==null){
       check(receipt?.published===true&&id(receipt.batchId)&&(m.destination==='living'?id(receipt.postId):receipt.postId===null)&&Array.isArray(receipt.photoIds)&&receipt.photoIds.length===m.photos.length&&receipt.photoIds.every(id),'publication-batch-unconfirmed');
       check(await journal.confirmPublication(claim,publicationIntentHash,receipt)===true,'publication-batch-unconfirmed');
      }
      return {...sealed,publication:receipt};
     }
     return sealed;
    }
    return result;
   }finally{try{if(claim)await journal.release(claim);}finally{busy.delete(k);}}
  }
 };
}
