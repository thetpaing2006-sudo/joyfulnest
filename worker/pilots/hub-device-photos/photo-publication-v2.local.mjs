// Disposable Node SQLite experiment only: creates its own :memory: DB.
// No production migration, no Worker import, no real provider IDs or images.
import {randomUUID,createHash} from 'node:crypto';
import {photoKey} from '../../src/photo-r2-pilot.js';
import {reconstructPhotoSourceSchema} from './photo-schema-audit.local.mjs';
import {installLocalGallerySchema,createLocalGalleryV2} from './photo-gallery-v2.local.mjs';
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const role=x=>['owner','family_admin','parent','child'].includes(x);
// Candidate logical shape (experiment, not approved D1 DDL). One batch and
// one canonical photo row per physical archive; existing album/post/outbox
// are referenced, no family_media alias or legacy hub_device claim.
export function createLocalPhotoPublicationFixture({enabled=false,providerReferences=false,galleryIntegration=false,readCache=null,renewCache=null}={}){
 check(enabled===true,'local-publication-disabled');
 const {db}=reconstructPhotoSourceSchema({shared:true,photoGallery:galleryIntegration===true});
 db.exec(`
  CREATE TABLE local_v2_batches (
   id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id),
   user_id TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,
   manifest_hash TEXT NOT NULL, destination TEXT NOT NULL CHECK(destination IN ('memory','living')),
   album_id TEXT REFERENCES family_memory_albums(id), post_id TEXT UNIQUE REFERENCES family_hub_posts(id) DEFERRABLE INITIALLY DEFERRED,
   audience TEXT NOT NULL CHECK(audience IN ('family','guests')),
   drive_account_id TEXT REFERENCES family_drive_accounts(id), archive_folder_id TEXT NOT NULL,
   private_folder_id TEXT NOT NULL, photo_count INTEGER NOT NULL CHECK(photo_count BETWEEN 1 AND 9),
   created_at TEXT NOT NULL,
   UNIQUE(family_id,user_id,request_id), UNIQUE(id,family_id),
   CHECK(archive_folder_id<>private_folder_id),
   CHECK((destination='memory' AND album_id IS NOT NULL AND post_id IS NULL AND audience='family')
     OR (destination='living' AND album_id IS NULL AND post_id IS NOT NULL))
  );
  CREATE TABLE local_v2_photos (
   id TEXT PRIMARY KEY,batch_id TEXT NOT NULL,family_id TEXT NOT NULL,
   position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),caption TEXT NOT NULL CHECK(length(caption)<=300),
   archive_ref TEXT NOT NULL UNIQUE,archive_sha256 TEXT NOT NULL,archive_bytes INTEGER NOT NULL CHECK(archive_bytes BETWEEN 1 AND 2000000),
   private_ref TEXT UNIQUE,private_sha256 TEXT,
   viewer_ref TEXT NOT NULL UNIQUE,viewer_sha256 TEXT NOT NULL,viewer_mime TEXT NOT NULL,
   thumbnail_ref TEXT NOT NULL UNIQUE,thumbnail_sha256 TEXT NOT NULL,thumbnail_mime TEXT NOT NULL,
   FOREIGN KEY(batch_id,family_id) REFERENCES local_v2_batches(id,family_id),
   UNIQUE(batch_id,position),UNIQUE(family_id,archive_sha256),
   CHECK((private_ref IS NULL)=(private_sha256 IS NULL))
  );
  CREATE INDEX local_v2_album ON local_v2_batches(family_id,album_id,created_at);
 `);
 if(galleryIntegration===true)installLocalGallerySchema(db);
 const getMember=db.prepare(`SELECT m.role,m.status,u.status AS user_status,
  (SELECT COUNT(*) FROM family_members p WHERE p.user_id=m.user_id AND p.role<>'guest' AND p.status IN ('active','suspended')) AS primaries,
  (SELECT value_json FROM app_settings WHERE key='auth.permissions.'||m.family_id||'.'||m.user_id AND scope='platform') AS permissions
  FROM family_members m JOIN users u ON u.id=m.user_id
  JOIN sessions s ON s.user_id=m.user_id AND s.family_id=m.family_id AND s.id=? AND s.expires_at>?
  WHERE m.family_id=? AND m.user_id=?`);
 function member(s,now){
  if(!s||!id(s.session_id)||!id(s.family_id)||!id(s.user_id))return null;
  const m=getMember.get(s.session_id,now,s.family_id,s.user_id);
  return m&&m.status==='active'&&m.user_status==='active'&&m.role===s.role?m:null;
 }
 function permitted(m,d){
  if(!['parent','child'].includes(m.role)||m.permissions===null)return true;
  try{const denied=JSON.parse(m.permissions).denied??[];return Array.isArray(denied)&&!denied.includes('memoryUpload')&&(d!=='living'||!denied.includes('hubPost'));}catch{return false;}
 }
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 const publicPhotos=batch=>db.prepare('SELECT id AS photoId,position,caption FROM local_v2_photos WHERE batch_id=? ORDER BY position').all(batch);
 const old=db.prepare('SELECT * FROM local_v2_batches WHERE family_id=? AND user_id=? AND request_id=?');
 const activeAlbum=db.prepare("SELECT id,drive_account_id,drive_folder_id FROM family_memory_albums WHERE family_id=? AND id=? AND deletion_state='active'");
 // Trusted local executor callback, never an HTTP endpoint. Locations are
 // synthetic fixture storage keys; real provider IDs must be verified later.
 function publishVerified(snapshot,{body=''}={}){
  const {actor:s,manifest:m,manifestHash,route:r,verifiedAssets:assets}=snapshot??{};
  check(m?.version===2&&m.familyId===s?.family_id&&m.userId===s?.user_id&&id(m.requestId)&&hash(manifestHash)&&r&&id(r.archiveFolderId)&&id(r.privateFolderId)&&r.archiveFolderId!==r.privateFolderId&&(r.driveAccountId===null||id(r.driveAccountId)),'invalid-publication-proof');
  check(m.destination==='memory'?id(m.albumId)&&m.audience==='family'&&body==='':m.destination==='living'&&m.albumId===null&&['family','guests'].includes(m.audience)&&typeof body==='string'&&(galleryIntegration===true||body.trim().length>=1)&&body.trim().length<=5000,'invalid-publication-destination');
  check(Array.isArray(m.photos)&&m.photos.length>=1&&m.photos.length<=9&&Array.isArray(assets),'incomplete-publication-proof');
  const byKey=new Map();for(const a of assets){const k=JSON.stringify([a.index,a.storage,a.role]);check(!byKey.has(k),'duplicate-publication-asset');byKey.set(k,a);}
  let count=0;
  const photos=m.photos.map((p,index)=>{
   const required=(storage,role,optional=false)=>{
    const entries=p[storage].filter(x=>x.role===role);if(optional&&entries.length===0)return null;
    const a=byKey.get(JSON.stringify([index,storage,role])),want=entries[0],key=[m.familyId,m.userId,m.requestId,String(index),role].join('/');
    check(entries.length===1&&a&&a.location?.key===key&&a.sha256===want.sha256&&hash(a.sha256)&&a.size===want.size&&a.mime===want.mime,'incomplete-publication-proof');
    if(storage==='drive')check(a.location.accountId===r.driveAccountId&&a.location.folderId===(role==='privateSupplement'?r.privateFolderId:r.archiveFolderId),'publication-route-mismatch');
    else check(a.location.familyId===m.familyId,'publication-route-mismatch');
    count++;return a;
   };
   check(typeof p.caption==='string'&&p.caption.length<=300,'invalid-publication-caption');
   const out={caption:p.caption,archive:required('drive','archive'),private:required('drive','privateSupplement',true),viewer:required('cache','viewer'),thumbnail:required('cache','thumbnail')};
   if(providerReferences===true){
    const photoId='v2-'+createHash('sha256').update([m.familyId,m.userId,m.requestId,String(index)].join('/')).digest('hex');
    check(id(out.archive.providerRef)&&(!out.private||id(out.private.providerRef)&&out.private.providerRef!==out.archive.providerRef)&&out.viewer.providerRef===photoKey(m.familyId,photoId,'viewer',out.archive.providerRef)&&out.thumbnail.providerRef===photoKey(m.familyId,photoId,'thumbnail',out.archive.providerRef),'provider-publication-reference-mismatch');
    out.photoId=photoId;
   }
   return out;
  });
  check(count===assets.length,'unexpected-publication-asset');
  return tx(()=>{
   const now=new Date().toISOString(),a=member(s,now);
   check(a&&role(a.role)&&a.primaries===1&&permitted(a,m.destination),'publication-not-authorized');
   check(!db.prepare('SELECT 1 FROM family_recovery_jobs WHERE source_family_id=? OR target_family_id=? LIMIT 1').get(m.familyId,m.familyId),'publication-recovery-lock');
   if(m.destination==='memory'){
    const album=activeAlbum.get(m.familyId,m.albumId);
    check(album&&album.drive_account_id===r.driveAccountId&&album.drive_folder_id===r.archiveFolderId,'publication-album-changed');
   }
   const conn=r.driveAccountId===null?db.prepare('SELECT 1 FROM family_drive_connections WHERE family_id=?').get(m.familyId):db.prepare('SELECT 1 FROM family_drive_accounts WHERE family_id=? AND id=?').get(m.familyId,r.driveAccountId);
   check(conn,'publication-account-changed');
   const prior=old.get(m.familyId,m.userId,m.requestId);
   const receipt=(b,reused)=>({localOnly:true,published:true,batchId:b.id,postId:b.post_id,photoIds:publicPhotos(b.id).map(x=>x.photoId),reused});
   if(prior){
    check(prior.manifest_hash===manifestHash&&prior.destination===m.destination&&prior.album_id===m.albumId&&prior.audience===m.audience&&prior.drive_account_id===r.driveAccountId&&prior.archive_folder_id===r.archiveFolderId&&prior.private_folder_id===r.privateFolderId&&publicPhotos(prior.id).length===prior.photo_count,'publication-payload-changed');
    if(providerReferences===true){
     const stored=db.prepare('SELECT id,archive_ref,private_ref,viewer_ref,thumbnail_ref FROM local_v2_photos WHERE batch_id=? ORDER BY position').all(prior.id);
     check(stored.every((x,i)=>x.id===photos[i].photoId&&x.archive_ref===photos[i].archive.providerRef&&x.private_ref===(photos[i].private?.providerRef??null)&&x.viewer_ref===photos[i].viewer.providerRef&&x.thumbnail_ref===photos[i].thumbnail.providerRef),'provider-publication-reference-mismatch');
    }
    if(prior.post_id){const post=db.prepare('SELECT body,deleted_at FROM family_hub_posts WHERE id=? AND family_id=?').get(prior.post_id,m.familyId);check(post&&!post.deleted_at&&post.body===body.trim(),'publication-payload-changed');}
    return receipt(prior,true);
   }
   const batchId=randomUUID(),postId=m.destination==='living'?randomUUID():null;
   db.prepare('INSERT INTO local_v2_batches VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(batchId,m.familyId,m.userId,m.requestId,manifestHash,m.destination,m.albumId,postId,m.audience,r.driveAccountId,r.archiveFolderId,r.privateFolderId,photos.length,now);
   const insert=db.prepare('INSERT INTO local_v2_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
   for(let i=0;i<photos.length;i++){
    const p=photos[i];
    check(!db.prepare('SELECT 1 FROM local_v2_photos WHERE family_id=? AND archive_sha256=?').get(m.familyId,p.archive.sha256),'duplicate-publication-archive');
    const ref=a=>a?(providerReferences===true?a.providerRef:a.location.key):null;
    insert.run(p.photoId??randomUUID(),batchId,m.familyId,i,p.caption,ref(p.archive),p.archive.sha256,p.archive.size,ref(p.private),p.private?.sha256??null,ref(p.viewer),p.viewer.sha256,p.viewer.mime,ref(p.thumbnail),p.thumbnail.sha256,p.thumbnail.mime);
   }
   if(postId){
    if(galleryIntegration===true)db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,updated_at,photo_batch_id) VALUES(?,?,?,?,'family',?,?,?)").run(postId,m.familyId,m.userId,body.trim(),now,now,batchId);
    else db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,updated_at) VALUES(?,?,?,?,'family',?,?)").run(postId,m.familyId,m.userId,body.trim(),now,now);
    if(m.audience==='guests')db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,'true','family',?,?,?)").run('hub.audience.'+postId,m.familyId,m.userId,now);
   }
   db.prepare('INSERT INTO event_outbox(id,family_id,actor_user_id,event_type,resource_id,created_at,available_at) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),m.familyId,m.userId,postId?'family_post':'memory_upload',postId??m.albumId+':'+m.userId+':'+batchId,now,now);
   return receipt({id:batchId,post_id:postId},false);
  });
 }
 function listAlbum(s,albumId){
  const a=member(s,new Date().toISOString());if(!a||!role(a.role)||a.primaries!==1||!activeAlbum.get(s.family_id,albumId))return [];
  return db.prepare(`SELECT p.id AS photoId,p.position,p.caption FROM local_v2_photos p
   JOIN local_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
   WHERE b.destination='memory' AND b.family_id=? AND b.album_id=? ORDER BY b.created_at DESC,p.position LIMIT 100`).all(s.family_id,albumId);
 }
 function listPost(s,postId){
  const a=member(s,new Date().toISOString());if(!a||(a.role!=='guest'&&(!role(a.role)||a.primaries!==1)))return [];
  const b=db.prepare(`SELECT b.id FROM local_v2_batches b JOIN family_hub_posts p ON p.id=b.post_id AND p.family_id=b.family_id
   JOIN users u ON u.id=p.author_user_id AND u.status='active'
   JOIN family_members m ON m.user_id=p.author_user_id AND m.family_id=p.family_id AND m.status='active' AND m.role<>'guest'
   WHERE b.family_id=? AND b.post_id=? AND p.deleted_at IS NULL AND p.visibility='family'
   AND (?=0 OR (b.audience='guests' AND EXISTS(SELECT 1 FROM app_settings x WHERE x.key='hub.audience.'||p.id AND x.family_id=p.family_id AND x.scope='family' AND x.value_json='true')))`).get(s.family_id,postId,a.role==='guest'?1:0);
  return b?publicPhotos(b.id):[];
 }
 const gallery=galleryIntegration===true?createLocalGalleryV2({db,member,permitted,tx,readCache,renewCache,providerReferences,listPost}):null;
 return {db,publishVerified,listAlbum,listPost,close:()=>db.close(),...(gallery?{gallery}:{})};
}
