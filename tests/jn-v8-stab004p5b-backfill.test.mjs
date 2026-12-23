import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backfillPhotoMetadata} from '../worker/src/photo-v2-metadata-backfill.mjs';
const env={PHOTO_V2_METADATA_ENABLED:'true',PHOTO_V2_METADATA_PERSISTENCE_ENABLED:'true'};
const session={role:'owner',family_id:'f',user_id:'u',session_id:'s'};
const q={scope:'album',scopeId:'a',photoId:'p'};
function fixture(){let calls=0;const proof={familyId:'f',photoId:'p',archiveSha256:'a'.repeat(64)};return {args:{env,session,targets:[q],decrypt:async()=>{throw Error('unexpected Drive');},gallery:{metadataProof:async()=>{calls++;return proof;},persistedMetadata:async()=>({camera_make:'Camera',location_hidden:1})}},calls:()=>calls,proof};}
test('backfill cached row and duplicate target',async()=>{const f=fixture();assert.deepEqual(await backfillPhotoMetadata({...f.args,targets:[q,q]}),{completed:1,unavailable:0,duplicates:1});assert.equal(f.calls(),2);});
test('backfill disabled and guest never authorize',async()=>{const f=fixture();assert.equal(await backfillPhotoMetadata({...f.args,env:{}}),null);assert.equal(await backfillPhotoMetadata({...f.args,session:{...session,role:'guest'}}),null);assert.equal(f.calls(),0);});
test('backfill rejects oversized and malformed batches',async()=>{const f=fixture();assert.equal(await backfillPhotoMetadata({...f.args,targets:Array(10).fill(q)}),null);assert.equal(await backfillPhotoMetadata({...f.args,targets:[{...q,scope:'other'}]}),null);assert.equal(f.calls(),0);});
test('backfill foreign proof rejected',async()=>{const f=fixture();f.proof.familyId='other';assert.deepEqual(await backfillPhotoMetadata(f.args),{completed:0,unavailable:1,duplicates:0});});
test('backfill revoked proof rejected',async()=>{const f=fixture();let n=0;f.args.gallery.metadataProof=async()=>++n===1?f.proof:null;assert.deepEqual(await backfillPhotoMetadata(f.args),{completed:0,unavailable:1,duplicates:0});});
