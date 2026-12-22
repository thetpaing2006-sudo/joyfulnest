// 08F isolated R2 lifecycle candidate. No public endpoint, scheduler, Drive
// download or automatic physical regeneration. Renew only retained verified
// bytes; exact regeneration planning requires trusted private renderer.
import {storagePolicy} from './storage-policy.js';
import {createPhotoV2CacheReader} from '../pilots/hub-device-photos/photo-provider-v2.mjs';
import {validV2DisplayProof} from './photo-v2-edge-cache.mjs';
import {cleanDisplayWebp,displayDimensions} from '../../assets/js/v8/photo-display-derivatives.mjs';
import {inspectRasterHeader} from '../../assets/js/v8/photo-archive.mjs';
import {cleanMetadataFreeDisplayJpeg} from '../../assets/js/v8/photo-exif.mjs';
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');

export function createPhotoV2CacheRenewal({enabled=false,env,familyId,clock=Date.now}={}){
 if(enabled!==true)throw Error('cache-renewal-disabled');
 const read=createPhotoV2CacheReader({enabled:true,env,familyId});
 return async (proof,revalidate)=>{
  if(!validV2DisplayProof(proof)||proof.familyId!==familyId||proof.expiresAt>clock()||typeof revalidate!=='function'||await revalidate()!==true)return null;
  // Reader reserves 1 R2 read; bytes and hash independently validated.
  const blob=await read(proof);if(!blob||await revalidate()!==true)return null;
  const policy=await storagePolicy(env);
  if(!policy.cacheWrites)return null;
  const now=clock(),ttl=(proof.kind==='thumbnail'?policy.thumbnailHours:policy.viewerHours)*3600000;
  const updated=await env.DB.prepare(`UPDATE photo_r2_pilot_objects SET expires_at=?
   WHERE object_key=? AND family_id=? AND media_id=? AND kind=? AND drive_file_id=? AND bytes=?
    AND state='ready' AND expires_at=? AND expires_at<=?
    AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?)`)
   .bind(now+ttl,proof.key,familyId,proof.photoId,proof.kind,proof.driveFileId,proof.size,proof.expiresAt,now,familyId).run();
  return Number(updated.meta?.changes)===1?blob:null;
 };
}

// A trusted caller may rehearse regeneration from the private canonical JPEG.
// Never return the archive, private supplement or a changed derivative. A
// different encoder can produce different bytes: those require a reviewed
// versioned metadata swap, not silent mutation of the canonical SHA-256.
export function createExactV2RegenerationPlanner({enabled=false,readArchive,renderCandidate}={}){
 if(enabled!==true||typeof readArchive!=='function'||typeof renderCandidate!=='function')throw Error('regeneration-disabled');
 return async({proof,archive,revalidate}={})=>{
  if(!validV2DisplayProof(proof)||!archive||archive.familyId!==proof.familyId||archive.photoId!==proof.photoId||archive.driveFileId!==proof.driveFileId||archive.mime!=='image/jpeg'||!sha(archive.sha256)||!Number.isSafeInteger(archive.size)||archive.size<=0||archive.size>2000000||typeof revalidate!=='function'||await revalidate()!==true)return null;
  const source=await readArchive(archive);
  if(!(source instanceof Blob)||source.type!=='image/jpeg'||source.size!==archive.size||await revalidate()!==true)return null;
  const bytes=new Uint8Array(await source.arrayBuffer());if(await digest(bytes)!==archive.sha256)return null;
  const header=inspectRasterHeader(bytes,'jpeg');
  const target=displayDimensions(header.width,header.height,proof.kind==='viewer'?1600:320);
  const candidate=await renderCandidate(source,{kind:proof.kind,mime:proof.mime,...target});
  if(!(candidate instanceof Blob)||candidate.type!==proof.mime||candidate.size<=0||candidate.size>2000000||await revalidate()!==true)return null;
  const raw=new Uint8Array(await candidate.arrayBuffer());
  const clean=proof.mime==='image/webp'?cleanDisplayWebp(raw,target):cleanMetadataFreeDisplayJpeg(raw,target);
  if(clean.bytes.length!==proof.size||await digest(clean.bytes)!==proof.sha256)return {status:'requires-version-review',productionReady:false};
  if(await revalidate()!==true)return null;
  return {status:'verified-exact-candidate',blob:new Blob([clean.bytes],{type:proof.mime}),productionReady:false};
 };
}
