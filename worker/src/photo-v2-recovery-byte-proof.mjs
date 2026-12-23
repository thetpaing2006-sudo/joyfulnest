// P8BC-R2: bounded read-only verification of a private backup copy.
// Caller must supply trusted server-side backup routing; never accept it from HTTP.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=x=>{if(!x)throw Error('backup-proof-denied');};
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
export async function verifyRecoveryBackupCopy({enabled=false,familyId,photo,backup,token,fetcher=fetch,maxBytes=32*1024*1024}={}){
 try{
  check(enabled===true&&id(familyId)&&photo?.family_id===familyId&&id(photo.id)&&backup?.familyId===familyId&&backup.photoId===photo.id&&id(backup.folderId)&&id(backup.ownerPermissionId)&&typeof token==='string'&&token.length>0&&Number.isSafeInteger(maxBytes)&&maxBytes>0&&maxBytes<=32*1024*1024);
  const assets=[['archive',photo.archive_ref,photo.archive_sha256,photo.archive_bytes],['private',photo.private_ref,photo.private_sha256,null]];
  check(id(backup.archiveId)&&id(backup.privateId)&&backup.archiveId!==backup.privateId&&assets.every(([,ref,h])=>id(ref)&&sha(h))&&photo.archive_ref!==photo.private_ref&&[backup.archiveId,backup.privateId].every(x=>!assets.some(a=>a[1]===x)));
  const get=async(file,suffix)=>{const r=await fetcher('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(file)+suffix,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)});check(r.ok);return r;};
  const privateFile=async(file)=>{
   const m=await (await get(file,'?fields=id,parents,trashed,size')).json();
   check(m.id===file&&m.trashed===false&&Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===backup.folderId&&typeof m.size==='string'&&/^\d+$/.test(m.size));
   const p=await (await get(file,'/permissions?fields=nextPageToken,permissions(id,type,role,deleted)&pageSize=100')).json();
   check(!p.nextPageToken&&Array.isArray(p.permissions)&&p.permissions.length===1&&p.permissions[0].id===backup.ownerPermissionId&&p.permissions[0].type==='user'&&p.permissions[0].role==='owner'&&p.permissions[0].deleted!==true);
   const n=Number(m.size);check(Number.isSafeInteger(n)&&n>0&&n<=maxBytes);return n;
  };
  for(const [kind,,expected,size] of assets){
   const file=backup[kind+'Id'],n=await privateFile(file);check(size===null||size===n);
   const r=await get(file,'?alt=media');check(r.body);const reader=r.body.getReader();const bytes=new Uint8Array(n);let offset=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;check(offset+value.length<=n);bytes.set(value,offset);offset+=value.length;}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   check(offset===n&&await hash(bytes)===expected&&await privateFile(file)===n);
  }
  return {status:'bytes-verified',archiveBytesVerified:true,privateMetadataVerified:true,cleanupAuthorized:false,recoveryAuthorized:false};
 }catch{return {status:'denied',cleanupAuthorized:false,recoveryAuthorized:false};}
}
