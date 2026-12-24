const ID=/^[A-Za-z0-9_-]{1,128}$/;
const SHA=/^[a-f0-9]{64}$/;
const MAX_BYTES=8454286;

function check(ok,code){
 if(!ok)throw Object.assign(Error(code),{code});
}

function key(familyId,requestId,sha256){
 check(ID.test(familyId||''),'invalid-review-family');
 check(ID.test(requestId||''),'invalid-review-request');
 check(SHA.test(sha256||''),'invalid-review-hash');
 return `private-owner-review/v1/${familyId}/${requestId}/${sha256}`;
}

async function digest(bytes){
 return Array.from(
  new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
  b=>b.toString(16).padStart(2,'0')
 ).join('');
}

export function createOwnerReviewStaging(bucket){
 check(bucket&&typeof bucket.get==='function'&&
  typeof bucket.put==='function',
  'review-storage-unavailable');

 async function read(identity){
  const k=key(identity.familyId,identity.requestId,identity.sha256);
  const obj=await bucket.get(k);
  if(!obj)return null;

  check(Number.isSafeInteger(identity.size)&&
   identity.size>0&&identity.size<=MAX_BYTES&&
   obj.size===identity.size,
   'review-storage-size-mismatch');

  const bytes=new Uint8Array(await obj.arrayBuffer());

  check(bytes.length===identity.size&&
   await digest(bytes)===identity.sha256,
   'review-storage-integrity-failed');

  return bytes;
 }

 async function stage(identity,bytes){
  check(bytes instanceof Uint8Array&&
   bytes.length>0&&bytes.length<=MAX_BYTES&&
   bytes.length===identity.size,
   'invalid-review-bytes');

  check(await digest(bytes)===identity.sha256,
   'review-storage-integrity-failed');

  const k=key(identity.familyId,identity.requestId,identity.sha256);

  if(await read(identity))return {verified:true,reused:true};

  await bucket.put(k,bytes,{
   onlyIf:{etagDoesNotMatch:'*'},
   httpMetadata:{
    contentType:'application/octet-stream',
    cacheControl:'private, no-store'
   }
  });

  check(await read(identity),'review-storage-readback-failed');

  return {verified:true,reused:false};
 }

 async function remove(identity){
  const k=key(
   identity.familyId,
   identity.requestId,
   identity.sha256
  );

  check(
   typeof bucket.delete==='function',
   'review-storage-delete-unavailable'
  );

  const existing=await bucket.get(k);

  if(!existing)
   return {verified:true,alreadyAbsent:true};

  await bucket.delete(k);

  check(
   !(await bucket.get(k)),
   'review-storage-delete-readback-failed'
  );

  return {verified:true,alreadyAbsent:false};
 }

 return Object.freeze({stage,read,remove});
}
