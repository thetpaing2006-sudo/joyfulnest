import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

test('album guards reject late uploads and cross-family writes',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE family_memory_albums(id TEXT PRIMARY KEY,family_id TEXT);
 CREATE TABLE family_media(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,uploaded_by TEXT);
 CREATE TABLE memory_upload_sessions(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,status TEXT);
 INSERT INTO family_memory_albums VALUES('a','f'),('b','other');`);
 db.exec(readFileSync(new URL('../migrations/0018_content_ownership.sql',import.meta.url),'utf8'));
 db.exec("INSERT INTO family_media VALUES('m','f','a','u'); INSERT INTO memory_upload_sessions VALUES('s','f','a','pending')");
 assert.throws(()=>db.exec("INSERT INTO family_media VALUES('x','other','a','u')"),/Album unavailable/);
 assert.throws(()=>db.exec("UPDATE family_media SET album_id='b' WHERE id='m'"),/Album unavailable/);
 db.exec("UPDATE memory_upload_sessions SET status='complete' WHERE id='s'; UPDATE family_memory_albums SET deletion_state='deleting' WHERE id='a'");
 assert.throws(()=>db.exec("INSERT INTO family_media VALUES('late','f','a','u')"),/Album unavailable/);
 assert.throws(()=>db.exec("INSERT INTO memory_upload_sessions VALUES('late','f','a','pending')"),/Album unavailable/);
 assert.throws(()=>db.exec("UPDATE memory_upload_sessions SET status='pending' WHERE id='s'"),/Album unavailable/);
 assert.equal(db.prepare("SELECT count(*) n FROM family_media").get().n,1);
 db.close();
});

test('album deletion SQL fails closed for other contributors and pending sessions',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE family_memory_albums(id TEXT PRIMARY KEY,family_id TEXT,created_by TEXT,deletion_state TEXT);
 CREATE TABLE family_media(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,uploaded_by TEXT);
 CREATE TABLE memory_upload_sessions(id TEXT PRIMARY KEY,family_id TEXT,album_id TEXT,status TEXT);
 CREATE TABLE memory_delete_jobs(id TEXT,family_id TEXT,job_type TEXT,album_id TEXT,status TEXT,attempts INTEGER,next_attempt_at TEXT,created_at TEXT,updated_at TEXT);
 INSERT INTO family_memory_albums VALUES('a','f','u','active');`);
 const worker=readFileSync(new URL('./index.js',import.meta.url),'utf8');
 const sql=worker.match(/env\.DB\.prepare\("(INSERT INTO memory_delete_jobs \(id,family_id,job_type,album_id,status,attempts,next_attempt_at,created_at,updated_at\) SELECT [^"]+)"\)/)?.[1];
 assert.ok(sql);
 const attempt=(admin=0,user='u',family='f')=>db.prepare(sql).run('job','now','now','now','a',family,admin,user,user).changes;
 assert.equal(attempt(0,'other'),0);
 assert.equal(attempt(1,'u','other'),0);
 db.exec("INSERT INTO family_media VALUES('m','f','a',NULL)");
 assert.equal(attempt(),0);
 db.exec("UPDATE family_media SET uploaded_by='other'");
 assert.equal(attempt(),0);
 db.exec("INSERT INTO memory_upload_sessions VALUES('s','f','a','pending')");
 assert.equal(attempt(1),0);
 db.exec("UPDATE memory_upload_sessions SET status='failed'");
 assert.equal(attempt(1),1);
 assert.equal(attempt(1),0);
 db.close();
});
