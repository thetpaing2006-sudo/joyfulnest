import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createDeviceAccountSelector,MAX_DEVICE_STANDBYS} from './hub-device-account-selection.mjs';
import {buildDeviceDynamicRouting} from './hub-device-runtime.mjs';
import {HUB_PHOTO_LIMITS} from '../pilots/hub-device-photos/hub-device-photo-policy.mjs';

const full=()=>new Response(null,{status:409});
const unknown=()=>new Response(null,{status:503});
function fixture(t){
 const raw=new DatabaseSync(':memory:');t.after(()=>raw.close());
 raw.exec(`CREATE TABLE family_drive_accounts(id TEXT PRIMARY KEY,family_id TEXT,root_folder_id TEXT,refresh_token_encrypted TEXT,is_active INTEGER,connected_at TEXT);
 CREATE TABLE family_drive_connections(family_id TEXT PRIMARY KEY,root_folder_id TEXT,refresh_token_encrypted TEXT);
 CREATE TABLE family_memory_albums(id TEXT,family_id TEXT,drive_account_id TEXT);
 INSERT INTO family_drive_connections VALUES('f','root-primary','fixture'),('g','root-g','fixture');
 INSERT INTO family_drive_accounts VALUES
 ('active','f','root-active','fixture',1,'00'),
 ('used','f','root-used','fixture',0,'01'),
 ('foreign','g','root-foreign','fixture',0,'01'),
 ('disconnected','f','root-disconnected','',0,'01'),
 ('b','f','root-b','fixture',0,'02'),
 ('a','f','root-a','fixture',0,'02'),
 ('c','f','root-c','fixture',0,'03');
 INSERT INTO family_memory_albums VALUES('used-album','f','used');`);
 const queries=[],connections=[],tokens=[],probes=[],health=new Map(),overrides=new Map();
 const db={prepare:sql=>({bind:(...args)=>({all:async()=>{queries.push([sql,args]);return {results:raw.prepare(sql).all(...args)};}})})};
 const getConnection=async(f,a)=>{
  connections.push([f,a]);
  if(overrides.has(a))return overrides.get(a);
  return a===null?raw.prepare("SELECT * FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''").get(f):
   raw.prepare("SELECT * FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''").get(f,a);
 };
 const getToken=async(f,a)=>{tokens.push([f,a]);return a??'primary';};
 const checkCapacity=async(f,token,bytes)=>{
  probes.push([f,token,bytes]);const response=health.get(token);
  if(response instanceof Error)throw response;
  return health.has(token)?response:null;
 };
 const deps={db,familyId:'f',getConnection,getToken,checkCapacity};
 return {raw,queries,connections,tokens,probes,health,overrides,deps,select:createDeviceAccountSelector(deps)};
}
test('active available: exact family, full batch bytes, no standby scan',async t=>{
 const f=fixture(t);assert.equal(await f.select('f',1234),'active');
 assert.equal(f.queries.length,1);assert.deepEqual(f.probes,[['f','active',1234]]);
});
test('no active secondary: legacy primary is selected, not arbitrary account',async t=>{
 const f=fixture(t);f.raw.exec("UPDATE family_drive_accounts SET is_active=0 WHERE family_id='f'");
 assert.equal(await f.select('f',1234),null);assert.deepEqual(f.probes,[['f','primary',1234]]);
});
test('confirmed full: deterministic bounded standby order skips ineligible and unavailable accounts',async t=>{
 const f=fixture(t);f.health.set('active',full());f.health.set('a',unknown());
 const before=f.raw.prepare('SELECT id,is_active FROM family_drive_accounts ORDER BY id').all();
 assert.equal(await f.select('f',2250000),'b');
 assert.deepEqual(f.probes,[['f','active',2250000],['f','a',2250000],['f','b',2250000]]);
 assert.deepEqual(f.raw.prepare('SELECT id,is_active FROM family_drive_accounts ORDER BY id').all(),before);
 assert.equal(f.queries.length,2);
});
test('primary full can use eligible secondary without changing active flag',async t=>{
 const f=fixture(t);f.raw.exec("UPDATE family_drive_accounts SET is_active=0 WHERE family_id='f'");
 f.health.set('primary',full());f.health.set('active',full());
 assert.equal(await f.select('f',12),'a');
 assert.deepEqual(f.probes.map(x=>x[1]),['primary','active','a']);
 assert.equal(f.raw.prepare("SELECT count(*) AS n FROM family_drive_accounts WHERE family_id='f' AND is_active=1").get().n,0);
});
test('unknown, malformed or failed capacity checks do not trigger failover',async t=>{
 const f=fixture(t);
 for(const value of [unknown(),undefined,false,{status:409},new Error('OAuth timeout')]){
  f.health.set('active',value);f.queries.length=0;f.probes.length=0;
  assert.equal(await f.select('f',100),undefined);
  assert.equal(f.queries.length,1);assert.deepEqual(f.probes,[['f','active',100]]);
 }
});
test('missing, wrong-family or wrong-account connections never reach credentials',async t=>{
 const f=fixture(t);
 const valid={family_id:'f',id:'active',root_folder_id:'root-active',refresh_token_encrypted:'fixture'};
 for(const row of [undefined,{...valid,family_id:'g'},{...valid,id:'b'},{...valid,root_folder_id:''},{...valid,refresh_token_encrypted:''}]){
  f.overrides.set('active',row);assert.equal(await f.select('f',100),undefined);
 }
 assert.deepEqual(f.tokens,[]);assert.deepEqual(f.probes,[]);
});
test('multiple actives, foreign family and invalid byte counts fail closed',async t=>{
 const f=fixture(t);
 for(const size of [undefined,0,-1,1.5,Infinity,'12',HUB_PHOTO_LIMITS.totalBytes+1])assert.equal(await f.select('f',size),undefined);
 assert.equal(await f.select('g',100),undefined);assert.deepEqual(f.queries,[]);
 f.raw.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='b'");
 assert.equal(await f.select('f',100),undefined);assert.deepEqual(f.probes,[]);
});
test('standby probing is capped even when later healthy accounts exist',async t=>{
 const f=fixture(t);
 for(let i=0;i<6;i++){
  const id='standby-'+i;
  f.raw.prepare('INSERT INTO family_drive_accounts VALUES(?,?,?,?,?,?)').run(id,'f','root-'+id,'fixture',0,'04');
  f.health.set(id,full());
 }
 for(const id of ['active','a','b','c'])f.health.set(id,full());
 f.health.set('standby-1',null);
 assert.equal(await f.select('f',100),undefined);
 assert.equal(f.probes.length,MAX_DEVICE_STANDBYS+1);
 assert.ok(!f.probes.some(x=>x[1]==='standby-1'));
});
test('dynamic routing composition uses Worker callback signatures and exact pinned account after active changes',async t=>{
 const f=fixture(t),env={DB:f.deps.db};
 const route=buildDeviceDynamicRouting(env,'f',{
  getConnection:async(e,family,a)=>{assert.equal(e,env);return f.deps.getConnection(family,a);},
  getToken:async(e,family,album,a)=>{assert.equal(e,env);assert.equal(album,null);return f.deps.getToken(family,a);},
  checkCapacity:async(e,family,token,n)=>{assert.equal(e,env);return f.deps.checkCapacity(family,token,n);},
  getFolder:async(family,a,root)=>({family_id:family,drive_account_id:a,root_folder_id:root,folder_id:'folder-'+(a??'primary'),state:'ready'})
 });
 f.health.set('active',full());
 const account=await route.selectDriveAccount('f',100);assert.equal(account,'a');
 f.raw.exec("UPDATE family_drive_accounts SET is_active=CASE WHEN id='b' THEN 1 ELSE 0 END WHERE family_id='f'");
 assert.equal(await route.selectDriveAccount('f',100),'b');
 const queries=f.queries.length,probes=f.probes.length;
 assert.deepEqual(await route.resolveTarget('f',account),{drive_account_id:'a',root_folder_id:'root-a',folder_id:'folder-a',token:'a'});
 assert.equal(await route.resolveTarget('g',account),null);
 f.raw.exec("UPDATE family_drive_accounts SET refresh_token_encrypted='' WHERE id='a'");
 assert.equal(await route.resolveTarget('f',account),null);
 assert.equal(f.queries.length,queries);assert.equal(f.probes.length,probes);
});
