// Node-only fixture. Never import from Worker runtime or target an existing D1 DB.
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);

// A private, disposable SQLite file simulates durable reservation metadata.
// No media, captions, EXIF, or raw source bytes are stored in the journal.
// The caller must supply a dedicated local fixture path (not a production DB).
export function openLocalPhotoSessionJournal({enabled=false,path,clock=Date.now,leaseMs=60_000,providerAllocations=false}={}){
 check(enabled===true,'local-journal-disabled');
 check(typeof path==='string'&&path.length>0&&Number.isSafeInteger(leaseMs)&&leaseMs>=100&&leaseMs<=600_000,'invalid-journal-config');
 const db=new DatabaseSync(path);
 try{
  db.exec('PRAGMA busy_timeout=3000; PRAGMA synchronous=FULL;');
  const v=db.prepare('PRAGMA user_version').get().user_version;
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(x=>x.name);
  check(v===0&&tables.length===0||v===1&&tables.length===1&&tables[0]==='local_photo_session_v1'||providerAllocations===true&&v===2&&tables.length===2&&tables.includes('local_photo_session_v1')&&tables.includes('local_photo_drive_allocations'),'not-a-photo-fixture-db');
  if(v===0)db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE local_photo_session_v1 (
    scope TEXT PRIMARY KEY, manifest_hash TEXT NOT NULL, route_hash TEXT NOT NULL,
    expected INTEGER NOT NULL CHECK(expected BETWEEN 3 AND 36),
    sealed INTEGER NOT NULL DEFAULT 0 CHECK(sealed IN (0,1)),
    token TEXT, expires INTEGER NOT NULL DEFAULT 0
   );
   PRAGMA user_version=1; COMMIT;`);
  if(providerAllocations===true&&v!==2)db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE local_photo_drive_allocations (
    scope TEXT NOT NULL REFERENCES local_photo_session_v1(scope),
    asset_key TEXT NOT NULL, binding_hash TEXT NOT NULL, file_id TEXT NOT NULL UNIQUE,
    PRIMARY KEY(scope,asset_key)
   ); PRAGMA user_version=2; COMMIT;`);
 }catch(e){db.close();throw e;}
 const get=db.prepare('SELECT * FROM local_photo_session_v1 WHERE scope=?');
 const now=()=>{const n=clock();check(Number.isSafeInteger(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER-leaseMs,'invalid-journal-clock');return n;};
 const key=(s,r)=>{check(s&&id(s.family_id)&&id(s.user_id)&&id(r),'invalid-journal-scope');return JSON.stringify([s.family_id,s.user_id,r]);};
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 const cas=(s,t,n)=>{const row=get.get(s);check(row&&row.token===t&&row.expires>n,'session-lease-lost');return row;};
 const insert=db.prepare('INSERT INTO local_photo_session_v1(scope,manifest_hash,route_hash,expected) VALUES(?,?,?,?)');
 const acquire=db.prepare('UPDATE local_photo_session_v1 SET token=?,expires=? WHERE scope=?');
 const renew=db.prepare('UPDATE local_photo_session_v1 SET expires=? WHERE scope=? AND token=?');
 const seal=db.prepare('UPDATE local_photo_session_v1 SET sealed=1 WHERE scope=? AND token=?');
 const release=db.prepare('UPDATE local_photo_session_v1 SET token=NULL,expires=0 WHERE scope=? AND token=?');
 function owned(claim,fn){return tx(()=>{const n=now();return fn(cas(claim.scope,claim.token,n),n);});}
 return {
  claim(s,r,{manifestHash,routeHash,expected}){
   check(sha(manifestHash)&&sha(routeHash)&&Number.isInteger(expected)&&expected>=3&&expected<=36,'invalid-journal-manifest');
   const scope=key(s,r);
   return tx(()=>{
    const n=now();let row=get.get(scope);
    if(!row){insert.run(scope,manifestHash,routeHash,expected);row=get.get(scope);}
    check(row.manifest_hash===manifestHash&&row.expected===expected,'reservation-payload-changed');
    check(row.route_hash===routeHash,'drive-routing-changed');
    check(!row.token||row.expires<=n,'reservation-busy');
    const token=randomUUID();acquire.run(token,n+leaseMs,scope);
    return Object.freeze({scope,token,sealed:row.sealed===1});
   });
  },
  refresh(claim){owned(claim,(_,n)=>{renew.run(n+leaseMs,claim.scope,claim.token);});},
  // Called only after the executor independently read/hash verified every object.
  seal(claim,{verified}){return owned(claim,row=>{check(verified===row.expected,'reservation-not-sealable');seal.run(claim.scope,claim.token);return {state:'sealed',verified,expected:row.expected,productionReady:false,published:false};});},
  release(claim){return release.run(claim.scope,claim.token).changes===1;},
  ...(providerAllocations===true?{
   findDriveAllocation(claim,assetKey,bindingHash){
    return owned(claim,()=>{check(sha(assetKey)&&sha(bindingHash),'invalid-provider-allocation');const row=db.prepare('SELECT * FROM local_photo_drive_allocations WHERE scope=? AND asset_key=?').get(claim.scope,assetKey);check(!row||row.binding_hash===bindingHash,'provider-allocation-changed');return row?.file_id??null;});
   },
   pinDriveAllocation(claim,assetKey,bindingHash,fileId){
    return owned(claim,row=>{check(!row.sealed&&sha(assetKey)&&sha(bindingHash)&&id(fileId),'invalid-provider-allocation');
     db.prepare('INSERT INTO local_photo_drive_allocations VALUES(?,?,?,?) ON CONFLICT(scope,asset_key) DO NOTHING').run(claim.scope,assetKey,bindingHash,fileId);
     const saved=db.prepare('SELECT * FROM local_photo_drive_allocations WHERE scope=? AND asset_key=?').get(claim.scope,assetKey);check(saved?.binding_hash===bindingHash,'provider-allocation-changed');return saved.file_id;
    });
   }
  }:{}),
  close(){db.close();}
 };
}
