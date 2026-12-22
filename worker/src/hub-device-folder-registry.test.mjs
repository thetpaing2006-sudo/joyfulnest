import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createDeviceFolderRegistry} from './hub-device-folder-registry.mjs';
import {buildDeviceDynamicProvisioner,buildDeviceDynamicRouting} from './hub-device-runtime.mjs';

const owner={family_id:'f',user_id:'u',role:'owner'};
const foreign={family_id:'g',user_id:'v',role:'owner'};
function fixture(t){
 const raw=new DatabaseSync(':memory:');t.after(()=>raw.close());
 raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE family_members(family_id TEXT,user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE family_recovery_jobs(id TEXT PRIMARY KEY,source_family_id TEXT,target_family_id TEXT);
 CREATE TABLE family_drive_connections(family_id TEXT PRIMARY KEY,root_folder_id TEXT,refresh_token_encrypted TEXT);
 CREATE TABLE family_drive_accounts(id TEXT PRIMARY KEY,family_id TEXT,root_folder_id TEXT,refresh_token_encrypted TEXT,is_active INTEGER,connected_at TEXT);
 CREATE TABLE family_memory_albums(id TEXT,family_id TEXT,drive_account_id TEXT);
 INSERT INTO users VALUES('u','active'),('v','active'),('guest','active');
 INSERT INTO family_members VALUES('f','u','owner','active'),('g','v','owner','active'),('f','guest','guest','active');
 INSERT INTO family_drive_connections VALUES('f','root-primary','fixture'),('g','root-g','fixture');
 INSERT INTO family_drive_accounts VALUES('a','f','root-a','fixture',1,'00'),('b','f','root-b','fixture',0,'01'),('c','f','root-c','fixture',0,'02'),('x','g','root-x','fixture',1,'00');`);
 raw.exec(readFileSync(new URL('../pilots/hub-device-photos/hub-device-folder-registry-draft.sql',import.meta.url),'utf8'));
 const queries=[],calls=[],tokens=[],files=new Map(),health=new Map();
 const state={generated:0,created:0,lose:false,corrupt:false,beforePost:null,afterGenerate:null,afterRead:null,wrongConnection:null,invalidIds:false};
 const env={DB:{prepare(sql){return {bind:(...args)=>({
  first:async()=>{queries.push(sql);return raw.prepare(sql).get(...args);},
  all:async()=>{queries.push(sql);return {results:raw.prepare(sql).all(...args)};},
  run:async()=>{queries.push(sql);return {meta:{changes:raw.prepare(sql).run(...args).changes}};}
 })};}}};
 const getConnection=async(e,f,a)=>{
  assert.equal(e,env);
  if(state.wrongConnection)return state.wrongConnection;
  return a===null?raw.prepare("SELECT * FROM family_drive_connections WHERE family_id=? AND refresh_token_encrypted<>''").get(f):
   raw.prepare("SELECT * FROM family_drive_accounts WHERE family_id=? AND id=? AND refresh_token_encrypted<>''").get(f,a);
 };
 const getToken=async(e,f,album,a)=>{assert.equal(e,env);assert.equal(album,null);tokens.push([f,a]);return 'token-'+f+'-'+(a??'primary');};
 const request=async(e,f,url,options,source)=>{
  assert.equal(e,env);assert.equal(source,'hub-device-folder');
  const u=new URL(url),token=options.headers.Authorization,method=options.method||'GET';
  assert.equal(u.origin,'https://www.googleapis.com');assert.ok(token.startsWith('Bearer token-'+f+'-'));
  calls.push([f,token,method,u.pathname]);
  const json=(body,status=200)=>Response.json(body,{status});
  if(u.pathname.endsWith('/generateIds')){
   const id='folder-'+(++state.generated);
   if(state.afterGenerate)await state.afterGenerate();
   return json({ids:state.invalidIds?[id,'extra']:[id]});
  }
  if(method==='POST'){
   const m=JSON.parse(options.body),row=raw.prepare('SELECT * FROM hub_device_folders WHERE folder_id=?').get(m.id);
   assert.ok(row);assert.equal(row.family_id,f);assert.equal(row.root_folder_id,m.parents[0]);
   assert.equal(token,'Bearer token-'+f+'-'+(row.drive_account_id??'primary'));
   assert.equal(m.appProperties.driveAccountKey,row.drive_account_id===null?'primary':'account:'+row.drive_account_id);
   if(state.beforePost)await state.beforePost();
   if(files.has(m.id))return json({},409);
   state.created++;files.set(m.id,{...m,trashed:false});
   if(state.lose){state.lose=false;throw Error('Lost create response');}
   return json({id:m.id});
  }
  const m=files.get(u.pathname.split('/').at(-1));
  if(!m)return json({},404);
  if(state.afterRead)await state.afterRead();
  return json(state.corrupt?{...m,appProperties:{...m.appProperties,driveAccountKey:'wrong'}}:m);
 };
 const provision=buildDeviceDynamicProvisioner(env,'f',{getConnection,getToken,request});
 const registry=createDeviceFolderRegistry({db:env.DB,familyId:'f'});
 const route=buildDeviceDynamicRouting(env,'f',{getConnection,getToken,checkCapacity:async(e,f,t,n)=>{assert.equal(e,env);assert.equal(f,'f');assert.ok(n>0);return health.get(t)??null;}});
 const rows=()=>raw.prepare('SELECT * FROM hub_device_folders ORDER BY family_id,drive_account_id').all().map(r=>({...r}));
 return {raw,env,state,files,health,queries,calls,tokens,provision,registry,route,rows,getConnection,getToken,request};
}
test('one independent ready folder per connected account, stable retry, family isolation',async t=>{
 const f=fixture(t);
 for(const a of [null,'a','b'])assert.deepEqual(await f.provision(owner,a),{ready:true});
 const first=f.rows();assert.equal(first.length,3);assert.equal(new Set(first.map(r=>r.folder_id)).size,3);
 for(const a of [null,'a','b'])assert.deepEqual(await f.provision(owner,a),{ready:true});
 assert.deepEqual(f.rows(),first);assert.equal(f.state.generated,3);assert.equal(f.state.created,3);
 assert.equal(await f.registry.getFolder('g','x','root-x'),null);
 assert.equal(await f.registry.getFolder('f','a','root-b'),null);
 assert.equal(await f.registry.getFolder('f','a','root-a').then(r=>r.folder_id),first[1].folder_id);
});
test('allocated ID survives lost Drive response, readback marks ready without duplicate',async t=>{
 const f=fixture(t);f.state.lose=true;
 await assert.rejects(f.provision(owner,'a'),/Lost create response/);
 const original=f.rows()[0];assert.equal(original.state,'allocated');
 assert.equal(await f.registry.getFolder('f','a','root-a'),null);
 await f.provision(owner,'a');
 assert.deepEqual(f.rows(),[{...original,state:'ready'}]);
 assert.equal(f.state.generated,1);assert.equal(f.state.created,1);
});
test('concurrent primary provisioning converges on one durable and physical folder',async t=>{
 const f=fixture(t);let n=0,release;const gate=new Promise(r=>release=r);
 f.state.afterGenerate=async()=>{if(++n===2)release();await gate;};
 await Promise.all([f.provision(owner,null),f.provision(owner,null)]);
 assert.equal(f.rows().length,1);assert.equal(f.rows()[0].state,'ready');
 assert.equal(f.state.generated,2);assert.equal(f.state.created,1);
});
test('ready folder missing or mutated never recreated or replaced',async t=>{
 const f=fixture(t);await f.provision(owner,'a');const original=f.rows()[0];
 f.state.corrupt=true;await assert.rejects(f.provision(owner,'a'),/identity mismatch/);
 f.state.corrupt=false;f.files.delete(original.folder_id);
 await assert.rejects(f.provision(owner,'a'),/readback unavailable/);
 assert.deepEqual(f.rows(),[original]);assert.equal(f.state.generated,1);assert.equal(f.state.created,1);
});
test('foreign guest spoofed inactive owner and invalid account cannot provision',async t=>{
 const f=fixture(t);
 for(const s of [foreign,{...owner,role:'guest'},{...owner,user_id:'guest'},{...owner,user_id:'missing'}])await assert.rejects(f.provision(s,'a'),/owner required/);
 await assert.rejects(f.provision(owner,undefined),/owner required/);
 await assert.rejects(f.provision(owner,'x'),/connection unavailable/);
 f.raw.exec("UPDATE users SET status='disabled' WHERE id='u'");
 await assert.rejects(f.provision(owner,'a'),/owner required/);
 assert.deepEqual(f.tokens,[]);assert.deepEqual(f.calls,[]);assert.deepEqual(f.rows(),[]);
});
test('invalid generated folder ID never persisted or created',async t=>{
 const f=fixture(t);f.state.invalidIds=true;
 await assert.rejects(f.provision(owner,'a'),/Invalid folder ID/);
 assert.deepEqual(f.rows(),[]);assert.equal(f.state.created,0);
});
test('root change, wrong connection or disconnected account fails closed',async t=>{
 const f=fixture(t);await f.provision(owner,'a');const original=f.rows()[0],tokens=f.tokens.length;
 f.raw.exec("UPDATE family_drive_accounts SET root_folder_id='new-root' WHERE id='a'");
 await assert.rejects(f.provision(owner,'a'),/Pinned folder mismatch/);
 assert.equal(await f.registry.getFolder('f','a','new-root'),null);
 f.state.wrongConnection={family_id:'g',id:'a',root_folder_id:'root-a',refresh_token_encrypted:'fixture'};
 await assert.rejects(f.provision(owner,'a'),/connection unavailable/);
 f.state.wrongConnection=null;f.raw.exec("UPDATE family_drive_accounts SET refresh_token_encrypted='' WHERE id='a'");
 await assert.rejects(f.provision(owner,'a'),/connection unavailable/);
 assert.deepEqual(f.rows(),[original]);assert.equal(f.tokens.length,tokens);
});
test('recovery lock during ID generation prevents reservation and external creation',async t=>{
 const f=fixture(t);
 f.state.afterGenerate=()=>f.raw.exec("INSERT INTO family_recovery_jobs VALUES('job','f','g')");
 await assert.rejects(f.provision(owner,'a'),/recovery\/write lock/);
 assert.deepEqual(f.rows(),[]);assert.equal(f.state.created,0);
});
test('recovery lock after creation prevents ready transition; retry reconciles identical folder',async t=>{
 const f=fixture(t);
 f.state.afterRead=()=>f.raw.exec("INSERT INTO family_recovery_jobs VALUES('job','f','g')");
 await assert.rejects(f.provision(owner,'a'),/recovery\/write lock/);
 const original=f.rows()[0];assert.equal(original.state,'allocated');
 f.state.afterRead=null;f.raw.exec('DELETE FROM family_recovery_jobs');
 await f.provision(owner,'a');
 assert.deepEqual(f.rows(),[{...original,state:'ready'}]);assert.equal(f.state.created,1);
});
test('SQL draft rejects duplicate primary, foreign account, readiness bypass, mutation and deletion',async t=>{
 const f=fixture(t);await f.provision(owner,null);await f.provision(owner,'a');
 const insert=f.raw.prepare('INSERT INTO hub_device_folders VALUES(?,?,?,?,?)');
 assert.throws(()=>insert.run('f',null,'root-primary','different','allocated'),/UNIQUE/);
 assert.throws(()=>insert.run('f','a','root-a','different','allocated'),/UNIQUE/);
 assert.throws(()=>insert.run('f','x','root-x','different','allocated'),/Invalid folder reservation/);
 assert.throws(()=>insert.run('f','b','root-b','different','ready'),/Invalid folder reservation/);
 assert.throws(()=>f.raw.exec("UPDATE hub_device_folders SET folder_id='different' WHERE drive_account_id='a'"),/Invalid folder transition/);
 assert.throws(()=>f.raw.exec("DELETE FROM hub_device_folders"),/lifecycle reconciliation/);
});
test('dynamic routing requires ready folder before new reservation; confirmed full skips unready standby',async t=>{
 const f=fixture(t);
 assert.equal(await f.route.selectDriveAccount('f',100),undefined);
 await f.provision(owner,'a');await f.provision(owner,'c');
 assert.equal(await f.route.selectDriveAccount('f',100),'a');
 f.health.set('token-f-a',new Response(null,{status:409}));
 assert.equal(await f.route.selectDriveAccount('f',100),'c');
 const pinned=await f.route.resolveTarget('f','a');
 assert.equal(pinned.folder_id,f.rows().find(r=>r.drive_account_id==='a').folder_id);
 f.raw.exec("UPDATE family_drive_accounts SET is_active=CASE WHEN id='c' THEN 1 ELSE 0 END WHERE family_id='f'");
 assert.equal(await f.route.selectDriveAccount('f',100),'c');
 assert.deepEqual(await f.route.resolveTarget('f','a'),pinned);
 assert.equal(await f.route.resolveTarget('f','b'),null);
 assert.equal(await f.route.resolveTarget('g','x'),null);
});
