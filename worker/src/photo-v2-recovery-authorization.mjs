// STAB-004 P.8B/C: internal authorization preflight only. No mutation or public route.
// Dependencies must be trusted server adapters, never request-supplied callbacks.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const requireOK=(v)=>{if(!v)throw Error('recovery-authorization-denied');};
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const digest=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canon(x))))),b=>b.toString(16).padStart(2,'0')).join('');
export async function preparePhotoV2Recovery({enabled=false,scope,adapters}={}){
 try{
  requireOK(enabled===true&&scope&&['jobId','sourceFamilyId','targetFamilyId','actorId','sessionId','requestId'].every(k=>id(scope[k]))&&scope.sourceFamilyId!==scope.targetFamilyId);
  const s=Object.freeze(Object.fromEntries(['jobId','sourceFamilyId','targetFamilyId','actorId','sessionId','requestId'].map(k=>[k,scope[k]])));
  const {readAuthority,readIndex,readBackupProof,readJournal}=adapters||{};
  requireOK([readAuthority,readIndex,readBackupProof,readJournal].every(f=>typeof f==='function'));
  const authority=async()=>{const a=await readAuthority(s);requireOK(a?.jobId===s.jobId&&a.sourceFamilyId===s.sourceFamilyId&&a.targetFamilyId===s.targetFamilyId&&a.actorId===s.actorId&&a.sessionId===s.sessionId&&a.activeOwner===true&&a.acceptedInvitation===true&&a.sourceMembers===0&&a.sourcePendingWrites===0&&a.targetPendingWrites===0&&a.conflictingJobs===0&&a.sourceAccessClosed===true&&a.legacyGuardsIntact===true&&id(a.lockToken));return a.lockToken;};
  const lock=await authority();
  const index=await readIndex(s);
  requireOK(index?.version===3&&index.source?.familyId===s.sourceFamilyId&&index.target?.familyId===s.targetFamilyId&&hash(index.digest));
  for(const side of [index.source,index.target]){
   requireOK(side.issues&&Object.values(side.issues).every(n=>n===0)&&side.manifest?.metadata&&side.counts&&Object.keys(side.counts).length>0);
   for(const [k,n] of Object.entries(side.counts)){const m=side.manifest[k];requireOK(Number.isSafeInteger(n)&&n>=0&&m?.count===n&&Number.isSafeInteger(m.pages)&&m.pages>=1&&hash(m.digest));}
  }
  requireOK(index.source.counts.batches>0);
  const proof=await readBackupProof(s);
  requireOK(proof?.jobId===s.jobId&&proof.sourceFamilyId===s.sourceFamilyId&&proof.targetFamilyId===s.targetFamilyId&&proof.indexDigest===index.digest&&proof.lockToken===lock&&hash(proof.backupDigest)&&proof.archiveBytesVerified===true&&proof.privateMetadataVerified===true&&proof.durableJournalComplete===true&&proof.privateStorage===true&&proof.readbackVerified===true);
  const key=await digest(['jn-p8bc',s.jobId,s.sourceFamilyId,s.targetFamilyId,s.actorId,s.requestId,index.digest,proof.backupDigest,lock]);
  const journal=await readJournal(s);
  requireOK(journal===null||(journal?.key===key&&['prepared','completed'].includes(journal.state)));
  requireOK(await authority()===lock);
  requireOK((await readIndex(s))?.digest===index.digest);
  // No deletion permit: atomic lock/journal persistence and provider fencing are not in this source bundle.
  return Object.freeze({status:journal?.state==='completed'?'already-completed':'preflight-verified',key,recoveryAuthorized:false,cleanupAuthorized:false});
 }catch{return Object.freeze({status:'denied',recoveryAuthorized:false,cleanupAuthorized:false});}
}
