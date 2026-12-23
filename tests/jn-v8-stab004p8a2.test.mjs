import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRecoveryMetadataPage as validate} from '../worker/src/photo-v2-recovery-metadata-validation.mjs';
const h='a'.repeat(64), row={photo_id:'p1',family_id:'f1',archive_sha256:h,place_name:'ရန်ကုန်',location_hidden:1};
function fixture(items=[row],matches=[{id:'p1',family_id:'f1',archive_sha256:h}]){let calls=0;return {enabled:true,familyId:'f1',page:{familyId:'f1',items,nextCursor:null,recoveryAuthorized:false},db:{prepare(sql){assert.match(sql,/WHERE id=\? AND family_id=\?/);return {bind(p,f){assert.equal(p,'p1');assert.equal(f,'f1');return {async all(){calls++;return {success:true,results:matches}}}}}}},calls:()=>calls};}
test('matching identity; no private fields or authorization in receipt',async()=>{const f=fixture();assert.deepEqual(await validate(f),{familyId:'f1',validatedCount:1,nextCursor:null,recoveryAuthorized:false,archiveBytesVerified:false});assert.equal(f.calls(),1);});
test('disabled scope rejected',async()=>{const f=fixture();await assert.rejects(validate({...f,enabled:false}));assert.equal(f.calls(),0)});
test('duplicate, foreign, malformed hash rejected before reads',async()=>{for(const items of [[row,row],[{...row,family_id:'f2'}],[{...row,archive_sha256:'bad'}]]){const f=fixture(items);await assert.rejects(validate(f));assert.equal(f.calls(),0)}});
test('missing or duplicate ledger rejected',async()=>{for(const m of [[],[{id:'p1'},{id:'p1'}]])await assert.rejects(validate(fixture([row],m)));});
test('ledger identity and hash mismatch rejected',async()=>{for(const p of [{id:'p2',family_id:'f1',archive_sha256:h},{id:'p1',family_id:'f2',archive_sha256:h},{id:'p1',family_id:'f1',archive_sha256:'b'.repeat(64)}])await assert.rejects(validate(fixture([row],[p])));});
test('cursor mismatch rejected; empty page accepted',async()=>{const f=fixture();f.page.nextCursor='p2';await assert.rejects(validate(f));assert.equal((await validate(fixture([]))).validatedCount,0);});
