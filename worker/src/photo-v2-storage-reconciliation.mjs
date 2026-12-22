// 08H.6.3B: offline, read-only physical reconciliation rehearsal.
// Trusted synthetic readers only. No env/bucket/namespace, OAuth, production
// route, budget mutation, repair, deletion, or enumeration of unknown scopes.
import {createPhotoV2RecoveryManifestRehearsal} from './photo-v2-recovery-manifest.mjs';
import {photoV2PublicationIntentHash} from './photo-v2-durable-journal.mjs';
import {photoKey} from './photo-r2-pilot.js';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=(ok,code)=>{if(!ok)throw Error(code);};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const json=x=>JSON.stringify(canonical(x));
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
const digest=s=>sha(new TextEncoder().encode(s));
const chain=x=>digest(json(x));
const positive=(n,limit)=>Number.isSafeInteger(n)&&n>0&&n<=limit;
const cap={archive:2000000,privateSupplement:152+65526+8*1024*1024,viewer:600000,thumbnail:80000};
const kinds=['batches','photos','private_folders','living_folders','album_routes','primary_route','secondary_routes','cache_ledger','cache_archive'];
const folderMime='application/vnd.google-apps.folder';
const parent=(m,f)=>Array.isArray(m?.parents)&&m.parents.length===1&&m.parents[0]===f;
const owner=m=>Array.isArray(m?.owners)&&m.owners.length===1&&id(m.owners[0]?.permissionId)?m.owners[0].permissionId:null;
const props=(m,p)=>Object.entries(p).every(([k,v])=>m?.appProperties?.[k]===v);
const acl=(a,o)=>a&&!a.nextPageToken&&Array.isArray(a.permissions)&&a.permissions.length===1&&a.permissions[0]?.id===o&&a.permissions[0].type==='user'&&a.permissions[0].role==='owner'&&(a.permissions[0].deleted===false||a.permissions[0].deleted===undefined);
const accountTag=a=>a===null?'primary':'account:'+a;
const statuses=['verified','missing','mismatch','unavailable','skipped','noLedger','transitional','expired'];
const counts=()=>Object.fromEntries(statuses.map(k=>[k,0]));
const UNSAFE=['incompleteBatches','invalidBatchRoutes','invalidRegistryRoutes','allocatedFolders','invalidPhotoBindings','invalidPostBindings','invalidAlbumRefs','legacyAliasCollisions','crossFamilyLegacyAliasCollisions','recoveryJobs'];
const by=(rows,key)=>new Map(rows.map(r=>[r[key],r]));
const same=(a,b)=>json(a)===json(b);
const requiredReaders=['driveMetadata','drivePermissions','driveBytes','cacheObject','journalSnapshot'];
// Reader contract: frozen exact scope arguments. null = explicitly confirmed
// absence, throw = unavailable; malformed result = never verified.
// driveMetadata/drivePermissions use Drive v3 shapes; driveBytes returns
// {mime,bytes:Uint8Array}; cacheObject uses R2 metadata + Uint8Array bytes.
// journalSnapshot returns a projected known row (see fixture contract), not
// token/credentials, and does not instantiate a missing object.
export function createPhotoV2StorageReconciliation({enabled=false,fixtureOnly=false,db,sourceFamilyId,targetFamilyId,readers,now,maxRecords=1000,maxCalls=2000,maxBytes=64*1024*1024,pageSize=100,maxPages=1000}={}){
 check(enabled===true&&fixtureOnly===true&&requiredReaders.every(k=>typeof readers?.[k]==='function')&&Number.isSafeInteger(now)&&now>=0&&positive(maxRecords,10000)&&positive(maxCalls,10000)&&positive(maxBytes,256*1024*1024),'storage-reconciliation-disabled-or-invalid-budget');
 const manifest=createPhotoV2RecoveryManifestRehearsal({enabled,db,sourceFamilyId,targetFamilyId,pageSize,maxPages});
 return Object.freeze({async rehearse(){
  const index=await manifest.buildIndex();
  let records=0,calls=0,bytes=0;
  // Check captured page chain against the first index, then independently
  // re-read the complete manifest after readback. No snapshot/ABA guarantee.
  const inventories={};
  for(const side of ['source','target']){
   const f=index[side].familyId,inv={};
   for(const kind of kinds){
    check(records+index[side].counts[kind]<=maxRecords,'storage-reconciliation-record-budget');
    let cursor='',pages=0,rows=[],d=await chain(['jn-photo-v2-recovery-chain-v1',side,f,kind,pageSize]);
    do{
     check(++pages<=maxPages,'storage-reconciliation-page-budget');
     const page=await manifest.readPage(side,kind,cursor);
     const {digest:pageDigest,...content}=page;
     check(page.side===side&&page.familyId===f&&page.kind===kind&&page.cursor===cursor&&page.items.every(r=>r.family_id===f)&&await chain(['jn-photo-v2-recovery-page-v1',content])===pageDigest,'storage-reconciliation-manifest-drift');
     records+=page.items.length;check(records<=maxRecords,'storage-reconciliation-record-budget');
     rows.push(...page.items);d=await chain([d,pageDigest]);cursor=page.nextCursor;
    }while(cursor!==null);
    check(same({count:rows.length,pages,digest:d},index[side].manifest[kind]),'storage-reconciliation-manifest-drift');
    inv[kind]=rows;
   }
   inventories[side]=inv;
  }
  // Reserve worst-case read size before issuing a byte-bearing call. No live
  // storage budget or provider SDK is used. Reject oversized fixture results.
  async function read(kind,args,limit=0){
   check(calls<maxCalls&&bytes+limit<=maxBytes,'storage-reconciliation-read-budget');
   calls++;bytes+=limit;
   try{return {value:await readers[kind](Object.freeze({...args,...(limit?{maxBytes:limit}:{})}))};}
   catch{return {failed:true};}
  }
  const observation=(r,valid)=>r.failed?'unavailable':r.value===null?'missing':valid(r.value)?'verified':'mismatch';
  async function folders(route,b){
   const base={familyId:route.familyId,driveAccountId:route.driveAccountId,rootFolderId:route.rootFolderId};
   const folder=async folderId=>read('driveMetadata',{...base,fileId:folderId});
   const root=await folder(route.rootFolderId),archive=await folder(route.archiveFolderId),priv=await folder(route.privateFolderId);
   const valid=(m,f)=>m?.id===f&&m.trashed===false&&m.mimeType===folderMime&&!m.driveId&&owner(m)!==null;
   for(const [r,f] of [[root,route.rootFolderId],[archive,route.archiveFolderId],[priv,route.privateFolderId]]){
    const s=observation(r,m=>valid(m,f));if(s!=='verified')return {status:s};
   }
   const o=owner(root.value);
   if(owner(archive.value)!==o||owner(priv.value)!==o||!parent(archive.value,route.rootFolderId)||!parent(priv.value,route.rootFolderId)||
      priv.value.shared!==false||!props(priv.value,{joyfulnestPurpose:'photo-v2-private',familyId:route.familyId,driveAccountKey:accountTag(route.driveAccountId)})||
      (b.destination==='living'&&!props(archive.value,{joyfulnestPurpose:'hub-device-folder',familyId:route.familyId,driveAccountKey:accountTag(route.driveAccountId)})))return {status:'mismatch'};
   const a=await read('drivePermissions',{...base,fileId:route.privateFolderId});
   return {status:observation(a,v=>acl(v,o)),owner:o};
  }
  async function drive(route,b,p,role,ownership){
   const privateFile=role==='privateSupplement',fileId=privateFile?p.private_ref:p.archive_ref,expectedHash=privateFile?p.private_sha256:p.archive_sha256,
    folderId=privateFile?route.privateFolderId:route.archiveFolderId,mime=privateFile?'application/octet-stream':'image/jpeg';
   if(!id(fileId)||!hash(expectedHash)||(!privateFile&&!positive(p.archive_bytes,cap.archive)))return {status:'mismatch'};
   const args={familyId:route.familyId,driveAccountId:route.driveAccountId,rootFolderId:route.rootFolderId,folderId,fileId};
   const r=await read('driveMetadata',args);
   let binding,size;
   const s=observation(r,m=>{
    size=typeof m?.size==='string'&&/^[1-9]\d{0,7}$/.test(m.size)?Number(m.size):NaN;
    return m?.id===fileId&&m.trashed===false&&!m.driveId&&m.mimeType===mime&&parent(m,folderId)&&owner(m)===ownership&&
      positive(size,cap[role])&&(privateFile?m.shared===false:size===p.archive_bytes);
   });
   if(s!=='verified')return {status:s};
   const key=[b.family_id,b.user_id,b.request_id,p.position,role].join('/');
   binding=await digest(JSON.stringify([key,route.driveAccountId,route.rootFolderId,folderId,{role,mime,size,sha256:expectedHash}]));
   if(!props(r.value,{joyfulnestPurpose:'photo-v2',role,binding}))return {status:'mismatch'};
   const allocation={assetKey:await digest(key),bindingHash:binding,fileId};
   if(privateFile){
    const a=await read('drivePermissions',args),aStatus=observation(a,v=>acl(v,ownership));
    if(aStatus!=='verified')return {status:aStatus,allocation};
   }
   const data=await read('driveBytes',args,size);
   if(data.failed||data.value===null)return {status:data.failed?'unavailable':'missing',allocation};
   const v=data.value;
   const good=v?.mime===mime&&v.bytes instanceof Uint8Array&&v.bytes.length===size&&await sha(v.bytes)===expectedHash;
   return {status:good?'verified':'mismatch',allocation};
  }
  async function cache(f,p,kind,ledger,archived){
   const key=p[kind+'_ref'],expectedHash=p[kind+'_sha256'],mime=p[kind+'_mime'];
   if(!id(p.archive_ref)||!/^v2-[a-f0-9]{64}$/.test(p.id)||key!==photoKey(f,p.id,kind,p.archive_ref)||!hash(expectedHash)||!['image/jpeg','image/webp'].includes(mime))return 'mismatch';
   const row=ledger.get(key);
   if(!row)return 'noLedger'; // not a claim of physical absence
   if(row.family_id!==f||row.media_id!==p.id||row.kind!==kind||row.drive_file_id!==p.archive_ref||!positive(row.bytes,cap[kind])||!Number.isSafeInteger(row.expires_at))return 'mismatch';
   if(archived||['pending','deleting'].includes(row.state))return 'transitional';
   if(row.state!=='ready')return 'mismatch';
   if(row.expires_at<=now)return 'expired';
   const r=await read('cacheObject',{familyId:f,mediaId:p.id,key,kind},row.bytes);
   if(r.failed||r.value===null)return r.failed?'unavailable':'missing';
   const v=r.value;
   return v?.size===row.bytes&&v.httpMetadata?.contentType===mime&&v.customMetadata?.sha256===expectedHash&&v.bytes instanceof Uint8Array&&v.bytes.length===row.bytes&&await sha(v.bytes)===expectedHash?'verified':'mismatch';
  }
  async function journal(b,photos,route,allocations){
   const scope=JSON.stringify([b.family_id,b.user_id,b.request_id]);
   const r=await read('journalSnapshot',{familyId:b.family_id,userId:b.user_id,requestId:b.request_id});
   if(r.failed||r.value===null)return r.failed?'unavailable':'missing';
   const v=r.value,expectedRoute=[route.driveAccountId,route.archiveFolderId,route.privateFolderId];
   const expectedAssets=photos.length*3+photos.filter(p=>p.private_ref!==null).length;
   if(!v||v.scope!==scope||v.manifestHash!==b.manifest_hash||!same(v.route,expectedRoute)||v.routeHash!==await digest(JSON.stringify(expectedRoute))||v.expected!==expectedAssets||typeof v.leaseActive!=='boolean'||!hash(v.publicationIntentHash)||
      (b.destination==='memory'&&v.publicationIntentHash!==await photoV2PublicationIntentHash(''))||!Array.isArray(v.allocations)||v.allocations.length!==expectedAssets-photos.length*2||!v.allocations.every(x=>x&&hash(x.assetKey)&&hash(x.bindingHash)&&id(x.fileId)))return 'mismatch';
   const expected= [];
   for(const p of photos)for(const role of ['archive',...(p.private_ref!==null?['privateSupplement']:[])]){
    const assetKey=await digest([b.family_id,b.user_id,b.request_id,p.position,role].join('/'));
    expected.push({assetKey,fileId:role==='archive'?p.archive_ref:p.private_ref});
   }
   const actual=by(v.allocations,'assetKey');
   if(actual.size!==expected.length||!expected.every(x=>actual.get(x.assetKey)?.fileId===x.fileId&&hash(actual.get(x.assetKey)?.bindingHash)))return 'mismatch';
   if(!allocations.every(x=>actual.get(x.assetKey)?.bindingHash===x.bindingHash))return 'mismatch';
   if(typeof v.sealed!=='boolean')return 'mismatch';
   if(v.leaseActive||!v.sealed||v.publicationReceipt===null)return 'transitional';
   if(!same(v.publicationReceipt,{batchId:b.id,postId:b.post_id,photoIds:photos.map(p=>p.id)}))return 'mismatch';
   // A matching receipt alone cannot establish the private binding when file
   // metadata was absent, nor reconstruct original Living Room body intent.
   return allocations.length===expected.length?'verified':'unavailable';
  }
  const reports={};
  for(const side of ['source','target']){
   const f=index[side].familyId,inv=inventories[side],issues=index[side].issues;
   const report={familyId:f,folders:counts(),archives:counts(),privateSupplements:counts(),viewer:counts(),thumbnail:counts(),knownJournal:counts(),
    unlinkedCacheCandidates:issues.unmatchedCacheCandidates,canonicalCacheLedgerConflicts:issues.mismatchedCacheRows,missingCacheLedgerCandidates:issues.missingCacheRows,
    canonicalMetadataBlocked:UNSAFE.some(k=>issues[k]>0),blockedBy0022:index[side].blockedBy0022};
   reports[side]=report;
   const ledger=by(inv.cache_ledger,'object_key'),photosByBatch=new Map(),plans=[];
   for(const p of inv.photos){if(!photosByBatch.has(p.batch_id))photosByBatch.set(p.batch_id,[]);photosByBatch.get(p.batch_id).push(p);}
   // Validate every batch before any fixture provider reads for this family.
   // Recheck the captured registry rows, not just the aggregate diagnostics.
   for(const b of inv.batches){
    const photos=(photosByBatch.get(b.id)??[]).sort((a,c)=>a.position-c.position);
    const route=[...inv.primary_route,...inv.secondary_routes].find(r=>(r.id??null)===b.drive_account_id&&r.connected===1);
    const pinned={familyId:f,driveAccountId:b.drive_account_id,rootFolderId:route?.root_folder_id,archiveFolderId:b.archive_folder_id,privateFolderId:b.private_folder_id};
    const registryMatch=(r,folder)=>r.family_id===f&&r.drive_account_id===b.drive_account_id&&r.root_folder_id===pinned.rootFolderId&&r.folder_id===folder&&r.state==='ready';
    const exactRegistry=inv.private_folders.some(r=>registryMatch(r,b.private_folder_id))&&
      (b.destination==='living'?inv.living_folders.some(r=>registryMatch(r,b.archive_folder_id)):
       b.destination==='memory'&&inv.album_routes.some(r=>r.id===b.album_id&&r.family_id===f&&r.drive_account_id===b.drive_account_id&&r.drive_folder_id===b.archive_folder_id&&r.deletion_state==='active'));
    let canonical=exactRegistry&&[f,b.id,b.user_id,b.request_id,pinned.rootFolderId,b.archive_folder_id,b.private_folder_id].every(id)&&hash(b.manifest_hash)&&(b.drive_account_id===null||id(b.drive_account_id))&&new Set([pinned.rootFolderId,b.archive_folder_id,b.private_folder_id]).size===3&&positive(b.photo_count,9)&&photos.length===b.photo_count;
    if(canonical)for(let i=0;i<photos.length;i++)if(photos[i].position!==i||photos[i].id!=='v2-'+await digest([f,b.user_id,b.request_id,i].join('/')))canonical=false;
    if(!canonical)report.canonicalMetadataBlocked=true;
    plans.push({b,photos,pinned});
   }
   report.unboundPhotos=inv.photos.filter(p=>!plans.some(x=>x.b.id===p.batch_id)).length;
   report.unboundRegistryFolders=[...inv.private_folders,...inv.living_folders].filter(r=>!plans.some(x=>x.b.drive_account_id===r.drive_account_id&&(x.b.private_folder_id===r.folder_id||x.b.archive_folder_id===r.folder_id))).length;
   if(report.unboundPhotos)report.canonicalMetadataBlocked=true;
   for(const {b,photos,pinned} of plans){
    if(report.canonicalMetadataBlocked){
     report.folders.skipped++;report.knownJournal.skipped++;
     for(const p of photos){report.archives.skipped++;if(p.private_ref!==null)report.privateSupplements.skipped++;report.viewer.skipped++;report.thumbnail.skipped++;}
     continue;
    }
    const folder=await folders(pinned,b);report.folders[folder.status]++;
    const allocations=[];
    for(const p of photos){
     for(const [role,counter] of [['archive','archives'],...(p.private_ref!==null?[['privateSupplement','privateSupplements']]:[])]){
      const d=folder.status==='verified'?await drive(pinned,b,p,role,folder.owner):{status:'skipped'};
      report[counter][d.status]++;if(d.allocation)allocations.push(d.allocation);
     }
     report.viewer[await cache(f,p,'viewer',ledger,inv.cache_archive.length>0)]++;
     report.thumbnail[await cache(f,p,'thumbnail',ledger,inv.cache_archive.length>0)]++;
    }
    report.knownJournal[await journal(b,photos,pinned,allocations)]++;
   }
  }
  check(await manifest.verifyIndex(index),'storage-reconciliation-manifest-drift');
  return {version:1,fixtureOnly:true,manifestDigest:index.digest,...reports,records,readerCalls:calls,reservedReadBytes:bytes,
   productionReady:false,recoveryAuthorized:false,physicalStorageVerified:false,durableJournalComplete:false,
   unknownDriveInventory:true,unknownR2Inventory:true,unknownJournalScopes:true,originalLivingIntentUnreconstructed:true};
 }});
}
