// Source-only audit. Existing migration text is evaluated in an ephemeral
// :memory: SQLite database. Never accepts a DB path or connects to Cloudflare.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const read=f=>readFileSync(new URL(f,root),'utf8');
export function reconstructPhotoSourceSchema({shared=false,photoGallery=false}={}){
 const db=new DatabaseSync(':memory:');const files=[];
 function load(f){
  let sql=read(f);
  // Local schema rehearsal only; the checked-in migration remains untouched.
  if(photoGallery===true&&['schema.sql','migrations/0011_family_hub_posts.sql'].includes(f)){
   const original='body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),';
   if(!sql.includes(original))throw Error('Photo-only schema baseline changed');
   sql=sql.replace(original,"body TEXT NOT NULL CHECK (length(body) BETWEEN 0 AND 5000),\n  photo_batch_id TEXT UNIQUE,");
   // SQLite table constraints follow column declarations.
   if(!sql.includes('  deleted_at TEXT\n);'))throw Error('Photo-only schema tail changed');
   sql=sql.replace('  deleted_at TEXT\n);','  deleted_at TEXT,\n  CHECK(length(body)>=1 OR photo_batch_id IS NOT NULL)\n);');
  }
  db.exec(sql);files.push(f);
 }
 function numbered(dir){for(const f of readdirSync(new URL(dir+'/',root)).filter(x=>/^\d.*\.sql$/.test(x)&&!(dir==='migrations'&&(/^002[2348]_/.test(x)))).sort())load(dir+'/'+f);}
 try{
  load('schema.sql');numbered('migrations');
  for(const f of ['family-persons-foundation.sql','memory-conversations.sql','universal-notifications.sql','memory-upload-notifications.sql','event-outbox.sql','primary-family-constraint.sql','shard-foundation.sql','room-storage-recovery.sql'])load('migrations/'+f);
  numbered('email-migrations');
  if(shared)for(const f of ['staging-schema.sql','hub-device-memory-intent-draft.sql','hub-device-shared-media-draft.sql','hub-device-new-album-draft.sql','hub-device-deletion-draft.sql','hub-device-shared-stage-draft.sql'])load('pilots/hub-device-photos/'+f);
  return {db,files};
 }catch(e){db.close();throw e;}
}
export function inspectPhotoSourceSchema(db){
 const columns=name=>db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map(r=>r.name);
 const has=(name,required)=>required.every(k=>columns(name).includes(k));
 const sql=name=>db.prepare('SELECT sql FROM sqlite_schema WHERE name=?').get(name)?.sql||'';
 return {
  localOnly:true,productionReady:false,
  reusable:{
   memoryMedia:has('family_media',['id','family_id','album_id','drive_file_id','uploaded_by','moderation_status','mime_type','caption','photo_date']),
   albumRouting:has('family_memory_albums',['family_id','drive_account_id','drive_folder_id','deletion_state']),
   uploadSession:has('memory_upload_sessions',['id','family_id','user_id','album_id','drive_folder_id','status','expires_at']),
   cacheMetadata:has('photo_r2_pilot_objects',['object_key','family_id','media_id','kind','bytes','drive_file_id','state','expires_at']),
   primaryGuard:/WHERE role <> 'guest' AND status IN/.test(sql('idx_family_members_one_primary')),
   recoveryLock:has('family_recovery_jobs',['source_family_id','target_family_id'])
  },
  gaps:{
   // These are checked for explicit v2 roles/columns, not a claim that no other
   // representation could be designed. Keep the current schema unchanged.
   privateSupplementPointer:!columns('family_media').includes('private_supplement_drive_file_id'),
   v2SessionBinding:!has('memory_upload_sessions',['manifest_hash','route_hash','lease_token','lease_until']),
   legacyHubArchiveLimits:/250000/.test(sql('hub_device_photos'))&&/1280/.test(sql('hub_device_photos')),
   cacheIsNotArchive:true
  },
  foreignKeyViolations:db.prepare('PRAGMA foreign_key_check').all().length
 };
}
