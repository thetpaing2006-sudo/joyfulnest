// Exact approved migration schema fixture plus synthetic Drive, R2 and DO state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {migratedFixture} from './photo-v2-0022-double.mjs';
import {fakeJournalNamespace} from './photo-v2-durable-double.mjs';
import {createPhotoV2DurableJournal,photoV2PublicationIntentHash} from '../worker/src/photo-v2-durable-journal.mjs';
import {createPhotoV2StorageReconciliation} from '../worker/src/photo-v2-storage-reconciliation.mjs';
import {photoKey} from '../worker/src/photo-r2-pilot.js';
const sha=x=>createHash('sha256').update(x).digest('hex');
const enc=s=>new TextEncoder().encode(s);
const NOW=1700000000000;
const folderMime='application/vnd.google-apps.folder';
async function setup(t){
 const {db}=migratedFixture(t),namespace=fakeJournalNamespace(),metadata=new Map(),permissions=new Map(),drive=new Map(),cache=new Map(),journal=new Map(),calls=[];
 const k=(f,a,id)=>JSON.stringify([f,a,id]);
 const reads={prepare(sql){assert.match(sql.trim(),/^(SELECT|WITH)\b/i);return {bind(...args){return {async all(){return {success:true,results:db.prepare(sql).all(...args)};}};}};}};
 const readers={
  driveMetadata(q){calls.push(['meta',q]);return structuredClone(metadata.get(k(q.familyId,q.driveAccountId,q.fileId))??null);},
  drivePermissions(q){calls.push(['acl',q]);return structuredClone(permissions.get(k(q.familyId,q.driveAccountId,q.fileId))??null);},
  driveBytes(q){calls.push(['bytes',q]);return structuredClone(drive.get(k(q.familyId,q.driveAccountId,q.fileId))??null);},
  cacheObject(q){calls.push(['cache',q]);return structuredClone(cache.get(q.key)??null);},
  journalSnapshot(q){calls.push(['journal',q]);const entry=journal.get(JSON.stringify([q.familyId,q.userId,q.requestId]));
   if(!entry)return null;
   const row=entry.data.get('reservation-v1');if(!row)return null;
   // Project existing storage only, no namespace.get or lease refresh.
   const {scope,manifestHash,routeHash,route,expected,publicationIntentHash,sealed,token,expires,allocations,publicationReceipt}=row;
   return structuredClone({scope,manifestHash,routeHash,route,expected,publicationIntentHash,sealed,leaseActive:!!token&&expires>Date.now(),allocations:Object.entries(allocations).map(([assetKey,v])=>({assetKey,...v})),publicationReceipt:publicationReceipt??null});
  }
 };
 for(const f of ['source','target','third']){
  db.prepare('INSERT INTO families(id,name,created_at) VALUES(?,?,?)').run(f,f,'now');
  db.prepare('INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?)').run('user-'+f,f+'@example.test',f,'s','s','now');
  db.prepare("INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES(?,?,?,'parent','now')").run('member-'+f,f,'user-'+f);
  db.prepare('INSERT INTO family_drive_connections(family_id,google_account_email,refresh_token_encrypted,root_folder_id,connected_at,updated_at) VALUES(?,?,?,?,?,?)').run(f,'private-'+f+'@example.test','secret-'+f,'root-'+f,'now','now');
 }
 async function publish(f,{secondary=false,living=false,supplement=true,retain=true,key='request1',n=1}={}){
  const a=secondary?'account-'+f:null,root='root-'+(a??f),archive='archive-folder-'+f,priv='private-folder-'+f,album='album-'+f,owner='owner-'+f,body=living?'family post':'',user='user-'+f,scope=JSON.stringify([f,user,key]),batchId='batch-'+f,postId=living?'post-'+f:null;
  if(a)db.prepare('INSERT INTO family_drive_accounts(id,family_id,google_account_email,refresh_token_encrypted,root_folder_id,connected_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(a,f,a+'@example.test','secret-'+a,root,'now','now');
  for(const [table,folder] of [['photo_v2_private_folders',priv],...(living?[['hub_device_folders',archive]]:[])]){
   db.prepare('INSERT INTO '+table+" VALUES(?,?,?,?,'allocated')").run(f,a,root,folder);
   db.prepare('UPDATE '+table+" SET state='ready' WHERE folder_id=?").run(folder);
  }
  if(!living)db.prepare('INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES(?,?,?,?,?,?,?)').run(album,f,album,archive,'now','now',a);
  const ownerACL={permissions:[{id:owner,type:'user',role:'owner',deleted:false}]};
  for(const [fileId,parentId,appProperties] of [[root,null,{}],[archive,root,{joyfulnestPurpose:'hub-device-folder',familyId:f,driveAccountKey:a?'account:'+a:'primary'}],[priv,root,{joyfulnestPurpose:'photo-v2-private',familyId:f,driveAccountKey:a?'account:'+a:'primary'}]]){
   metadata.set(k(f,a,fileId),{id:fileId,parents:parentId?[parentId]:[],trashed:false,mimeType:folderMime,owners:[{permissionId:owner}],shared:false,appProperties});
   permissions.set(k(f,a,fileId),structuredClone(ownerACL));
  }
  const manifestHash=sha('manifest-'+f),route=[a,archive,priv],routeHash=sha(JSON.stringify(route)),publicationIntentHash=await photoV2PublicationIntentHash(body),expected=n*(supplement?4:3);
  const j=createPhotoV2DurableJournal({enabled:true,namespace,familyId:f}),s={family_id:f,user_id:user};
  const claim=await j.claim(s,key,{manifestHash,routeHash,route,expected,publicationIntentHash});
  const photos=[];
  db.exec('BEGIN');
  try{
   db.prepare('INSERT INTO photo_v2_batches VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(batchId,f,user,key,manifestHash,living?'living':'memory',living?null:album,postId,'family',a,archive,priv,n,'now');
   for(let i=0;i<n;i++){
    const photoId='v2-'+sha([f,user,key,i].join('/')),archiveRef='file-'+f+'-'+i,privateRef=supplement?'private-'+f+'-'+i:null;
    const assets={};
    for(const [role,folder,fileId,mime] of [['archive',archive,archiveRef,'image/jpeg'],...(supplement?[['privateSupplement',priv,privateRef,'application/octet-stream']]:[])]){
     const bytes=enc(role+'-'+photoId),hash=sha(bytes),loc=[f,user,key,i,role].join('/'),assetKey=sha(loc),bindingHash=sha(JSON.stringify([loc,a,root,folder,{role,mime,size:bytes.length,sha256:hash}]));
     await j.pinDriveAllocation(claim,assetKey,bindingHash,fileId);
     metadata.set(k(f,a,fileId),{id:fileId,parents:[folder],trashed:false,mimeType:mime,owners:[{permissionId:owner}],shared:false,size:String(bytes.length),appProperties:{joyfulnestPurpose:'photo-v2',role,binding:bindingHash}});
     permissions.set(k(f,a,fileId),structuredClone(ownerACL));drive.set(k(f,a,fileId),{mime,bytes});
     assets[role]={hash,size:bytes.length};
    }
    for(const kind of ['viewer','thumbnail']){
     const ref=photoKey(f,photoId,kind,archiveRef),mime='image/webp',bytes=enc(kind+'-'+photoId),hash=sha(bytes);
     assets[kind]={ref,hash,mime};
     if(retain){
      db.prepare("INSERT INTO photo_r2_pilot_objects VALUES(?,?,?,?,?,?,'ready',?)").run(ref,f,photoId,kind,bytes.length,archiveRef,NOW+10000);
      cache.set(ref,{size:bytes.length,httpMetadata:{contentType:mime},customMetadata:{sha256:hash},bytes});
     }
    }
    db.prepare('INSERT INTO photo_v2_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(photoId,batchId,f,i,'private caption',archiveRef,assets.archive.hash,assets.archive.size,privateRef,assets.privateSupplement?.hash??null,assets.viewer.ref,assets.viewer.hash,assets.viewer.mime,assets.thumbnail.ref,assets.thumbnail.hash,assets.thumbnail.mime);
    photos.push({photoId,archiveRef,privateRef,viewer:assets.viewer.ref,thumbnail:assets.thumbnail.ref,archiveKey:k(f,a,archiveRef),privateKey:k(f,a,privateRef)});
   }
   if(living)db.prepare("INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,photo_batch_id) VALUES(?,?,?,?,'family','now',?)").run(postId,f,user,body,batchId);
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  await j.seal(claim,{verified:expected});
  await j.confirmPublication(claim,publicationIntentHash,{batchId,postId,photoIds:photos.map(p=>p.photoId)});
  await j.release(claim);
  journal.set(scope,namespace.stores.get('photo-v2:'+sha(scope)));
  return {...photos[0],photos,scope,privFolderKey:k(f,a,priv),archiveFolderKey:k(f,a,archive),rootKey:k(f,a,root),row:()=>journal.get(scope).data.get('reservation-v1')};
 }
 const make=(opts={})=>createPhotoV2StorageReconciliation({enabled:true,fixtureOnly:true,db:reads,sourceFamilyId:'source',targetFamilyId:'target',readers,now:NOW,...opts});
 return {db,namespace,metadata,permissions,drive,cache,journal,calls,publish,make,readers};
}
test('08H.6.3B explicit offline gate, bounded options and empty scope never claim production readiness',async t=>{
 const h=await setup(t);
 for(const opt of [{enabled:false},{fixtureOnly:false},{maxCalls:0},{maxBytes:0},{maxRecords:10001},{readers:{}},{now:NaN}])assert.throws(()=>h.make(opt),/disabled-or-invalid-budget/);
 const r=await h.make().rehearse();assert.equal(r.readerCalls,0);
 for(const k of ['productionReady','recoveryAuthorized','physicalStorageVerified','durableJournalComplete'])assert.equal(r[k],false);
 for(const k of ['unknownDriveInventory','unknownR2Inventory','unknownJournalScopes'])assert.equal(r[k],true);
});
test('08H.6.3B known primary Living and exact inactive secondary Memory pin, multi-photo receipts, no other-family access or writes',async t=>{
 const h=await setup(t),s=await h.publish('source',{living:true,n:2}),tt=await h.publish('target',{secondary:true,supplement:false}),third=await h.publish('third');
 const before=structuredClone(s.row()),targetBefore=structuredClone(tt.row()),count=h.namespace.stores.size;
 h.namespace.restart();const r=await h.make({pageSize:1}).rehearse();
 assert.equal(r.source.folders.verified,1);assert.equal(r.source.archives.verified,2);assert.equal(r.source.privateSupplements.verified,2);
 assert.equal(r.source.viewer.verified,2);assert.equal(r.source.thumbnail.verified,2);assert.equal(r.source.knownJournal.verified,1);
 assert.equal(r.target.archives.verified,1);assert.equal(r.target.privateSupplements.verified,0);assert.equal(r.target.knownJournal.verified,1);
 assert.ok(h.calls.every(([,q])=>['source','target'].includes(q.familyId)&&Object.isFrozen(q)));
 assert.ok(h.calls.filter(([kind,q])=>q.familyId==='target'&&['meta','acl','bytes'].includes(kind)).every(([,q])=>q.driveAccountId==='account-target'));
 assert.equal(h.namespace.stores.size,count);assert.deepEqual(s.row(),before);assert.deepEqual(tt.row(),targetBefore);
 assert.ok(!JSON.stringify(r).includes(third.archiveRef));assert.ok(!JSON.stringify(r).includes(s.privateRef));assert.ok(!JSON.stringify(r).includes('private caption'));assert.ok(!JSON.stringify(r).includes('secret-'));
 assert.equal(r.recoveryAuthorized,false);assert.equal(r.source.blockedBy0022,true);
});
test('08H.6.3B private folder paginated or extra ACL denies all Drive byte reads',async t=>{
 const h=await setup(t),s=await h.publish('source');
 h.permissions.get(s.privFolderKey).nextPageToken='more';
 let r=await h.make().rehearse();assert.equal(r.source.folders.mismatch,1);assert.equal(r.source.archives.skipped,1);assert.equal(r.source.privateSupplements.skipped,1);assert.equal(h.calls.filter(([k])=>k==='bytes').length,0);
 delete h.permissions.get(s.privFolderKey).nextPageToken;
 h.permissions.get(s.privFolderKey).permissions.push({type:'anyone',role:'reader',deleted:false});
 r=await h.make().rehearse();assert.equal(r.source.folders.mismatch,1);assert.equal(h.calls.filter(([k])=>k==='bytes').length,0);
});
test('08H.6.3B private file ACL is independently owner-only; no supplement read on ACL failure',async t=>{
 const h=await setup(t),s=await h.publish('source');
 h.permissions.get(s.privateKey).permissions.push({type:'user',role:'reader',deleted:false,id:'foreign'});
 const r=await h.make().rehearse();assert.equal(r.source.archives.verified,1);assert.equal(r.source.privateSupplements.mismatch,1);
 assert.ok(!h.calls.some(([kind,q])=>kind==='bytes'&&q.fileId===s.privateRef));
});
test('08H.6.3B wrong parent or binding denies Drive read before bytes',async t=>{
 const h=await setup(t),s=await h.publish('source');
 h.metadata.get(s.archiveKey).parents=['foreign'];h.metadata.get(s.privateKey).appProperties.binding='a'.repeat(64);
 const r=await h.make().rehearse();assert.equal(r.source.archives.mismatch,1);assert.equal(r.source.privateSupplements.mismatch,1);assert.equal(r.source.knownJournal.unavailable,1);assert.ok(!h.calls.some(([k])=>k==='bytes'));
});
test('08H.6.3B missing archive, corrupt private bytes and malformed length are not verified',async t=>{
 const h=await setup(t),s=await h.publish('source');
 h.metadata.delete(s.archiveKey);h.drive.get(s.privateKey).bytes[0]^=1;
 let r=await h.make().rehearse();assert.equal(r.source.archives.missing,1);assert.equal(r.source.privateSupplements.mismatch,1);
 h.metadata.get(s.privateKey).size='99999999999999';
 r=await h.make().rehearse();assert.equal(r.source.privateSupplements.mismatch,1);
});
test('08H.6.3B cache absence without ledger is unobserved and unlinked pending row is never read',async t=>{
 const h=await setup(t),s=await h.publish('source',{retain:false});
 const media='v2-'+sha('unknown'),key=photoKey('source',media,'viewer','unknown-drive');
 h.db.prepare("INSERT INTO photo_r2_pilot_objects VALUES(?,?,?,?,?,?,'pending',?)").run(key,'source',media,'viewer',10,'unknown-drive',NOW);
 const r=await h.make().rehearse();assert.equal(r.source.viewer.noLedger,1);assert.equal(r.source.thumbnail.noLedger,1);assert.equal(r.source.unlinkedCacheCandidates,1);assert.equal(r.source.knownJournal.verified,1);
 assert.ok(!h.calls.some(([kind])=>kind==='cache'));
 assert.equal(r.unknownR2Inventory,true);assert.equal(r.durableJournalComplete,false);
});
test('08H.6.3B ready missing or corrupt R2, expired and pending ledger are distinct observations',async t=>{
 const h=await setup(t),s=await h.publish('source');
 h.cache.delete(s.viewer);h.cache.get(s.thumbnail).bytes[0]^=1;
 let r=await h.make().rehearse();assert.equal(r.source.viewer.missing,1);assert.equal(r.source.thumbnail.mismatch,1);
 h.db.prepare('UPDATE photo_r2_pilot_objects SET expires_at=? WHERE object_key=?').run(NOW,s.viewer);
 h.db.prepare("UPDATE photo_r2_pilot_objects SET state='pending' WHERE object_key=?").run(s.thumbnail);
 h.calls.length=0;r=await h.make().rehearse();assert.equal(r.source.viewer.expired,1);assert.equal(r.source.thumbnail.transitional,1);assert.ok(!h.calls.some(([kind])=>kind==='cache'));
});
test('08H.6.3B wrong-family ledger is counted but object is not fetched',async t=>{
 const h=await setup(t),s=await h.publish('source');
 h.db.prepare("UPDATE photo_r2_pilot_objects SET family_id='third' WHERE object_key=?").run(s.viewer);
 const r=await h.make().rehearse();assert.equal(r.source.canonicalCacheLedgerConflicts,1);assert.ok(!h.calls.some(([kind,q])=>kind==='cache'&&q.key===s.viewer));
});
test('08H.6.3B journal route, receipt and binding mismatches fail; missing confirmation and active lease transitional',async t=>{
 const h=await setup(t),s=await h.publish('source'),row=s.row();
 const receipt=structuredClone(row.publicationReceipt);
 row.publicationReceipt={...receipt,photoIds:['foreign']};
 assert.equal((await h.make().rehearse()).source.knownJournal.mismatch,1);
 row.publicationReceipt=null;assert.equal((await h.make().rehearse()).source.knownJournal.transitional,1);
 row.publicationReceipt=receipt;row.token='SECRET-LEASE';row.expires=Date.now()+100000;
 assert.equal((await h.make().rehearse()).source.knownJournal.transitional,1);
 row.token=null;row.expires=0;const first=Object.values(row.allocations)[0];first.bindingHash='f'.repeat(64);
 assert.equal((await h.make().rehearse()).source.knownJournal.mismatch,1);
 row.route[0]='foreign';assert.equal((await h.make().rehearse()).source.knownJournal.mismatch,1);
});
test('08H.6.3B absent known journal stays unknown; never instantiate missing journal or leak errors',async t=>{
 const h=await setup(t),s=await h.publish('source');h.journal.delete(s.scope);
 const size=h.namespace.stores.size;let r=await h.make().rehearse();assert.equal(r.source.knownJournal.missing,1);assert.equal(h.namespace.stores.size,size);
 r=await h.make({readers:{...h.readers,driveMetadata(){throw Error('SECRET-TOKEN');},journalSnapshot(){throw Error('SECRET-JOURNAL');}}}).rehearse();
 assert.equal(r.source.folders.unavailable,1);assert.equal(r.source.knownJournal.unavailable,1);assert.ok(!JSON.stringify(r).includes('SECRET'));
});
test('08H.6.3B disconnected pinned account and cross-family legacy alias do not touch providers for blocked family',async t=>{
 const h=await setup(t),s=await h.publish('source',{secondary:true});
 h.db.prepare("UPDATE family_drive_accounts SET refresh_token_encrypted='' WHERE family_id='source'").run();
 const r=await h.make().rehearse();assert.equal(r.source.canonicalMetadataBlocked,true);assert.equal(r.source.archives.skipped,1);assert.equal(h.calls.length,0);
 h.db.prepare("UPDATE family_drive_accounts SET refresh_token_encrypted='synthetic' WHERE family_id='source'").run();
 h.db.prepare("INSERT INTO family_media(id,family_id,uploaded_by,drive_file_id,file_name,mime_type,media_type,created_at,updated_at) VALUES('foreign','third','user-third',?,'foreign-name','image/jpeg','image','now','now')").run(s.archiveRef);
 assert.equal((await h.make().rehearse()).source.canonicalMetadataBlocked,true);assert.equal(h.calls.length,0);
});
test('08H.6.3B budget exhaustion fails closed; no provider reads on oversized inventory',async t=>{
 const h=await setup(t);await h.publish('source');
 await assert.rejects(h.make({maxRecords:1}).rehearse(),/record-budget/);assert.equal(h.calls.length,0);
 await assert.rejects(h.make({maxCalls:1}).rehearse(),/read-budget/);assert.equal(h.calls.length,1);
 h.calls.length=0;await assert.rejects(h.make({maxBytes:1}).rehearse(),/read-budget/);assert.ok(!h.calls.some(([kind])=>kind==='bytes'));
});
test('08H.6.3B same-count D1 drift during provider read invalidates entire rehearsal',async t=>{
 const h=await setup(t),s=await h.publish('source',{living:true});
 let changed=false;
 await assert.rejects(h.make({readers:{...h.readers,driveMetadata(q){if(!changed){changed=true;h.db.prepare("UPDATE family_hub_posts SET body='edited' WHERE family_id='source'").run();}return h.readers.driveMetadata(q);}}}).rehearse(),/manifest-drift/);
 assert.equal(changed,true);
});
test('08H.6.3B malformed journal allocation or malformed provider ACL is not verified',async t=>{
 const h=await setup(t),s=await h.publish('source');
 const base=h.readers.journalSnapshot;
 let r=await h.make({readers:{...h.readers,journalSnapshot(q){return {...base(q),allocations:[null,null]};}}}).rehearse();
 assert.equal(r.source.knownJournal.mismatch,1);
 h.permissions.set(s.privFolderKey,{permissions:[null]});
 r=await h.make().rehearse();assert.equal(r.source.folders.mismatch,1);
});
test('08H.6.3B archived cache marker suppresses cache read without claiming physical removal',async t=>{
 const h=await setup(t);await h.publish('source');
 h.db.prepare("INSERT INTO photo_r2_pilot_archives VALUES('source','now')").run();
 const r=await h.make().rehearse();assert.equal(r.source.viewer.transitional,1);assert.equal(r.source.thumbnail.transitional,1);
 assert.ok(!h.calls.some(([kind])=>kind==='cache'));assert.equal(r.unknownR2Inventory,true);
});
test('08H.6.3B registry-only allocated folder is a candidate, not deletion authority',async t=>{
 const h=await setup(t);
 h.db.prepare("INSERT INTO photo_v2_private_folders VALUES('source',NULL,'root-source','allocated-private','allocated')").run();
 const r=await h.make().rehearse();assert.equal(r.source.unboundRegistryFolders,1);assert.equal(r.source.canonicalMetadataBlocked,true);assert.equal(r.source.blockedBy0022,true);assert.equal(h.calls.length,0);
});
