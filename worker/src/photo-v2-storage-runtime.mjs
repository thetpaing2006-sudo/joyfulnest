import {inspectDuplicatePreflight} from './photo-v2-duplicate-preflight.mjs';
// 08E integration candidate. Do not register on public routes or deploy.
// Exact account/folder registry + internal Durable Object journal + existing
// guarded provider adapters. A caller must authenticate and explicitly install
// an isolated publication/moderation harness first.
import {createPhotoV2DurableJournal,photoV2PublicationIntentHash} from './photo-v2-durable-journal.mjs';
import {createPhotoV2TargetResolver,createPhotoV2ProviderSession} from '../pilots/hub-device-photos/photo-provider-v2.mjs';
import {createLocalPhotoContextV2} from '../pilots/hub-device-photos/photo-context-v2.local.mjs';
import {createLocalPhotoStorageExecutor} from '../pilots/hub-device-photos/photo-storage-v2.mjs';
import {rejectionPayloadHash} from './photo-v2-rejection-recovery.mjs';

const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const account=x=>x===null||id(x);
const check=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{code});};
const routeOf=x=>[x.driveAccountId,x.archiveFolderId,x.privateFolderId];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Read-only selector. A Memory upload uses its exact current album pin. Living
// Room chooses the current account only for a new request; an ambiguous retry
// uses the already sealed/claimed account, even after an active-account switch.
// Registry tables are append-only except allocated -> ready. Cache verified
// ready rows once per request, not globally; membership and connection/ACL
// gates remain in the existing storage executor/provider.
export function createPhotoV2RegistrySelector({enabled=false,db,familyId,requestId,journal}={}){
 check(enabled===true&&id(familyId)&&id(requestId)&&db?.prepare&&typeof journal?.lookupRoute==='function','provider-registry-disabled');
 let chosen=null,query=null;
 return async(s,q)=>{
  check(s?.family_id===familyId&&id(s.user_id)&&['memory','living'].includes(q?.destination),'provider-registry-scope');
  const fingerprint=JSON.stringify([s.user_id,q.destination,q.albumId??null,q.pinnedAccount??null,q.archiveFolderId??null]);
  if(chosen){check(query===fingerprint,'provider-registry-route-changed');return {...chosen};}
  const previous=await journal.lookupRoute(s,requestId);
  if(previous!==null)check(Array.isArray(previous)&&previous.length===3&&account(previous[0])&&id(previous[1])&&id(previous[2]),'provider-registry-route-changed');
  let selected,archiveFolderId;
  if(q.destination==='memory'){
   check(id(q.albumId)&&account(q.pinnedAccount)&&id(q.archiveFolderId),'provider-album-mismatch');
   selected=q.pinnedAccount;archiveFolderId=q.archiveFolderId;
   if(previous)check(previous[0]===selected&&previous[1]===archiveFolderId,'drive-routing-changed');
  }else if(previous)selected=previous[0];
  else{
   const {results}=await db.prepare('SELECT id FROM family_drive_accounts WHERE family_id=? AND is_active=1 LIMIT 2').bind(familyId).all();
   check(Array.isArray(results)&&results.length<=1&&(!results.length||id(results[0].id)),'provider-active-account-ambiguous');
   selected=results.length?results[0].id:null;
  }
  const p=await db.prepare('SELECT family_id,drive_account_id,root_folder_id,folder_id,state FROM photo_v2_private_folders WHERE family_id=? AND drive_account_id IS ?').bind(familyId,selected).first();
  check(p?.family_id===familyId&&p.drive_account_id===selected&&p.state==='ready'&&id(p.root_folder_id)&&id(p.folder_id)&&p.folder_id!==p.root_folder_id,'provider-private-registry-unavailable');
  if(q.destination==='living'){
   const a=await db.prepare('SELECT family_id,drive_account_id,root_folder_id,folder_id,state FROM hub_device_folders WHERE family_id=? AND drive_account_id IS ?').bind(familyId,selected).first();
   check(a?.family_id===familyId&&a.drive_account_id===selected&&a.state==='ready'&&a.root_folder_id===p.root_folder_id&&id(a.folder_id),'provider-living-registry-unavailable');archiveFolderId=a.folder_id;
  }
  check(id(archiveFolderId)&&new Set([archiveFolderId,p.folder_id,p.root_folder_id]).size===3,'provider-registry-folder-mismatch');
  const value={familyId,driveAccountId:selected,rootFolderId:p.root_folder_id,archiveFolderId,privateFolderId:p.folder_id,requireRegistryAccountTag:true};
  if(previous)check(same(previous,routeOf(value)),'drive-routing-changed');
  chosen=value;query=fingerprint;return {...chosen};
 };
}

export function createScopedPhotoV2StorageRuntime({enabled=false,env,familyId,journalNamespace,decrypt,authorizeGuestAudience=async()=>false,approveArchive,publishVerified,publicationBody=null,oauthFetcher,driveRuntime,checkCapacity,recoveryHistory=false,duplicatePreflightEnabled=false,onOwnerReviewRequired=null,ownerReviewApproval=null}={}){
 check(enabled===true&&id(familyId)&&env?.DB&&journalNamespace&&typeof decrypt==='function'&&typeof approveArchive==='function'&&typeof publishVerified==='function','provider-runtime-disabled');
 return {
  async execute(session,input){
   check(session?.family_id===familyId&&id(session.user_id)&&id(session.session_id)&&id(input?.requestId)&&['owner','family_admin','parent','child'].includes(session.role),'provider-runtime-scope');
   check(publicationBody===null||typeof publicationBody==='string'&&(input.destination==='living'||publicationBody===''),'invalid-publication-body');
   const publicationIntentHash=publicationBody===null?null:await photoV2PublicationIntentHash(publicationBody);
   const journal=createPhotoV2DurableJournal({enabled:true,namespace:journalNamespace,familyId});
   const selectFolders=createPhotoV2RegistrySelector({enabled:true,db:env.DB,familyId,requestId:input.requestId,journal});
   const resolveTarget=createPhotoV2TargetResolver({enabled:true,env,familyId,selectFolders,decrypt,...(oauthFetcher?{oauthFetcher}: {})});
   const providers=createPhotoV2ProviderSession({enabled:true,env,familyId,journal,resolveTarget,driveRuntime,checkCapacity});
   const resolveContext=createLocalPhotoContextV2({enabled:true,db:env.DB,resolveFolders:providers.resolveFolders,requireSession:true,authorizeGuestAudience,recoveryHistory});
   const executor=createLocalPhotoStorageExecutor({enabled:true,resolveContext,drive:providers.drive,cache:providers.cache,journal,approveArchive,publishVerified,publicationIntentHash,
    rejectionFingerprint:()=>rejectionPayloadHash(input,publicationBody??''),
    duplicatePreflight:duplicatePreflightEnabled===true?archiveHashes=>inspectDuplicatePreflight({
     db:env.DB,
     session,
     requestId:input.requestId,
     archiveHashes,
     journal
    }):null,
    allowJpegFallback:true,onOwnerReviewRequired,ownerReviewApproval});
   return executor.execute(session,input);
  }
 };
}
