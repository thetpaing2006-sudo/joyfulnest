// 7M.67F: bind rejection recovery to exact upload contents.

const check=(ok,code)=>{
 if(!ok)throw Object.assign(Error(code),{code});
};

const hash=async bytes=>Array.from(
 new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
 x=>x.toString(16).padStart(2,'0')
).join('');

export async function rejectionPayloadHash(input,body=''){
 check(input?.version===2,'invalid-recovery-payload');
 check(['living','memory'].includes(input.destination),'invalid-recovery-payload');
 check(typeof body==='string'&&body.length<=5000,'invalid-recovery-payload');
 check(Array.isArray(input.photos)&&input.photos.length>=1&&input.photos.length<=9,'invalid-recovery-payload');

 let total=0;
 const photos=[];

 for(const p of input.photos){
  check(typeof p.caption==='string'&&p.caption.length<=300,'invalid-recovery-payload');

  const assets=[];

  for(const role of ['archive','supplement','viewer','thumbnail']){
   const blob=p[role];

   if(role==='supplement'&&blob===null){
    assets.push([role,null]);
    continue;
   }

   check(blob instanceof Blob,'invalid-recovery-payload');

   total+=blob.size;
   check(total<=32*1024*1024,'batch-byte-limit');

   assets.push([
    role,
    blob.type,
    blob.size,
    await hash(await blob.arrayBuffer())
   ]);
  }

  photos.push([p.caption,assets]);
 }

 return hash(new TextEncoder().encode(JSON.stringify([
  'photo-v2-rejection-recovery-v1',
  input.version,
  input.requestId,
  input.destination,
  input.albumId??null,
  input.audience,
  body,
  photos
 ])));
}
