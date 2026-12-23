import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {automaticMetadataStatement,metadataBindings} from '../worker/src/photo-v2-metadata-persistence.mjs';
const hash='a'.repeat(64), proof={photoId:'p',familyId:'f',archiveSha256:hash};
function setup(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE photo_v2_photos(id TEXT PRIMARY KEY,family_id TEXT,archive_sha256 TEXT); CREATE TABLE locks(family_id TEXT); CREATE VIEW photo_v2_recovery_locks AS SELECT family_id FROM locks; CREATE TABLE permitted(photoId TEXT,familyId TEXT,archiveSha256 TEXT); INSERT INTO photo_v2_photos VALUES('p','f','${hash}'); INSERT INTO permitted VALUES('p','f','${hash}');`);db.exec(readFileSync(new URL('../worker/migrations/0024_photo_v2_metadata.sql',import.meta.url),'utf8'));const stmt=db.prepare(automaticMetadataStatement('SELECT * FROM permitted'));return {db,write:(m={},p=proof)=>stmt.run(...metadataBindings(p,m,'2026-12-23T00:00:00Z')).changes,row:()=>db.prepare('SELECT * FROM photo_v2_metadata').get()};}
import {metadataEditStatement,metadataEditBindings} from '../worker/src/photo-v2-metadata-edit.mjs';
const edit=(h,e,p=proof)=>h.db.prepare(metadataEditStatement('SELECT * FROM permitted')).run(...metadataEditBindings(p,e,'2026-12-23T01:00:00Z')).changes;
test('manual Myanmar place and hide survive automatic refresh',t=>{const h=setup(t);h.write();assert.equal(edit(h,{placeName:'ရန်ကုန်',hidden:true}),1);h.write({iso:200});assert.equal(h.row().place_name,'ရန်ကုန်');assert.equal(h.row().place_source,'manual');assert.equal(h.row().location_hidden,1);});
test('show preserves manual label',t=>{const h=setup(t);h.write();edit(h,{placeName:'Yangon',hidden:true});edit(h,{hidden:false});assert.equal(h.row().place_name,'Yangon');assert.equal(h.row().location_hidden,0);});
test('revoked and foreign scope blocked',t=>{const h=setup(t);h.write();assert.equal(edit(h,{hidden:true},{...proof,familyId:'other'}),0);h.db.exec('DELETE FROM permitted');assert.equal(edit(h,{hidden:true}),0);});
test('recovery blocks edits',t=>{const h=setup(t);h.write();h.db.exec("INSERT INTO locks VALUES('f')");assert.equal(edit(h,{hidden:true}),0);});
test('invalid and raw fields rejected',t=>{const h=setup(t);h.write();for(const e of [{gps:1},{hidden:1},{placeName:''},{placeName:'bad\n'},{}])assert.throws(()=>edit(h,e));});
