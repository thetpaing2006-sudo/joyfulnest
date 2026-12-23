import test from 'node:test';
import assert from 'node:assert/strict';
import {handlePhotoV2RecoveryReview as run} from '../worker/src/photo-v2-recovery-review-runtime.mjs';
const job={id:'job',source_family_id:'source',target_family_id:'target'};
const session={role:'owner',family_id:'target',user_id:'user',session_id:'session'};
function fixture(){let reads=0;const f={env:{APP_ORIGIN:'https://joyfulnest.life',PHOTO_V2_RECOVERY_REVIEW_ENABLED:'true',PHOTO_V2_RECOVERY_REVIEW_FAMILY_ID:'target',DB:{prepare(sql){assert.match(sql,/m.role='owner'/);return {bind(...a){assert.deepEqual(a,['user','session','job','target']);return {first:async()=>{reads++;return f.rows[reads-1]}}}}}}},rows:[job,job],session,build:()=>({buildIndex:async()=>({version:3,source:{familyId:'source',private:'secret'},target:{familyId:'target'},digest:'a'.repeat(64)})})};return f;}
async function check(f,status,path='/api/family/photo-v2-recovery-review/job',method='GET'){const r=await run(new Request('https://joyfulnest.life'+path,{method}),f.env,async()=>f.session,f.build);assert.equal(r.status,status);const b=await r.json();assert.equal(b.cleanupAuthorized,false);assert.equal(b.recoveryAuthorized,false);assert.ok(!JSON.stringify(b).includes('secret'));return b;}
test('read-only inventory receipt',async()=>assert.equal((await check(fixture(),200)).status,'inventory-reviewed'));
test('default off',async()=>{const f=fixture();delete f.env.PHOTO_V2_RECOVERY_REVIEW_ENABLED;await check(f,404)});
test('guest denied',async()=>{const f=fixture();f.session={...session,role:'guest'};await check(f,403)});
test('foreign family denied',async()=>{const f=fixture();f.session={...session,family_id:'other'};await check(f,403)});
test('foreign job denied',async()=>{const f=fixture();f.rows=[{...job,target_family_id:'other'}];await check(f,403)});
test('authority drift denied',async()=>{const f=fixture();f.rows=[job,null];await check(f,409)});
test('provider error sanitized',async()=>{const f=fixture();f.build=()=>{throw Error('secret')};await check(f,503)});
test('POST denied',async()=>check(fixture(),400,undefined,'POST'));
test('query denied',async()=>check(fixture(),400,'/api/family/photo-v2-recovery-review/job?source=other'));
