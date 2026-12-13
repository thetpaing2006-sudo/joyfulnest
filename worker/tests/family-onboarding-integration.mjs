import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {registrationHandlers} from '../src/registration.js';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../migrations/primary-family-constraint.sql',import.meta.url),'utf8'));
db.exec(readFileSync(new URL('../migrations/family-persons-foundation.sql',import.meta.url),'utf8'));
function prepare(sql){let args=[];return {bind(...a){args=a;return this},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}}}
const DB={prepare,async batch(xs){db.exec('BEGIN');try{let r=[];for(const x of xs)r.push(await x.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}};
const hex=b=>Buffer.from(b).toString('hex'), hash=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const sessions=new Map();let owner='owner',family='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',family2='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const now=new Date().toISOString();
for(const [id,name] of [[family,'Test Family'],[family2,'Other Family']])db.prepare('INSERT INTO families VALUES (?,?,?)').run(id,name,now);
for(const id of [owner,'owner2'])db.prepare("INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?)").run(id,id+'@example.com',id,'x','x',now);
for(const [id,f] of [[owner,family],['owner2',family2]])db.prepare("INSERT INTO family_members VALUES(?,?,?,?,?,?)").run(id+'-m',f,id,'owner','active',now);
const route=registrationHandlers({json:(v,s=200)=>Response.json(v,{status:s}),readJson:r=>r.json(),validOrigin:r=>r.headers.get('origin')==='https://test.invalid',validEmail:s=>s.includes('@'),randomBytes:n=>crypto.getRandomValues(new Uint8Array(n)),toHex:hex,sha256:hash,passwordHash:async(p,s)=>hash(p+s),createSession:async(_,id,f)=>{let t=crypto.randomUUID();sessions.set(t,{user_id:id,family_id:f,role:db.prepare('SELECT role FROM family_members WHERE user_id=? AND family_id=?').get(id,f).role});return t},sessionCookie:t=>'jn_session='+t,cookieValue:(r,n)=>r.headers.get('cookie')?.split('; ').find(x=>x.startsWith(n+'='))?.slice(n.length+1),getSession:async r=>sessions.get(r.headers.get('x-test-session'))||null,safeEqual:(a,b)=>a===b});
sessions.set('owner',{user_id:owner,family_id:family,role:'owner'});sessions.set('owner2',{user_id:'owner2',family_id:family2,role:'owner'});
async function call(path,{method='GET',body,cookie,session,origin='https://test.invalid'}={}){const headers={origin};if(cookie)headers.cookie=cookie;if(session)headers['x-test-session']=session;if(body)headers['content-type']='application/json';const r=await route(new Request('https://test.invalid/api/auth/'+path,{method,headers,body:body?JSON.stringify(body):undefined}),{DB});return {status:r?.status,data:r?await r.json():null,cookie:r?.headers.getSetCookie().find(x=>x.startsWith('jn_waiting='))?.split(';')[0]}}
const reg=await call('register',{method:'POST',body:{email:'new@example.com',displayName:'New User',password:'long-password',acceptTerms:true,birthDate:'1985-06-14',gender:'prefer_not_to_say',preferredLanguage:'my'}});assert.equal(reg.status,201);assert(reg.cookie);let cookie=reg.cookie;
let search=await call('family-setup/search?q=Test',{cookie});assert.equal(search.status,200);assert.equal(search.data.families.length,1);
let join=await call('family-setup/join',{method:'POST',cookie,body:{code:search.data.families[0].code}});assert.equal(join.status,200);assert.equal(join.data.pendingFamily,'Test Family');
assert.equal((await call('family-setup/join',{method:'POST',cookie,body:{code:family2}})).status,409);
let inbox=await call('notifications',{session:'owner'});assert.equal(inbox.data.unread,1);const n=inbox.data.items[0];assert.equal(n.type,'join_request');
assert.equal((await call('notifications',{session:'owner2',method:'PATCH',body:{id:n.id}})).status,404);
assert.equal((await call('notifications',{session:'owner',method:'PATCH',body:{id:n.id}})).status,200);
assert.equal((await call('notifications',{session:'owner'})).data.unread,0);
let approve=await call('invitations',{session:'owner',method:'PATCH',body:{id:n.id.slice(8),status:'active',role:'parent'}});assert.equal(approve.status,200,JSON.stringify(approve));
assert.equal((await call('notifications',{cookie})).data.items[0].type,'join_approved');
let me=await call('me',{cookie});assert.equal(me.data.authenticated,true);assert.equal(me.data.user.role,'parent');
const next=await call('register',{method:'POST',body:{email:'second@example.com',displayName:'Second User',password:'long-password',acceptTerms:true,birthDate:'1985-06-14',gender:'prefer_not_to_say',preferredLanguage:'my'}});assert.equal(next.status,201);
assert.equal((await call('family-setup/create',{method:'POST',cookie:next.cookie,body:{familyName:'New Home'}})).status,400);
let created=await call('family-setup/create',{method:'POST',cookie:next.cookie,body:{familyName:'New Home',confirmOneFamily:true,confirmNewFamily:true}});assert.equal(created.status,200);assert.equal(created.data.user.role,'owner');
console.log('PASS: account-first registration, D1-schema search, duplicate request prevention, owner inbox, cross-family notification denial, read state, approval role, waiting session promotion, create confirmation');

const user=me.data.user.id;assert.throws(()=>db.prepare("INSERT INTO family_members VALUES(?,?,?,?,?,?)").run('duplicate-primary',family2,user,'parent','active',now));db.prepare("INSERT INTO family_members VALUES(?,?,?,?,?,?)").run('guest-secondary',family2,user,'guest','active',now);console.log('PASS: one primary membership constraint allows additional guest membership');

assert.equal(db.prepare('SELECT preferred_language FROM account_profiles WHERE user_id=?').get(user).preferred_language,'my');console.log('PASS: account profile persisted');

const pid='managed-test';db.prepare("INSERT INTO family_persons(id,family_id,display_name,biography,created_at,updated_at) VALUES(?,?,?,?,?,?)").run(pid,family,'Grandparent','Preserved biography',now,now);
const invite=await call('invitations',{session:'owner',method:'POST',body:{email:'claim@example.com',role:'parent',personId:pid}});assert.equal(invite.status,201);
const claimReg=await call('register',{method:'POST',body:{email:'claim@example.com',displayName:'Claimant',password:'long-password',acceptTerms:true,birthDate:'1980-01-01',gender:'prefer_not_to_say',preferredLanguage:'en',mode:'join',inviteCode:invite.data.code}});assert.equal(claimReg.status,201);assert.equal(claimReg.data.inviteInvalid,false);
const pending=db.prepare("SELECT m.id,m.user_id FROM family_members m JOIN users u ON u.id=m.user_id WHERE u.email='claim@example.com'").get();assert.equal((await call('invitations',{session:'owner',method:'PATCH',body:{id:pending.id,status:'active',role:'parent'}})).status,200);
const linked=db.prepare('SELECT user_id,biography FROM family_persons WHERE id=?').get(pid);assert.equal(linked.user_id,pending.user_id);assert.equal(linked.biography,'Preserved biography');console.log('PASS: managed profile links on approval without overwriting profile data');

// Existing account can accept a guest invite without changing primary membership.
sessions.set('existing',{user_id:pending.user_id,family_id:family,role:'parent',email:'claim@example.com'});
const gi=await call('invitations',{session:'owner2',method:'POST',body:{email:'claim@example.com',role:'guest'}});assert.equal(gi.status,201);
assert.equal((await call('guest-invitation',{session:'existing',method:'POST',body:{code:gi.data.code}})).status,200);
const gm=db.prepare("SELECT id FROM family_members WHERE family_id=? AND user_id=?").get(family2,pending.user_id);
assert.equal((await call('families',{session:'existing',method:'POST',body:{familyId:family2}})).status,403);
assert.equal((await call('invitations',{session:'owner2',method:'PATCH',body:{id:gm.id,status:'active',role:'guest'}})).status,200);
const spaces=await call('families',{session:'existing'});assert.equal(spaces.data.families.length,2);assert.equal(spaces.data.families[0].id,family);
assert.equal((await call('families',{session:'existing',method:'POST',body:{familyId:family2}})).status,200);
console.log('PASS: existing account guest invitation, approval and family switching');

assert.equal((await call('guest-permissions',{session:'existing'})).status,403);
assert.equal((await call('guest-permissions',{session:'owner',method:'PATCH',body:{userId:pending.user_id,permissions:{memories_read:true}}})).status,404);
assert.equal((await call('guest-permissions',{session:'owner2',method:'PATCH',body:{userId:pending.user_id,permissions:{memories_read:true}}})).status,200);
const gp=await call('guest-permissions',{session:'owner2'});assert.equal(gp.data.guests.find(g=>g.userId===pending.user_id).permissions.memories_read,true);assert.equal(gp.data.enforced.length,0);console.log('PASS: guest settings family isolation and owner/admin authorization');

// Explicit co-parent links and family-local isolation (in-memory only).
const {handleFamilyRelations,resolveRelation}=await import('../src/family-persons.js');
for(const [id,f] of [['child-fixture',family],['second-parent-fixture',family],['foreign-parent-fixture',family2]])db.prepare('INSERT INTO family_persons(id,family_id,display_name,created_at,updated_at) VALUES(?,?,?,?,?)').run(id,f,id,now,now);
const relationPatch=body=>handleFamilyRelations(new Request('https://test.invalid/api/family/relations',{method:'PATCH',body:JSON.stringify(body)}),{DB},sessions.get('owner'),{json:(v,s=200)=>Response.json(v,{status:s}),readJson:r=>r.json()});
const firstParent='member:owner-m';
assert.equal((await relationPatch({personId:'child-fixture',relatedPersonId:firstParent,relation:'child',otherParentId:'foreign-parent-fixture'})).status,400);
assert.equal((await relationPatch({personId:'child-fixture',relatedPersonId:firstParent,relation:'child',otherParentId:'second-parent-fixture'})).status,200);
const edges=db.prepare('SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?').all(family);
assert.equal(resolveRelation('child-fixture',firstParent,edges),'parent');
assert.equal(resolveRelation('child-fixture','second-parent-fixture',edges),'parent');
assert.equal(resolveRelation('second-parent-fixture','child-fixture',edges),'child');
assert.equal(resolveRelation('child-fixture','unconfirmed-spouse',[...edges,{person_id:'unconfirmed-spouse',related_person_id:firstParent,relation:'spouse'}]),null);
console.log('PASS: explicit two-parent links, reciprocal graph, and cross-family isolation');

db.prepare('INSERT INTO family_persons(id,family_id,display_name,created_at,updated_at) VALUES(?,?,?,?,?)').run('inverse-child',family,'Inverse child',now,now);
assert.equal((await relationPatch({personId:firstParent,relatedPersonId:'inverse-child',relation:'parent',otherParentId:'second-parent-fixture'})).status,200);
const inverseEdges=db.prepare('SELECT person_id,related_person_id,relation FROM family_relationships WHERE family_id=?').all(family);
assert.equal(resolveRelation('inverse-child',firstParent,inverseEdges),'parent');
assert.equal(resolveRelation('inverse-child','second-parent-fixture',inverseEdges),'parent');
assert.equal((await relationPatch({personId:firstParent,relatedPersonId:'inverse-child',relation:'parent',otherParentId:'foreign-parent-fixture'})).status,400);
