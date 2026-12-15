import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {registrationHandlers} from './registration.js';
import {recoveryKinds,recoveryTables} from './recovery-kinds.js';

for(const failSession of [false,true]){
 test(`verified switch: session creation ${failSession?'failure':'success'}`,async()=>{
  const db=new DatabaseSync(':memory:');

  db.exec(`
   CREATE TABLE users(id,email);
   CREATE TABLE family_members(
    id,family_id,user_id,role,status,created_at,
    UNIQUE(family_id,user_id)
   );
   CREATE TABLE invitations(
    id,email,family_id,role,accepted_at,revoked_at,expires_at
   );
   CREATE TABLE family_profile_claims(invitation_id);
   CREATE TABLE memory_upload_sessions(family_id,status);
   CREATE TABLE sessions(id,user_id,family_id);
   CREATE TABLE family_drive_connections(
    family_id TEXT PRIMARY KEY,
    refresh_token_encrypted TEXT NOT NULL,
    updated_at TEXT
   );

   CREATE TABLE family_drive_accounts(
    id TEXT PRIMARY KEY,
    family_id TEXT,
    refresh_token_encrypted TEXT NOT NULL,
    is_active INTEGER,
    updated_at TEXT
   );

   CREATE TABLE google_oauth_states(family_id TEXT);

   INSERT INTO family_drive_connections VALUES
    ('source','source-secret','now'),
    ('target','target-secret','now');

   INSERT INTO family_drive_accounts VALUES
    ('a1','source','source-extra',1,'now'),
    ('a2','target','target-extra',1,'now');

   INSERT INTO google_oauth_states VALUES
    ('source'),('target');

   CREATE TABLE family_recovery_jobs(
    id,invitation_id,user_id,source_family_id,
    target_family_id,state,expected_count,verified_count,
    backup_completed_at,readback_completed_at,
    lease_token,updated_at
   );
   CREATE TABLE family_recovery_manifest_pages(
    job_id,kind,cursor,next_cursor,drive_file_id,
    drive_folder_id,item_count,readback_at
   );
   INSERT INTO users VALUES('u','u@example.com');
   INSERT INTO family_members VALUES
    ('m1','source','u','owner','active','now'),
    ('m2','target','other','owner','active','now');
   INSERT INTO invitations VALUES
    ('invite','u@example.com','target','adult',
     NULL,NULL,'2099-01-01');
   INSERT INTO sessions VALUES
    ('s1','u','source'),
    ('s2','u','source'),
    ('s3','other','target');
   INSERT INTO family_recovery_jobs VALUES
    ('job','invite','u','source','target',
     'verified',0,0,'now','now',NULL,'now');
  `);

  for(const kind of recoveryKinds){
   db.exec('CREATE TABLE '+recoveryTables[kind]+'(family_id)');
   db.prepare(`
    INSERT INTO family_recovery_manifest_pages
    VALUES('job',?,'',NULL,?,'folder',0,'now')
   `).run(kind,'file-'+kind);
  }

  db.exec(readFileSync(new URL(
   '../email-migrations/006-recovery-membership-switch.sql',
   import.meta.url
  ),'utf8'));


  db.exec(`
   ALTER TABLE family_recovery_jobs
   ADD COLUMN metadata_purged_at TEXT;
  `);

  db.exec(readFileSync(new URL(
   '../email-migrations/012-recovery-drive-isolation.sql',
   import.meta.url
  ),'utf8'));

  db.exec(readFileSync(new URL(
   '../email-migrations/013-recovery-session-cleanup.sql',
   import.meta.url
  ),'utf8'));

  const liveCalls=[];

  const env={
   HUB_LIVE:{
    idFromName:name=>name,
    get:name=>({
     async fetch(url,options){
      liveCalls.push({
       name,
       tag:new URL(url).searchParams.get('tag'),
       method:options.method
      });
      return {ok:true};
     }
    })
   },

   FAMILY_RECOVERY_ENABLED:'true',
   FAMILY_RECOVERY_SWITCH_ENABLED:'true',
   DB:{
    prepare(query){
     let args=[];
     return {
      bind(...v){args=v;return this},
      async first(){
       return db.prepare(query).get(...args);
      },
      async all(){
       return {results:db.prepare(query).all(...args)};
      },
      async run(){
       return this.execute();
      },
      execute(){
       return {meta:{
        changes:Number(db.prepare(query).run(...args).changes)
       }};
      }
     };
    },
    async batch(statements){
     db.exec('BEGIN');
     try{
      const result=statements.map(s=>s.execute());
      db.exec('COMMIT');
      return result;
     }catch(e){
      db.exec('ROLLBACK');
      throw e;
     }
    }
   }
  };

  const route=registrationHandlers({
   json:(obj,status=200)=>new Response(
    JSON.stringify(obj),{status}
   ),
   readJson:r=>r.json(),
   validOrigin:()=>true,
   getSession:async()=>({
    user_id:'u',family_id:'source',session_id:'s1'
   }),
   createSession:async(dbAdapter,user,family)=>{
    assert.equal(user,'u');
    assert.equal(family,'target');
    if(failSession)throw Error('Session unavailable');
    db.prepare('INSERT INTO sessions VALUES(?,?,?)')
      .run('new-session',user,family);
    return 'new-token';
   },
   sessionCookie:t=>'session='+t
  });

  try{
   const response=await route(new Request(
    'https://fixture.test/api/auth/invitation-inbox',
    {method:'POST',body:JSON.stringify({
     action:'switch-recovery',id:'invite',
     jobId:'job',confirm:true
    })}
   ),env);

   assert.equal(response.status,200);
   const result=await response.json();
   assert.equal(result.ok,true);
   assert.equal(result.familyId,'target');
   assert.equal(result.reauthRequired,failSession);

   const primary=id=>db.prepare(
    'SELECT * FROM family_drive_connections WHERE family_id=?'
   ).get(id);

   const account=id=>db.prepare(
    'SELECT * FROM family_drive_accounts WHERE id=?'
   ).get(id);

   assert.equal(primary('source').refresh_token_encrypted,'');
   assert.equal(primary('target').refresh_token_encrypted,'target-secret');

   assert.equal(account('a1').refresh_token_encrypted,'');
   assert.equal(account('a1').is_active,0);

   assert.equal(account('a2').refresh_token_encrypted,'target-extra');
   assert.equal(account('a2').is_active,1);

   assert.ok(db.prepare(
    "SELECT drive_isolated_at FROM family_recovery_jobs WHERE id='job'"
   ).get().drive_isolated_at);

   assert.equal(db.prepare(
    "SELECT COUNT(*) AS n FROM google_oauth_states WHERE family_id='source'"
   ).get().n,0);

   assert.equal(db.prepare(
    "SELECT COUNT(*) AS n FROM google_oauth_states WHERE family_id='target'"
   ).get().n,1);

   assert.equal(liveCalls.length,2);

   assert.ok(liveCalls.some(c=>
    c.name==='source'&&c.tag==='user:u'&&c.method==='POST'
   ));

   assert.ok(liveCalls.some(c=>
    c.name==='inbox:u'&&c.tag==='family:source'&&c.method==='POST'
   ));


   assert.equal(db.prepare(
    "SELECT status FROM family_members WHERE id='m1'"
   ).get().status,'removed');

   assert.equal(db.prepare(
    "SELECT status FROM family_members WHERE user_id='u' AND family_id='target'"
   ).get().status,'active');

   assert.equal(db.prepare(
    "SELECT COUNT(*) AS n FROM sessions WHERE family_id='source'"
   ).get().n,0);

   assert.ok(db.prepare(
    "SELECT accepted_at FROM invitations WHERE id='invite'"
   ).get().accepted_at);

   assert.ok(db.prepare(
    "SELECT switched_at FROM family_recovery_jobs WHERE id='job'"
   ).get().switched_at);

   assert.equal(db.prepare(
    "SELECT COUNT(*) AS n FROM sessions WHERE id='s3'"
   ).get().n,1);

   assert.equal(db.prepare(
    "SELECT COUNT(*) AS n FROM sessions WHERE id='new-session'"
   ).get().n,failSession?0:1);

   assert.equal(response.headers.get('Set-Cookie'),
    failSession?null:'session=new-token');
  }finally{db.close()}
 });
}
