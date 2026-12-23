import test from 'node:test';import assert from 'node:assert/strict';
import {preparePhotoV2Recovery as run} from '../worker/src/photo-v2-recovery-authorization.mjs';
const h='a'.repeat(64);function fixture(){const scope={jobId:'j',sourceFamilyId:'s',targetFamilyId:'t',actorId:'a',sessionId:'ss',requestId:'r'};const authority={...scope,activeOwner:true,acceptedInvitation:true,sourceMembers:0,sourcePendingWrites:0,targetPendingWrites:0,conflictingJobs:0,sourceAccessClosed:true,legacyGuardsIntact:true,lockToken:'lock'};const side=familyId=>({familyId,issues:{bad:0},counts:{batches:1,metadata:1},manifest:{batches:{count:1,pages:1,digest:h},metadata:{count:1,pages:1,digest:h}}});const index={version:3,source:side('s'),target:side('t'),digest:h};const proof={...scope,indexDigest:h,lockToken:'lock',backupDigest:h,archiveBytesVerified:true,privateMetadataVerified:true,durableJournalComplete:true,privateStorage:true,readbackVerified:true};const adapters={readAuthority:async()=>authority,readIndex:async()=>index,readBackupProof:async()=>proof,readJournal:async()=>null};return {enabled:true,scope,adapters,authority,index,proof};}
const denied=async f=>assert.equal((await run(f)).status,'denied');
test('valid preflight never permits cleanup',async()=>{const r=await run(fixture());assert.equal(r.status,'preflight-verified');assert.equal(r.cleanupAuthorized,false);assert.equal(r.recoveryAuthorized,false);});
for(const k of ['activeOwner','acceptedInvitation','sourceAccessClosed','legacyGuardsIntact'])test(k,async()=>{const f=fixture();f.authority[k]=false;await denied(f);});
for(const k of ['sourceMembers','sourcePendingWrites','targetPendingWrites','conflictingJobs'])test(k,async()=>{const f=fixture();f.authority[k]=1;await denied(f);});
for(const k of ['archiveBytesVerified','privateMetadataVerified','durableJournalComplete','privateStorage','readbackVerified'])test(k,async()=>{const f=fixture();f.proof[k]=false;await denied(f);});
test('disabled',async()=>{const f=fixture();f.enabled=false;await denied(f);});
test('cross family',async()=>{const f=fixture();f.proof.sourceFamilyId='other';await denied(f);});
test('same family',async()=>{const f=fixture();f.scope.targetFamilyId='s';await denied(f);});
test('metadata count drift',async()=>{const f=fixture();f.index.source.counts.metadata=2;await denied(f);});
test('index changes',async()=>{const f=fixture();let n=0;f.adapters.readIndex=async()=>({...f.index,digest:++n===1?h:'b'.repeat(64)});await denied(f);});
test('lock changes',async()=>{const f=fixture();let n=0;f.adapters.readAuthority=async()=>({...f.authority,lockToken:++n===1?'lock':'other'});await denied(f);});
test('retry stable key and completed journal',async()=>{const f=fixture();const a=await run(f);f.adapters.readJournal=async()=>({key:a.key,state:'completed'});const b=await run(f);assert.equal(b.key,a.key);assert.equal(b.status,'already-completed');});
test('journal conflict',async()=>{const f=fixture();f.adapters.readJournal=async()=>({key:h,state:'completed'});await denied(f);});
test('provider error sanitized',async()=>{const f=fixture();f.adapters.readBackupProof=async()=>{throw Error('private location');};assert.deepEqual(await run(f),{status:'denied',recoveryAuthorized:false,cleanupAuthorized:false});});
