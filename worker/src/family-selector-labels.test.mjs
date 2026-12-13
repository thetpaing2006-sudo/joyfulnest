import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {listSelectorFamilies,saveSelectorLabel} from './family-selector-labels.js';
test('private household labels use authenticated membership; revoked and foreign access denied',async()=>{
 const sq=new DatabaseSync(':memory:');
 try{
 sq.exec(`CREATE TABLE families(id TEXT PRIMARY KEY,name TEXT); CREATE TABLE family_members(id TEXT PRIMARY KEY,user_id TEXT,family_id TEXT,role TEXT,status TEXT);
 CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json TEXT,scope TEXT,updated_by TEXT,updated_at TEXT);
 INSERT INTO families VALUES('home','Home'),('visit','Visit'),('foreign','Foreign');
 INSERT INTO family_members VALUES('a1','a','home','owner','active'),('a2','a','visit','guest','active'),('b1','b','visit','owner','active'),('b2','b','foreign','guest','active');`);
 const db={prepare(sql){return{bind(...args){return{all:async()=>({results:sq.prepare(sql).all(...args)}),first:async()=>sq.prepare(sql).get(...args),run:async()=>sq.prepare(sql).run(...args)}}}}};
 const save=(uid,familyId,relationshipKind,nickname)=>saveSelectorLabel(db,uid,{familyId,relationshipKind,nickname});
 assert.equal((await listSelectorFamilies(db,'a'))[1].relationshipKind,'acquaintance');
 assert.equal((await save('a','visit','spouse_parents','Grandparents')).status,200);
 assert.equal((await listSelectorFamilies(db,'a'))[1].nickname,'Grandparents');
 assert.equal((await listSelectorFamilies(db,'b'))[0].nickname,'');
 assert.equal((await save('a','foreign','friend','Private')).status,403);
 assert.equal((await save('a','home','friend','Wrong')).status,400);
 sq.exec("UPDATE family_members SET status='removed' WHERE id='a2'");
 assert.equal((await listSelectorFamilies(db,'a')).length,1);
 assert.equal((await save('a','visit','friend','No')).status,403);
 }finally{sq.close()}
});
