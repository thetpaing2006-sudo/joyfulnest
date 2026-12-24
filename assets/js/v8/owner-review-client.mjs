const ROOT='/api/family/owner-review';
const ID=/^[A-Za-z0-9_-]{1,128}$/;
const STATUSES=new Set([
 'pending','approved','rejected',
 'expired','cleaned','all'
]);

function validId(id){
 if(typeof id!=='string'||!ID.test(id))
  throw Error('invalid-owner-review-id');
 return encodeURIComponent(id);
}

export function createOwnerReviewClient({
 fetcher=globalThis.fetch.bind(globalThis)
}={}){
 async function request(path,options={}){
  const response=await fetcher(path,{
   ...options,
   credentials:'same-origin',
   cache:'no-store',
   redirect:'error',
   headers:{
    Accept:'application/json',
    ...options.headers
   }
  });

  if(!response.ok){
   const error=Error('owner-review-request-failed');
   error.status=response.status;
   throw error;
  }

  return response.json();
 }

 async function list(status='pending'){
  if(!STATUSES.has(status))
   throw Error('invalid-owner-review-status');

  const data=await request(
   ROOT+'?status='+encodeURIComponent(status)
  );

  if(!Array.isArray(data?.requests)||
     data.requests.length>100)
   throw Error('invalid-owner-review-response');

  return data.requests;
 }

 async function get(requestId){
  const data=await request(
   ROOT+'/'+validId(requestId)
  );

  if(!data?.request||
     data.request.requestId!==requestId)
   throw Error('invalid-owner-review-response');

  return data.request;
 }

 async function preview(requestId,{signal}={}){
  const response=await fetcher(
   ROOT+'/'+validId(requestId)+'/preview',
   {
    method:'GET',
    credentials:'same-origin',
    cache:'no-store',
    redirect:'error',
    headers:{Accept:'image/jpeg'},
    signal
   }
  );

  if(!response.ok){
   const error=Error('owner-review-preview-failed');
   error.status=response.status;
   throw error;
  }

  if(response.headers.get('Content-Type')!=='image/jpeg')
   throw Error('invalid-review-preview-type');

  const maxBytes=8454286;

  const declared=response.headers.get('Content-Length');

  if(declared!==null&&
     (!/^[0-9]+$/.test(declared)||
      Number(declared)<1||
      Number(declared)>maxBytes))
   throw Error('invalid-review-preview-size');

  if(!response.body)
   throw Error('invalid-review-preview-body');

  const reader=response.body.getReader();
  const chunks=[];
  let size=0;

  try{
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;

    if(size>maxBytes)
     throw Error('invalid-review-preview-size');

    chunks.push(value);
   }
  }finally{
   await reader.cancel().catch(()=>{});
   reader.releaseLock();
  }

  if(size<4||(declared!==null&&Number(declared)!==size))
   throw Error('invalid-review-preview-size');

  const blob=new Blob(chunks,{type:'image/jpeg'});
  const head=new Uint8Array(await blob.slice(0,2).arrayBuffer());
  const tail=new Uint8Array(await blob.slice(-2).arrayBuffer());

  if(head[0]!==255||head[1]!==216||
     tail[0]!==255||tail[1]!==217)
   throw Error('invalid-review-preview-jpeg');

  return blob;
 }

 async function decide(requestId,decision,decisionId){
  const path=ROOT+'/'+validId(requestId);

  if(!['approved','rejected'].includes(decision))
   throw Error('invalid-owner-review-decision');

  validId(decisionId);

  const result=await request(path,{
   method:'PATCH',
   headers:{
    'Content-Type':'application/json'
   },
   body:JSON.stringify({
    decision,
    decisionId
   })
  });

  if(typeof result?.reused!=='boolean'||
     result.request?.requestId!==requestId||
     result.request?.status!==decision||
     result.request?.decisionId!==decisionId||
     typeof result.request?.familyId!=='string'||
     !ID.test(result.request.familyId))
   throw Error('invalid-owner-review-decision-response');

  return result;
 }

 return Object.freeze({list,get,preview,decide});
}
