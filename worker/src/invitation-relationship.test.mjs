import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
import {registrationHandlers} from './registration.js';
test('invite creates reciprocal managed profile and claim atomically; approval links real account',async()=>{
 const sq=new DatabaseSync(':memory:');
 try{
 sq.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 sq.exec("INSERT INTO families VALUES('home','Home','2026-01-01'),('other','Other','2026-01-01'); INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('dad','dad@example.test','Dad','hash','salt','2026-01-01'),('mom','mom@example.test','Mom','hash','salt','2026-01-01'),('guest','guest@example.test','Guest','hash','salt','2026-01-01'); INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES('dad','home','dad','owner','active','2026-01-01'),('mom','home','mom','parent','active','2026-01-01'),('guest','other','guest','owner','active','2026-01-01')");
 sq.exec(readFileSync(new URL('../migrations/family-persons-foundation.sql',import.meta.url),'utf8'));
 const db={
  prepare(sql){return {bind(...args){return {
   all:async()=>({results:sq.prepare(sql).all(...args)}),
   first:async()=>sq.prepare(sql).get(...args),
   run:async()=>{const r=sq.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}}
  }}}},
  async batch(items){sq.exec('BEGIN');try{const results=[];for(const item of items)results.push(await item.run());sq.exec('COMMIT');return results}catch(e){sq.exec('ROLLBACK');throw e}}
 };
 let session={user_id:'dad',email:'dad@example.test',family_id:'home',family_name:'Home',role:'owner'};
 const route=registrationHandlers({ctx:{waitUntil(p){p.catch(()=>{})}},json:(data,status=200)=>({data,status}),readJson:r=>r.json(),validOrigin:()=>true,validEmail:s=>s.includes('@'),randomBytes,toHex:b=>b.toString('hex'),sha256:async s=>createHash('sha256').update(s).digest('hex'),getSession:async()=>session});
 const call=(path,method,body)=>route(new Request('https://joyfulnest.test'+path,{method,body:JSON.stringify(body)}),{DB:db});
 const details={displayName:'Child',relatedPersonId:'member:dad',relation:'child',otherParentId:'member:mom'};
 const invalid=await call('/api/auth/invitations','POST',{email:'child@example.test',role:'child',newPerson:{...details,otherParentId:'member:guest'}});
 assert.equal(invalid.status,400);assert.equal(sq.prepare("SELECT count(*) n FROM invitations").get().n,0);
 sq.exec("CREATE TRIGGER fail_invite BEFORE INSERT ON invitations WHEN NEW.email='fail@example.test' BEGIN SELECT RAISE(ABORT,'fixture failure'); END");
 await assert.rejects(call('/api/auth/invitations','POST',{email:'fail@example.test',role:'child',newPerson:{...details,displayName:'Rollback profile'}}));
 assert.equal(sq.prepare("SELECT count(*) n FROM family_persons WHERE display_name='Rollback profile'").get().n,0);
 const created=await call('/api/auth/invitations','POST',{email:'child@example.test',role:'child',newPerson:details});
 assert.equal(created.status,201);
 const linked=sq.prepare("SELECT c.person_id,i.id invitation_id FROM family_profile_claims c JOIN invitations i ON i.id=c.invitation_id").get();
 assert.equal(sq.prepare("SELECT count(*) n FROM family_relationships WHERE related_person_id=? AND relation='parent'").get(linked.person_id).n,2);
 assert.equal((await call('/api/auth/invitations','POST',{email:'child@example.test',role:'child',newPerson:details})).status,409);
 assert.equal(sq.prepare("SELECT count(*) n FROM family_persons WHERE display_name='Child'").get().n,1);
 // Simulate completed account registration/claim, then exercise actual approval handler.
 sq.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('child','child@example.test','Child','hash','salt','2026-01-01')").run();
 sq.prepare("INSERT INTO family_members(id,family_id,user_id,role,status,created_at) VALUES('child','home','child','child','invited','2026-01-01')").run();
 sq.prepare("UPDATE invitations SET accepted_at='2026-01-02' WHERE id=?").run(linked.invitation_id);
 const approved=await call('/api/auth/invitations','PATCH',{id:'child',status:'active',role:'child'});
 assert.equal(approved.status,200);
 assert.equal(sq.prepare('SELECT user_id FROM family_persons WHERE id=?').get(linked.person_id).user_id,'child');
 assert.equal(sq.prepare("SELECT count(*) n FROM family_relationships WHERE related_person_id=? AND relation='parent'").get(linked.person_id).n,2);
 // Adult cannot use owner/admin invitation endpoint.
 session={...session,user_id:'mom',role:'parent'};
 assert.equal((await call('/api/auth/invitations','POST',{email:'x@example.test',role:'child',newPerson:details})).status,403);
 }finally{sq.close()}
});
