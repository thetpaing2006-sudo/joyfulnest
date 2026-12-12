import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {registrationHandlers} from './registration.js';
test('only active family admin can request ownership; owner sees same-family requests',async()=>{
 const raw=new DatabaseSync(':memory:');raw.exec("CREATE TABLE app_settings(key PRIMARY KEY,value_json,scope,family_id,updated_by,updated_at);CREATE TABLE family_members(family_id,user_id,role,status);CREATE TABLE users(id,display_name,status);INSERT INTO users VALUES('admin','Admin','active'),('other','Other','active');INSERT INTO family_members VALUES('f','admin','family_admin','active'),('x','other','family_admin','active')");
 const env={DB:{prepare(sql){return {bind(...args){return {all:async()=>({results:raw.prepare(sql).all(...args)}),run:async()=>({meta:{changes:raw.prepare(sql).run(...args).changes}})}}}}}};
 let session={family_id:'f',user_id:'admin',role:'family_admin'};
 const handler=registrationHandlers({json:(data,status=200)=>Response.json(data,{status}),getSession:async()=>session,validOrigin:r=>r.headers.get('origin')==='https://fixture.test'});
 const req=(method='GET',origin='https://fixture.test')=>handler(new Request('https://fixture.test/api/auth/ownership-request',{method,headers:{origin}}),env);
 assert.equal((await req('POST','https://bad.test')).status,403);assert.equal((await req('POST')).status,200);assert.equal((await req('POST')).status,200);
 assert.equal((await (await req()).json()).requests.length,1);
 session={family_id:'f',user_id:'owner',role:'owner'};assert.equal((await (await req()).json()).requests[0].userId,'admin');
 session={family_id:'x',user_id:'owner2',role:'owner'};assert.deepEqual((await (await req()).json()).requests,[]);
 session={family_id:'f',user_id:'guest',role:'guest'};assert.equal((await req('POST')).status,403);
 assert.equal(raw.prepare("SELECT role FROM family_members WHERE user_id='admin'").get().role,'family_admin');
});
