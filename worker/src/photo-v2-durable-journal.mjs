// 08E candidate: internal Durable Object journal, no public Worker route or
// binding/migration installed. One object per authenticated family/user/request.
// Holds only IDs, hashes, lease state and immutable provider routing.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const KEY='reservation-v1',LEASE=120000,ORIGIN='https://photo-journal.internal';
function scopeOf(s,r){check(id(s?.family_id)&&id(s?.user_id)&&id(r),'invalid-journal-scope');return JSON.stringify([s.family_id,s.user_id,r]);}
function validScope(scope){try{const a=JSON.parse(scope);return Array.isArray(a)&&a.length===3&&a.every(id)&&JSON.stringify(a)===scope;}catch{return false;}}
function routeOf(route){return Array.isArray(route)&&route.length===3&&(route[0]===null||id(route[0]))&&id(route[1])&&id(route[2])&&route[1]!==route[2];}
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
// Canonical wire already trims the post body. Store only a domain-separated
// digest, never the body itself. No intent inference for old unbound claims.
export async function photoV2PublicationIntentHash(body){
 check(typeof body==='string'&&body.trim().length<=5000&&new TextEncoder().encode(body).length<=20000,'invalid-publication-body');
 return hash(JSON.stringify(['photo-v2-publication-intent-v1',body.trim()]));
}
function receiptIdentity(receipt){
 check(receipt&&id(receipt.batchId)&&(receipt.postId===null||id(receipt.postId))&&Array.isArray(receipt.photoIds)&&receipt.photoIds.length>=1&&receipt.photoIds.length<=9&&receipt.photoIds.every(id)&&new Set(receipt.photoIds).size===receipt.photoIds.length,'invalid-publication-receipt');
 return {batchId:receipt.batchId,postId:receipt.postId,photoIds:[...receipt.photoIds]};
}
async function readJson(request){
 check(request.headers.get('content-type')==='application/json'&&request.body,'invalid-journal-request');
 const reader=request.body.getReader(),parts=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;check(n<=8192,'invalid-journal-request');parts.push(value);}return JSON.parse(await new Blob(parts).text());}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const allowed=new Set(['reservation-rejected','invalid-journal-scope','invalid-journal-request','invalid-journal-manifest','reservation-payload-changed','drive-routing-changed','reservation-busy','session-lease-lost','reservation-not-sealable','invalid-provider-allocation','provider-allocation-changed','invalid-publication-receipt','publication-receipt-conflict']);
export class PhotoV2DurableJournal {
 constructor(state,env){this.state=state;this.env=env;}
 async fetch(request){
  try{
   const url=new URL(request.url);
   check(url.origin===ORIGIN&&url.pathname==='/journal'&&request.method==='POST'&&!url.search,'invalid-journal-request');
   const data=await readJson(request);
   check(data&&validScope(data.scope)&&typeof data.operation==='string','invalid-journal-scope');
   const {scope,operation,token,manifestHash,routeHash,expected,route,assetKey,bindingHash,fileId,verified,publicationIntentHash=null,receipt}=data;
   if(operation==='claim'){
    check(sha(manifestHash)&&sha(routeHash)&&Number.isInteger(expected)&&expected>=3&&expected<=36&&routeOf(route)&&(publicationIntentHash===null||sha(publicationIntentHash)),'invalid-journal-manifest');
    check(await hash(JSON.stringify(route))===routeHash,'drive-routing-changed');
   }
   const value=await this.state.storage.transaction(async tx=>{
    const now=Date.now();let row=await tx.get(KEY);
    check(!row||row.scope===scope,'invalid-journal-scope');
    // B2.03: read-only reservation state, no provider references.
    if(operation==='reservation-state'){
     if(!row)return 'unstarted';
     if(row.rejected===true)return 'rejected';
     if(row.publicationReceipt)return 'published';
     if(row.sealed===true)return 'sealed';
     return 'started';
    }
    if(operation==='route'){
     check(row?.rejected!==true,'reservation-rejected');
     return row?.route??null;
    }

    // 7M.67B.4: atomically retire an unstarted request.
    // 7M.67F: immutable rejection recovery metadata.
    if(operation==='rejection-recovery'){
     return row?.rejected===true?row.recovery??null:null;
    }

    // B2.04B: retire only an unstarted duplicate request.
    if(operation==='reject-duplicate-unstarted'){
     const recovery=data.recovery;
     const indices=recovery?.duplicateIndices;

     check(
      recovery?.kind==='duplicate-archive'&&
      sha(recovery.payloadHash)&&
      Array.isArray(indices)&&
      indices.length>=1&&indices.length<=9&&
      indices.every((i,n)=>Number.isInteger(i)&&
       i>=0&&i<9&&(n===0||indices[n-1]<i)),
      'invalid-journal-manifest'
     );

     const receipt={
      kind:'duplicate-archive',
      payloadHash:recovery.payloadHash,
      duplicateIndices:[...indices]
     };

     if(row){
      return row.rejected===true&&
       row.recovery?.kind===receipt.kind&&
       row.recovery?.payloadHash===receipt.payloadHash&&
       JSON.stringify(row.recovery?.duplicateIndices)===
        JSON.stringify(receipt.duplicateIndices);
     }

     await tx.put(KEY,{
      scope,rejected:true,recovery:receipt
     });
     return true;
    }

    if(operation==='reject-unstarted'){
     const recovery=data.recovery??null;

     if(recovery!==null){
      check(
       sha(recovery.payloadHash)&&
       Number.isInteger(recovery.photoIndex)&&
       recovery.photoIndex>=0&&recovery.photoIndex<9&&
       [
        'sexual-content','graphic-violence',
        'child-protection','child-protection-review',
        'uncertain-content','moderation-unavailable',
        'unsupported-image','unsafe-content'
       ].includes(recovery.reason),
       'invalid-journal-manifest'
      );
     }

     if(row){
      if(row.rejected!==true)return false;
      if(recovery===null)return true;

      return row.recovery?.payloadHash===recovery.payloadHash&&
       row.recovery?.photoIndex===recovery.photoIndex&&
       row.recovery?.reason===recovery.reason;
     }

     await tx.put(KEY,{
      scope,rejected:true,
      ...(recovery!==null?{
       recovery:{
        payloadHash:recovery.payloadHash,
        photoIndex:recovery.photoIndex,
        reason:recovery.reason
       }
      }:{})
     });

     return true;
    }
    if(operation==='claim'){
     check(row?.rejected!==true,'reservation-rejected');
     if(!row)row={scope,manifestHash,routeHash,route,expected,publicationIntentHash,sealed:false,token:null,expires:0,allocations:{}};
     check(row.manifestHash===manifestHash&&row.expected===expected&&(row.publicationIntentHash??null)===publicationIntentHash,'reservation-payload-changed');
     check(row.routeHash===routeHash,'drive-routing-changed');
     check(!row.token||row.expires<=now,'reservation-busy');
     row.token=crypto.randomUUID();row.expires=now+LEASE;await tx.put(KEY,row);
     return {scope,token:row.token,sealed:row.sealed};
    }
    if(operation==='release'){
     if(!row||!id(token)||row.token!==token)return false;
     row.token=null;row.expires=0;await tx.put(KEY,row);return true;
    }
    check(row&&id(token)&&row.token===token&&row.expires>now,'session-lease-lost');
    if(operation==='refresh'){row.expires=now+LEASE;await tx.put(KEY,row);return true;}
    if(operation==='seal'){
     check(verified===row.expected,'reservation-not-sealable');row.sealed=true;await tx.put(KEY,row);
     return {state:'sealed',verified,expected:row.expected,productionReady:false,published:false};
    }
    if(operation==='publication-fence'||operation==='publication-confirm'){
     check(row.sealed===true,'reservation-not-sealable');
     check(sha(row.publicationIntentHash)&&row.publicationIntentHash===publicationIntentHash,'reservation-payload-changed');
     if(operation==='publication-fence')return {scope,manifestHash:row.manifestHash,routeHash:row.routeHash,publicationIntentHash,expiresAt:row.expires};
     const identity=receiptIdentity(receipt);
     check(!row.publicationReceipt||JSON.stringify(row.publicationReceipt)===JSON.stringify(identity),'publication-receipt-conflict');
     if(!row.publicationReceipt){row.publicationReceipt=identity;await tx.put(KEY,row);}
     return true;
    }
    if(operation==='find'||operation==='pin'){
     check(sha(assetKey)&&sha(bindingHash),'invalid-provider-allocation');
     const prior=row.allocations[assetKey];
     check(!prior||prior.bindingHash===bindingHash,'provider-allocation-changed');
     if(operation==='find')return prior?.fileId??null;
     check(!row.sealed&&id(fileId),'invalid-provider-allocation');
     if(prior)return prior.fileId;
     check(Object.keys(row.allocations).length<row.expected&&!Object.values(row.allocations).some(a=>a.fileId===fileId),'invalid-provider-allocation');
     row.allocations[assetKey]={bindingHash,fileId};await tx.put(KEY,row);return fileId;
    }
    throw Object.assign(Error('invalid-journal-request'),{code:'invalid-journal-request'});
   });
   return reply({ok:true,value});
  }catch(error){const code=allowed.has(error?.code)?error.code:'journal-unavailable';return reply({ok:false,code},code==='journal-unavailable'?503:409);}
 }
}
// Binding explicitly supplied by a trusted caller. Never expose this journal as
// a public HTTP proxy. Only a bounded per-scope stub is retained in the request.
export function createPhotoV2DurableJournal({enabled=false,namespace,familyId}={}){
 check(enabled===true&&id(familyId)&&typeof namespace?.idFromName==='function'&&typeof namespace?.get==='function','journal-disabled');
 let stub=null,pinned=null;
 async function call(scope,operation,payload={}){
  check(validScope(scope)&&JSON.parse(scope)[0]===familyId,'invalid-journal-scope');
  check(pinned===null||pinned===scope,'invalid-journal-scope');
  if(!stub){pinned=scope;stub=namespace.get(namespace.idFromName('photo-v2:'+await hash(scope)));}
  const response=await stub.fetch(ORIGIN+'/journal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,scope,operation})});
  const body=await response.json();check(response.ok&&body?.ok===true,allowed.has(body?.code)?body.code:'journal-unavailable');return body.value;
 }
 const owned=(claim,op,more={})=>{check(id(claim?.token),'session-lease-lost');return call(claim.scope,op,{token:claim.token,...more});};
 return {
  lookupRoute(s,r){return call(scopeOf(s,r),'route');},
  lookupReservationState(s,r){
   return call(scopeOf(s,r),'reservation-state');
  },
  rejectUnstarted(s,r,recovery=null){
   return call(
    scopeOf(s,r),'reject-unstarted',
    recovery===null?{}:{recovery}
   );
  },
  rejectDuplicateUnstarted(s,r,recovery){
   return call(scopeOf(s,r),
    'reject-duplicate-unstarted',{recovery});
  },
  lookupRejection(s,r){
   return call(scopeOf(s,r),'rejection-recovery');
  },
  claim(s,r,manifest){return call(scopeOf(s,r),'claim',manifest);},
  refresh(claim){return owned(claim,'refresh');},
  seal(claim,{verified}){return owned(claim,'seal',{verified});},
  release(claim){return owned(claim,'release');},
  publicationFence(claim,publicationIntentHash){return owned(claim,'publication-fence',{publicationIntentHash});},
  confirmPublication(claim,publicationIntentHash,receipt){return owned(claim,'publication-confirm',{publicationIntentHash,receipt:receiptIdentity(receipt)});},
  findDriveAllocation(claim,assetKey,bindingHash){return owned(claim,'find',{assetKey,bindingHash});},
  pinDriveAllocation(claim,assetKey,bindingHash,fileId){return owned(claim,'pin',{assetKey,bindingHash,fileId});}
 };
}
