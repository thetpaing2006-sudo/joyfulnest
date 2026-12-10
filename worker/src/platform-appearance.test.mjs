import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handlePlatformAppearance,TYPOGRAPHY_DEFAULT,validateTypography} from './platform-appearance.js';

test('typography is allowlisted, admin-only, persisted independently from palette',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json,scope,family_id,updated_by,updated_at);CREATE TABLE audit_logs(id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at)");
 const prep=sql=>({bind(...args){return {first:async()=>db.prepare(sql).get(...args),run:async()=>db.prepare(sql).run(...args)}}});
 const env={GLOBAL_ADMIN_USER_ID:'global',DB:{prepare:prep,batch:async statements=>{for(const s of statements)await s.run()}}};
 const admin={role:'owner',user_id:'global'},other={role:'owner',user_id:'other'};
 const call=(path,session,body,origin='https://fixture.test')=>handlePlatformAppearance(new Request('https://fixture.test'+path,body?{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),env,session);
 assert.equal((await (await call('/api/platform/appearance')).json()).typography,null);
 assert.equal((await call('/api/admin/appearance',other,{typography:TYPOGRAPHY_DEFAULT})).status,403);
 assert.equal(validateTypography({...TYPOGRAPHY_DEFAULT,bodyScale:500}),null);
 assert.equal(validateTypography({...TYPOGRAPHY_DEFAULT,myanmarHeading:'untrusted'}),null);
 const config={...TYPOGRAPHY_DEFAULT,myanmarBody:'my-myanmarsabae--myanmarsabae',englishHeading:'cormorant-garamond',englishBody:'manrope',headingScale:110,bodyScale:95,detailScale:115};
 assert.equal((await call('/api/admin/appearance',admin,{typography:config},'https://bad.test')).status,403);
 let response=await call('/api/admin/appearance',admin,{typography:config});
 assert.equal(response.status,200);assert.deepEqual((await response.json()).typography,config);
 response=await call('/api/admin/appearance',admin,{darkPalette:'midnight'});
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.darkPalette,'midnight');assert.deepEqual(result.typography,config);
 const published=await (await call('/api/platform/appearance')).json();assert.equal(published.darkPalette,'midnight');assert.deepEqual(published.typography,config);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='platform_typography_updated'").get().n,1);
 db.close();
});
