import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleFamilyPersons, handleFamilyRelations, createsParentCycle, defaultRelationshipLabels } from './family-persons.js';

const edge=(person_id,related_person_id,relation='parent')=>({person_id,related_person_id,relation});
test('reject self and transitive ancestry loops; ignore unrelated pre-existing cycles',()=>{
 assert.equal(createsParentCycle([edge('a','b'),edge('b','c')],[edge('c','a')]),true);
 assert.equal(createsParentCycle([],[edge('a','a')]),true);
 assert.equal(createsParentCycle([edge('a','b'),edge('b','a')],[edge('x','y')]),false);
 assert.equal(createsParentCycle([edge('a','b')],[edge('a','b','child'),edge('b','a')]),false);
});
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(`PRAGMA foreign_keys=ON; CREATE TABLE families(id TEXT PRIMARY KEY);
 CREATE TABLE users(id TEXT PRIMARY KEY,display_name TEXT);
 CREATE TABLE family_members(id TEXT PRIMARY KEY,family_id TEXT,user_id TEXT,role TEXT,status TEXT,created_at TEXT,UNIQUE(family_id,user_id));
 CREATE TABLE invitations(id TEXT PRIMARY KEY);
 INSERT INTO families VALUES('home'),('other');
 INSERT INTO users VALUES('dad','Dad'),('mom','Mom'),('outsider','Outsider');
 INSERT INTO family_members VALUES('dad','home','dad','owner','active','2026-01-01'),('mom','home','mom','parent','active','2026-01-01'),('outsider','other','outsider','owner','active','2026-01-01');`);
 sqlite.exec(readFileSync(new URL('../migrations/family-persons-foundation.sql',import.meta.url),'utf8'));
 const db={prepare(sql){return{bind(...args){return{first:async()=>sqlite.prepare(sql).get(...args),all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>sqlite.prepare(sql).run(...args)}}}},async batch(stmts){sqlite.exec('BEGIN');try{for(const s of stmts)await s.run();sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 const call=(handler,method,body,role='owner')=>handler({method},{DB:db},{role,family_id:'home',user_id:role==='parent'?'mom':'dad'},{json:(data,status=200)=>({data,status}),readJson:async()=>body});
 return {sqlite,call};
}
test('two explicit parents are reciprocal and each sees the child; foreign parents and guests denied',async()=>{
 const {sqlite,call}=fixture();
 try{
 const invalid=await call(handleFamilyPersons,'POST',{displayName:'Child',relatedPersonId:'member:dad',relation:'child',otherParentId:'member:outsider'});
 assert.equal(invalid.status,400);
 const result=await call(handleFamilyPersons,'POST',{displayName:'Child',relatedPersonId:'member:dad',relation:'child',otherParentId:'member:mom'});
 assert.equal(result.status,201);
 const child=result.data.id;
 for(const role of ['owner','parent']){const response=await call(handleFamilyRelations,'GET',undefined,role);assert.equal(response.data.people.find(p=>p.id===child).relation,'child');}
 assert.equal(sqlite.prepare("SELECT count(*) n FROM family_relationships WHERE family_id='home'").get().n,4);
 assert.equal((await call(handleFamilyRelations,'GET',undefined,'guest')).status,403);
 const forbidden=await call(handleFamilyRelations,'PATCH',{personId:'member:dad',relatedPersonId:child,relation:'child'},'parent');assert.equal(forbidden.status,403);
 // A third generation makes the cycle transitive; reversing an edge is a permitted correction, not a loop.
 const grand=await call(handleFamilyPersons,'POST',{displayName:'Grandchild',relatedPersonId:child,relation:'child'});
 assert.equal(grand.status,201);
 const cycle=await call(handleFamilyRelations,'PATCH',{personId:grand.data.id,relatedPersonId:'member:dad',relation:'parent'});
 assert.equal(cycle.status,409);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM family_relationships WHERE family_id='home'").get().n,6);
 assert.equal((await call(handleFamilyRelations,'PATCH',null)).status,400);
 }finally{sqlite.close();}
});

test('viewer-relative defaults use explicit gender and known sibling birth order',()=>{
 const people=[{id:'dad',gender:'male'},{id:'mom',gender:'female'},{id:'a',gender:'female',birth_date:'2010-01-01'},{id:'b',gender:'female',birth_date:'2015-01-01'}];
 const edges=[edge('mom','dad','spouse'),edge('dad','mom','spouse'),edge('a','dad','child'),edge('b','dad','child'),edge('dad','a','parent'),edge('dad','b','parent')];
 const d=defaultRelationshipLabels('dad',people,edges);assert.equal(d.get('dad').my,'မိမိ');assert.equal(d.get('mom').my,'ဇနီး');assert.equal(d.get('a').my,'သမီးကြီး');assert.equal(d.get('b').my,'သမီးငယ်');assert.equal(defaultRelationshipLabels('a',people,edges).get('dad').my,'ဖေဖေ');
 people[2].birth_date=null;assert.equal(defaultRelationshipLabels('dad',people,edges).get('b').my,'သမီး');
});
