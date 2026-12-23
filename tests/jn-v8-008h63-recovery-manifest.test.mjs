// Approved schema-only fixture; synthetic families and provider IDs, no live DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {migratedFixture} from './photo-v2-0022-double.mjs';
import {createPhotoV2RecoveryManifestRehearsal,photoV2RecoveryKinds} from '../worker/src/photo-v2-recovery-manifest.mjs';
import {photoKey} from '../worker/src/photo-r2-pilot.js';
import {recoveryKinds} from '../worker/src/recovery-kinds.js';
const hash=s=>createHash('sha256').update(s).digest('hex');
function setup(t){
 const m=migratedFixture(t),db=m.db;
 let writes=0,reads=0,afterRead=null;
 const wrap={prepare(sql){
  assert.match(sql.trim(),/^(SELECT|WITH)\b/i,'manifest must be read-only');
  return {bind(...args){return {
   async all(){reads++;const r={success:true,results:db.prepare(sql).all(...args)};if(afterRead)await afterRead(sql,r,args);return r;},
   async run(){writes++;throw Error('unexpected write');}
  };}};
 }};
 const make=(opts={})=>createPhotoV2RecoveryManifestRehearsal({enabled:true,db:wrap,sourceFamilyId:'source',targetFamilyId:'target',...opts});
 for(const f of ['source','target','third']){
  db.prepare('INSERT INTO families(id,name,created_at) VALUES(?,?,?)').run(f,f,'now');
  db.prepare('INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?)').run('user-'+f,f+'@example.test',f,'synthetic','synthetic','now');
  db.prepare("INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES(?,?,?,'parent','now')").run('member-'+f,f,'user-'+f);
  db.prepare('INSERT INTO family_drive_connections(family_id,google_account_email,refresh_token_encrypted,root_folder_id,connected_at,updated_at) VALUES(?,?,?,?,?,?)').run(f,'private-'+f+'@example.test','SECRET-'+f,'root-'+f,'now','now');
 }
 const account=(f,a)=>db.prepare('INSERT INTO family_drive_accounts(id,family_id,google_account_email,refresh_token_encrypted,root_folder_id,connected_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(a,f,a+'@example.test','SECRET-'+a,'root-'+a,'now','now');
 const folder=(f,kind='private',a=null,ready=true)=>{
  const table=kind==='private'?'photo_v2_private_folders':'hub_device_folders',folderId=kind+'-'+(a??f),root='root-'+(a??f);
  db.prepare('INSERT INTO '+table+" VALUES(?,?,?,?,'allocated')").run(f,a,root,folderId);
  if(ready)db.prepare('UPDATE '+table+" SET state='ready' WHERE folder_id=?").run(folderId);
  return folderId;
 };
 const album=(f,key,a=null)=>{
  const albumId=f+'-'+key,folderId='folder-'+albumId;
  db.prepare('INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES(?,?,?,?,?,?,?)').run(albumId,f,albumId,folderId,'now','now',a);
  return {albumId,folderId};
 };
 const provision=(f,a=null,ready=true)=>{
  if(a)account(f,a);
  const privateFolder=folder(f,'private',a,ready),livingFolder=folder(f,'living',a,ready);
  return {privateFolder,livingFolder};
 };
 const publish=(f,key,{destination='memory',a=null,route,album:targetAlbum,supplement=true,audience='family',cache=true,invalidViewer=false}={})=>{
  const batchId='batch-'+f+'-'+key,postId=destination==='living'?'post-'+f+'-'+key:null,photoId='v2-'+hash([f,'user-'+f,key,'0'].join('/')),archive='archive-'+f+'-'+key,priv=supplement?'supplement-'+f+'-'+key:null;
  const viewer=invalidViewer?'invalid-viewer-'+f+'-'+key:photoKey(f,photoId,'viewer',archive),thumbnail=photoKey(f,photoId,'thumbnail',archive);
  db.exec('BEGIN');
  try{
   db.prepare('INSERT INTO photo_v2_batches VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(batchId,f,'user-'+f,key,hash('manifest-'+f+key),destination,destination==='memory'?targetAlbum.albumId:null,postId,audience,a,destination==='memory'?targetAlbum.folderId:route.livingFolder,route.privateFolder,1,'now');
   db.prepare('INSERT INTO photo_v2_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(photoId,batchId,f,0,'caption-'+f,archive,hash(archive),12345,priv,priv?hash(priv):null,viewer,hash(viewer),'image/webp',thumbnail,hash(thumbnail),'image/jpeg');
   if(postId){
    db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,photo_batch_id) VALUES(?,?,?,?,'family','now',?)").run(postId,f,'user-'+f,'body-'+f,batchId);
    if(audience==='guests')db.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_at) VALUES(?,'true','family',?,'now')").run('hub.audience.'+postId,f);
   }
   if(cache)for(const [k,ref,bytes] of [['viewer',viewer,1000],['thumbnail',thumbnail,100]])
    db.prepare("INSERT INTO photo_r2_pilot_objects VALUES(?,?,?,?,?,?,'ready',9999999999999)").run(ref,f,photoId,k,bytes,archive);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  return {batchId,postId,photoId,archive,priv,viewer,thumbnail};
 };
 const reference=(f,p,a)=>db.prepare('INSERT INTO photo_v2_album_refs VALUES(?,?,?,?,?,?)').run(f,a.albumId,p.photoId,'user-'+f,a.folderId,'now');
 const staged=(f,key,state='pending')=>{
  const media='v2-'+hash('staged-'+f+key),drive='staged-drive-'+f+'-'+key,k=photoKey(f,media,'viewer',drive);
  db.prepare('INSERT INTO photo_r2_pilot_objects VALUES(?,?,?,?,?,?,?,?)').run(k,f,media,'viewer',1000,drive,state,0);
  return k;
 };
 return {m,db,make,provision,folder,account,album,publish,reference,staged,afterRead:fn=>afterRead=fn,stats:()=>({reads,writes})};
}
function populate(h){
 const r=h.provision('source'),a=h.album('source','album1'),a2=h.album('source','album2');
 const living=h.publish('source','request1',{destination:'living',route:r,audience:'guests'});
 h.reference('source',living,a);h.reference('source',living,a2);
 const secondary=h.provision('source','secondary1'),sa=h.album('source','secondaryalbum','secondary1');
 const memory=h.publish('source','request2',{a:'secondary1',route:secondary,album:sa,supplement:false,cache:false});
 const tr=h.provision('target'),ta=h.album('target','album1'),tp=h.publish('target','req1',{route:tr,album:ta});
 const other=h.provision('third'),oa=h.album('third','album1'),op=h.publish('third','req1',{route:other,album:oa});
 const staged=h.staged('source','req3');
 return {living,memory,tp,op,staged,a,a2};
}
test('08H.6.3 disabled, ambiguous family scope and malformed paging fail closed',async t=>{
 const h=setup(t);
 assert.throws(()=>createPhotoV2RecoveryManifestRehearsal(),/disabled-or-invalid-scope/);
 for(const opts of [{targetFamilyId:'source'},{sourceFamilyId:'bad family'},{pageSize:101},{maxPages:0}])assert.throws(()=>h.make(opts),/disabled-or-invalid-scope/);
 const m=h.make();
 await assert.rejects(m.readPage('third','photos'),/invalid-recovery-side/);
 await assert.rejects(m.readPage('source','sessions'),/invalid-recovery-page/);
 await assert.rejects(m.readPage('source','photos','not-hex'),/invalid-recovery-page/);
 await assert.rejects(h.make({targetFamilyId:'missing'}).buildIndex(),/recovery-family-unavailable/);
 assert.equal(h.stats().writes,0);
});
test('08H.6.3 empty V2 inventory never authorizes recovery or claims physical/DO verification',async t=>{
 const h=setup(t),m=h.make(),index=await m.buildIndex();
 assert.equal(index.source.blockedBy0022,false);assert.equal(index.target.blockedBy0022,false);
 assert.equal(index.source.counts.batches,0);assert.equal(index.target.counts.photos,0);
 assert.equal(index.productionReady,false);assert.equal(index.recoveryAuthorized,false);
 assert.equal(index.physicalStorageVerified,false);assert.equal(index.durableJournalComplete,false);
 assert.equal(await m.verifyIndex(index),true);assert.equal(h.stats().writes,0);
});
test('08H.6.3 canonical inventory covers both families and exact private/archive/album/cache metadata',async t=>{
 const h=setup(t),p=populate(h),m=h.make(),index=await m.buildIndex();
 const c=index.source.counts,i=index.source.issues;
 assert.deepEqual(c,{batches:2,photos:2,album_refs:2,private_folders:2,living_folders:2,canonical_posts:1,guest_audience:1,album_routes:3,primary_route:1,secondary_routes:1,cache_ledger:3,cache_archive:0});
 assert.equal(index.target.counts.batches,1);assert.equal(index.target.counts.photos,1);
 assert.equal(i.incompleteBatches,0);assert.equal(i.invalidBatchRoutes,0);assert.equal(i.invalidRegistryRoutes,0);assert.equal(i.invalidPostBindings,0);assert.equal(i.invalidAlbumRefs,0);
 assert.equal(i.missingCacheRows,2);assert.equal(i.mismatchedCacheRows,0);assert.equal(i.unmatchedCacheCandidates,1);assert.equal(i.nonReadyCacheRows,1);
 const photos=await m.readPage('source','photos');
 assert.deepEqual(new Set(photos.items.map(x=>x.id)),new Set([p.living.photoId,p.memory.photoId]));
 const photo=photos.items.find(x=>x.id===p.living.photoId);
 assert.equal(photo.private_ref,p.living.priv);assert.equal(photo.archive_ref,p.living.archive);assert.equal(photo.private_sha256,hash(p.living.priv));
 assert.equal((await m.readPage('target','photos')).items[0].id,p.tp.photoId);
 assert.ok(!JSON.stringify(photos).includes(p.op.photoId));
 const route=await m.readPage('source','secondary_routes');assert.deepEqual(route.items,[{id:'secondary1',family_id:'source',root_folder_id:'root-secondary1',is_active:0,connected:1}]);
 const cache=await m.readPage('source','cache_ledger');assert.ok(cache.items.some(x=>x.object_key===p.staged));assert.ok(cache.items.every(x=>x.family_id==='source'));
 assert.equal((await m.readPage('source','guest_audience')).items[0].value_json,'true');
 assert.equal(h.stats().writes,0);
});
test('08H.6.3 bounded composite cursors enumerate saved refs without duplicate or omission',async t=>{
 const h=setup(t),p=populate(h),m=h.make({pageSize:1});
 const first=await m.readPage('source','album_refs');assert.equal(first.items.length,1);assert.ok(first.nextCursor);
 const second=await m.readPage('source','album_refs',first.nextCursor);assert.equal(second.items.length,1);assert.equal(second.nextCursor,null);
 assert.deepEqual(new Set([...first.items,...second.items].map(x=>x.album_id)),new Set([p.a.albumId,p.a2.albumId]));
 assert.notEqual(first.digest,second.digest);
 const idx=await m.buildIndex();assert.equal(idx.source.manifest.album_refs.count,2);assert.equal(idx.source.manifest.album_refs.pages,2);assert.equal(await m.verifyIndex(idx),true);
});
test('08H.6.3 actual content readback detects same-count post edit and cache lease change',async t=>{
 const h=setup(t),p=populate(h),m=h.make(),old=await m.buildIndex();
 h.db.prepare('UPDATE family_hub_posts SET body=? WHERE id=?').run('changed same-count body',p.living.postId);
 assert.equal(await m.verifyIndex(old),false);
 const next=await m.buildIndex();assert.equal(next.source.counts.canonical_posts,old.source.counts.canonical_posts);assert.notEqual(next.source.manifest.canonical_posts.digest,old.source.manifest.canonical_posts.digest);
 h.db.prepare('UPDATE photo_r2_pilot_objects SET expires_at=0 WHERE object_key=?').run(p.living.viewer);
 assert.equal(await m.verifyIndex(next),false);
});
test('08H.6.3 index detects a staging row appearing during paged capture',async t=>{
 const h=setup(t);populate(h);let injected=false;
 h.afterRead((sql,r)=>{if(!injected&&sql.includes('AS cursor_key')&&r.results.length){injected=true;h.staged('source','late');}});
 await assert.rejects(h.make().buildIndex(),/recovery-manifest-(count|inventory)-drift/);
 assert.equal(injected,true);
});
test('08H.6.3 schema drift denies inspection and page capture before inventory reads',async t=>{
 const h=setup(t);h.db.exec('DROP INDEX photo_v2_album');
 const m=h.make();await assert.rejects(m.inspect('source'),/schema-not-ready/);await assert.rejects(m.readPage('source','photos'),/schema-not-ready/);
 assert.equal(h.stats().reads,2);
});
test('08H.6.3 malformed/mismatched cache is reported, not reclassified as a valid owned derivative',async t=>{
 const h=setup(t),p=populate(h),m=h.make();
 h.db.prepare("UPDATE photo_r2_pilot_objects SET family_id='third' WHERE object_key=?").run(p.living.viewer);
 const r=h.provision('target','secondary-target'),a=h.album('target','bad','secondary-target');
 h.publish('target','req2',{route:r,a:'secondary-target',album:a,invalidViewer:true});
 const idx=await m.buildIndex();assert.equal(idx.source.issues.mismatchedCacheRows,1);assert.equal(idx.target.issues.invalidCanonicalCacheRefs,1);
 const page=await m.readPage('source','cache_ledger');assert.ok(!page.items.some(x=>x.object_key===p.living.viewer));
});
test('08H.6.3 incomplete memory batch and disconnected registered folder remain visible as blockers',async t=>{
 const h=setup(t),r=h.provision('source'),a=h.album('source','album');
 h.db.prepare('INSERT INTO photo_v2_batches VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('incomplete','source','user-source','req',hash('incomplete'),'memory',a.albumId,null,'family',null,a.folderId,r.privateFolder,1,'now');
 h.db.prepare("UPDATE family_drive_connections SET refresh_token_encrypted='' WHERE family_id='source'").run();
 const side=await h.make().inspect('source');assert.equal(side.issues.incompleteBatches,1);assert.equal(side.issues.invalidBatchRoutes,1);assert.equal(side.issues.invalidRegistryRoutes,2);assert.equal(side.blockedBy0022,true);
});
test('08H.6.3 allocated registry alone blocks legacy recovery; both family sides remain guarded',async t=>{
 const h=setup(t);h.provision('target',null,false);
 const r=await h.make().buildIndex();assert.equal(r.source.blockedBy0022,false);assert.equal(r.target.blockedBy0022,true);assert.equal(r.target.issues.allocatedFolders,2);
 const insert=h.db.prepare("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES(?,?,?,?,?,0,'now','now','now')");
 assert.throws(()=>insert.run('r1','i1','user-source','source','target'),/reconciliation required/);
 assert.throws(()=>insert.run('r2','i2','user-target','target','source'),/reconciliation required/);
 assert.deepEqual(recoveryKinds,['albums','media','posts','comments','reactions']);
});
test('08H.6.3 page budget fails closed, no partial index can be treated as complete',async t=>{
 const h=setup(t);populate(h);
 await assert.rejects(h.make({pageSize:1,maxPages:2}).buildIndex(),/recovery-manifest-page-budget/);
 assert.equal(h.stats().writes,0);
});
test('08H.6.3 recovery job on otherwise legacy-only families and cache archive marker remain read-only observations',async t=>{
 const h=setup(t);
 h.db.exec("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES('r1','i1','user-source','source','target',0,'now','now','now'); INSERT INTO photo_r2_pilot_archives VALUES('source','now')");
 const r=await h.make().buildIndex();
 assert.equal(r.source.issues.recoveryJobs,1);assert.equal(r.target.issues.recoveryJobs,1);assert.equal(r.source.counts.cache_archive,1);
 assert.equal(r.recoveryAuthorized,false);assert.equal(h.stats().writes,0);
});
test('08H.6.3 cross-family legacy Drive alias is reported without exporting the foreign media row',async t=>{
 const h=setup(t),p=populate(h),m=h.make();
 h.db.prepare("INSERT INTO family_media(id,family_id,uploaded_by,drive_file_id,file_name,mime_type,media_type,created_at,updated_at) VALUES(?,?,?,?,'foreign-private-name','image/jpeg','image','now','now')").run('foreign-media','third','user-third',p.living.archive);
 const side=await m.inspect('source');assert.equal(side.issues.crossFamilyLegacyAliasCollisions,1);assert.equal(side.issues.legacyAliasCollisions,0);
 const index=await m.buildIndex();assert.equal(index.source.issues.crossFamilyLegacyAliasCollisions,1);
 assert.ok(!JSON.stringify(index).includes('foreign-media'));assert.ok(!JSON.stringify(index).includes('foreign-private-name'));
 assert.equal(await m.verifyIndex({...index,digest:'f'.repeat(64)}),false);
});

test('P8A3 opt-in requires metadata table; legacy index unchanged',async t=>{
 const s=setup(t);assert.equal((await s.make().buildIndex()).version,2);
 await assert.rejects(s.make({includeMetadata:true}).buildIndex());
});
test('P8A3 metadata coverage and same-count readback drift',async t=>{
 const s=setup(t);const {readFileSync}=await import('node:fs');
 s.db.exec(readFileSync(new URL('../worker/migrations/0024_photo_v2_metadata.sql',import.meta.url),'utf8'));
 const route=s.provision('source'),album=s.album('source','meta');
 const p=s.publish('source','meta',{route,album});
 s.db.prepare("INSERT INTO photo_v2_metadata(photo_id,family_id,archive_sha256,place_name,place_source,location_hidden,updated_at) VALUES(?,?,?,'ရန်ကုန်','manual',1,'now')").run(p.photoId,'source',hash(p.archive));
 const r=s.make({includeMetadata:true,pageSize:1});const i=await r.buildIndex();
 assert.equal(i.version,3);assert.equal(i.source.manifest.metadata.count,1);assert.equal(i.target.manifest.metadata.count,0);assert.equal(i.recoveryAuthorized,false);assert.equal(i.physicalStorageVerified,false);
 assert.equal((await r.readPage('source','metadata')).items[0].location_hidden,1);
 assert.equal(await r.verifyIndex(i),true);
 s.db.prepare("UPDATE photo_v2_metadata SET place_name='changed' WHERE photo_id=?").run(p.photoId);
 assert.equal(await r.verifyIndex(i),false);assert.equal(s.stats().writes,0);
});
