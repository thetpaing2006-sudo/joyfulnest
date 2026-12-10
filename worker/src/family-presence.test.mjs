import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleSpaceCustomization} from './space-customization.js';
test('presence is family scoped and crystal style is validated',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json,scope,family_id,updated_by,updated_at);CREATE TABLE family_members(user_id,family_id,status,role);INSERT INTO family_members VALUES('a','f1','active','owner'),('b','f1','active','parent'),('c','f2','active','owner'),('g','f1','active','guest');");
 const env={DB:{prepare(sql){return {bind(...args){return {first:async()=>db.prepare(sql).get(...args),all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>db.prepare(sql).run(...args)}}}}}};
 const a={user_id:'a',family_id:'f1',role:'owner'},b={user_id:'b',family_id:'f1',role:'parent'},c={user_id:'c',family_id:'f2',role:'owner'},g={user_id:'g',family_id:'f1',role:'guest'};
 const req=(s,method,body,origin='https://fixture.test')=>handleSpaceCustomization(new Request('https://fixture.test/api/family/appearance',{method,headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,s);
 const ping=s=>req(s,'POST',{action:'presence'});
 assert.equal((await ping(g)).status,403);assert.equal((await req(a,'POST',{action:'presence'},'https://evil.test')).status,403);
 await ping(c);await ping(b);const result=await (await ping(a)).json();assert.deepEqual(result.presence.map(x=>x.id).sort(),['a','b']);assert.ok(result.presence.every(x=>Number.isFinite(Date.parse(x.lastActive))));
 db.exec("UPDATE family_members SET status='inactive' WHERE user_id='b'");assert.deepEqual((await (await ping(a)).json()).presence.map(x=>x.id),['a']);
 assert.equal((await req(b,'PATCH',{scope:'family',patch:{surfaceStyle:'crystal'}})).status,403);
 assert.equal((await req(a,'PATCH',{scope:'family',patch:{surfaceStyle:'invalid'}})).status,400);
 const saved=await (await req(a,'PATCH',{scope:'family',patch:{surfaceStyle:'crystal'}})).json();assert.equal(saved.family.surfaceStyle,'crystal');
 db.close();
});
