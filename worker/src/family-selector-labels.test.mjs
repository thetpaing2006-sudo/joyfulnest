import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {listSelectorFamilies,saveSelectorLabel,householdKind} from './family-selector-labels.js';
test('private household labels use authenticated membership; revoked and foreign access denied',async()=>{
 const sq=new DatabaseSync(':memory:');
 try{
 sq.exec(`CREATE TABLE families(id TEXT PRIMARY KEY,name TEXT); CREATE TABLE family_members(id TEXT PRIMARY KEY,user_id TEXT,family_id TEXT,role TEXT,status TEXT,created_at TEXT DEFAULT '2026-01-01');
 CREATE TABLE family_persons(id TEXT,user_id TEXT,family_id TEXT,birth_date TEXT,gender TEXT); CREATE TABLE account_profiles(user_id TEXT,birth_date TEXT,gender TEXT); CREATE TABLE family_relationships(family_id TEXT,person_id TEXT,related_person_id TEXT,relation TEXT);
 CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json TEXT,scope TEXT,updated_by TEXT,updated_at TEXT);
 INSERT INTO families VALUES('home','Home'),('visit','Visit'),('foreign','Foreign');
 INSERT INTO family_members(id,user_id,family_id,role,status) VALUES('a1','a','home','owner','active'),('a2','a','visit','guest','active'),('b1','b','visit','owner','active'),('b2','b','foreign','guest','active');`);
 const db={prepare(sql){return{bind(...args){return{all:async()=>({results:sq.prepare(sql).all(...args)}),first:async()=>sq.prepare(sql).get(...args),run:async()=>sq.prepare(sql).run(...args)}}}}};
 const save=(uid,familyId,relationshipKind,nickname)=>saveSelectorLabel(db,uid,{familyId,relationshipKind,nickname});
 assert.equal((await listSelectorFamilies(db,'a'))[1].relationshipKind,'acquaintance');
 sq.exec("INSERT INTO family_members(id,user_id,family_id,role,status) VALUES('bhome','b','home','guest','active'); INSERT INTO family_persons VALUES('pa','a','home','1985-01-01','male'),('pb','b','home','1960-01-01','female'); INSERT INTO family_relationships VALUES('home','pb','pa','parent')");
 assert.equal((await listSelectorFamilies(db,'a'))[1].relationshipKind,'my_parents');
 assert.equal((await save('a','visit','spouse_parents','Grandparents')).status,200);
 assert.equal((await listSelectorFamilies(db,'a'))[1].nickname,'Grandparents');
 assert.equal((await listSelectorFamilies(db,'a'))[1].relationshipKind,'spouse_parents','explicit label overrides graph');
 assert.equal((await save('a','visit','auto','Grandparents')).status,200);
 assert.equal((await listSelectorFamilies(db,'a'))[1].relationshipKind,'my_parents','automatic label restores graph');
 assert.equal((await listSelectorFamilies(db,'a'))[1].nickname,'Grandparents');
 assert.equal((await listSelectorFamilies(db,'b')).find(f=>f.id==='visit').nickname,'');
 assert.equal((await save('a','foreign','friend','Private')).status,403);
 assert.equal((await save('a','home','friend','Wrong')).status,400);
 sq.exec("UPDATE family_members SET status='removed' WHERE id='a2'");
 assert.equal((await listSelectorFamilies(db,'a')).length,1);
 assert.equal((await save('a','visit','friend','No')).status,403);
 }finally{sq.close()}
});

test('relationship inference uses confirmed spouse/parent and birth-date sibling edges only',()=>{
 const me={id:'me',birth_date:'1985-01-01'},sister={id:'s',gender:'female',birth_date:'1990-02-01'},unknown={id:'u'},motherInLaw={id:'mil'};
 const edge=(person_id,related_person_id,relation)=>({person_id,related_person_id,relation});
 assert.equal(householdKind(me,sister,[edge('s','me','sibling')]),'my_younger_sister');
 assert.equal(householdKind(me,unknown,[edge('u','me','sibling')]),'my_sibling');
 assert.equal(householdKind(me,motherInLaw,[edge('sp','me','spouse'),edge('mil','sp','parent')]),'spouse_parents');
 assert.equal(householdKind(me,sister,[]),'acquaintance');
});
