import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {automaticMetadataStatement,metadataBindings} from '../worker/src/photo-v2-metadata-persistence.mjs';
const hash='a'.repeat(64), proof={photoId:'p',familyId:'f',archiveSha256:hash};
function setup(t){const db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec(`PRAGMA foreign_keys=ON; CREATE TABLE photo_v2_photos(id TEXT PRIMARY KEY,family_id TEXT,archive_sha256 TEXT); CREATE TABLE locks(family_id TEXT); CREATE VIEW photo_v2_recovery_locks AS SELECT family_id FROM locks; CREATE TABLE permitted(photoId TEXT,familyId TEXT,archiveSha256 TEXT); INSERT INTO photo_v2_photos VALUES('p','f','${hash}'); INSERT INTO permitted VALUES('p','f','${hash}');`);db.exec(readFileSync(new URL('../worker/migrations/0024_photo_v2_metadata.sql',import.meta.url),'utf8'));const stmt=db.prepare(automaticMetadataStatement('SELECT * FROM permitted'));return {db,write:(m={},p=proof)=>stmt.run(...metadataBindings(p,m,'2026-12-23T00:00:00Z')).changes,row:()=>db.prepare('SELECT * FROM photo_v2_metadata').get()};}
test('insert and identical retry',t=>{const h=setup(t);assert.equal(h.write({iso:100}),1);assert.equal(h.write({iso:100}),0);assert.equal(h.row().iso,100);});
test('manual and hidden preserved',t=>{const h=setup(t);h.write();h.db.exec("UPDATE photo_v2_metadata SET place_name='Manual',place_source='manual',location_hidden=1");h.write({iso:200,placeName:'Other'});assert.equal(h.row().place_name,'Manual');assert.equal(h.row().location_hidden,1);});
test('revoked scope and foreign identity rejected',t=>{const h=setup(t);assert.equal(h.write({}, {...proof,familyId:'other'}),0);h.db.exec('DELETE FROM permitted');assert.equal(h.write(),0);});
test('recovery blocks insert and refresh',t=>{const h=setup(t);h.db.exec("INSERT INTO locks VALUES('f')");assert.equal(h.write(),0);h.db.exec('DELETE FROM locks');h.write();h.db.exec("INSERT INTO locks VALUES('f')");assert.equal(h.write({iso:200}),0);});
test('invalid metadata and raw fields excluded',t=>{const h=setup(t);h.write({photoDate:'2026-02-30',photoTime:'12:00:00',iso:-1,cameraMake:'bad\n',gps:123});assert.equal(h.row().captured_at,null);assert.equal(h.row().iso,null);assert.equal(h.row().camera_make,null);assert.equal('gps' in h.row(),false);});
