import test from 'node:test';
import assert from 'node:assert/strict';
import {migratedFixture} from './photo-v2-0022-double.mjs';
import {createPhotoV2FolderProvisioner} from '../worker/src/photo-v2-folder-provision.mjs';
import {handleProductionPhotoV2,PHOTO_V2_PRODUCTION_ORIGIN as origin} from '../worker/src/photo-v2-production-bridge.mjs';
import worker from '../worker/src/index.js';
import {createPhotoV2RegistrySelector} from '../worker/src/photo-v2-storage-runtime.mjs';
import {createPhotoV2FolderVerifier} from '../worker/pilots/hub-device-photos/photo-provider-v2.mjs';

const family='family1',owner={family_id:family,user_id:'owner1',role:'owner',session_id:'session1'};
const living={destination:'living',albumId:null},memory={destination:'memory',albumId:'album1'};
const privateTable='photo_v2_private_folders',livingTable='hub_device_folders';
const folder=(id,parent=null,props={})=>({id,parents:parent?[parent]:[],trashed:false,mimeType:'application/vnd.google-apps.folder',shared:false,owners:[{permissionId:'drive-owner'}],appProperties:props});
async function harness(t){
 const {db,wrap,verify}=migratedFixture(t);await verify();
 db.exec(`INSERT INTO families(id,name,created_at) VALUES('family1','Family','now'),('other','Other','now');
 INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES('owner1','fixture@example.test','Owner','fixture','fixture','now'),('parent1','parent@example.test','Parent','fixture','fixture','now');
 INSERT INTO family_members(id,family_id,user_id,role,created_at) VALUES('member1','family1','owner1','owner','now'),('member2','family1','parent1','parent','now');
 INSERT INTO sessions(id,user_id,family_id,token_hash,expires_at,created_at) VALUES('session1','owner1','family1','fixture','2099-01-01','now'),('session2','parent1','family1','fixture2','2099-01-01','now');
 INSERT INTO family_drive_connections(family_id,root_folder_id,refresh_token_encrypted,connected_at,updated_at) VALUES('family1','root1','fixture-primary','now','now');
 INSERT INTO family_drive_accounts(id,family_id,root_folder_id,google_account_email,refresh_token_encrypted,connected_at,updated_at,is_active) VALUES('secondary','family1','root2','secondary@example.test','fixture-secondary','now','now',0);
 INSERT INTO family_memory_albums(id,family_id,name,drive_folder_id,created_at,updated_at,drive_account_id) VALUES('album1','family1','Album','album-folder','now','now',NULL),('album2','family1','Second','album2-folder','now','now','secondary');`);
 const folders=new Map([['root1',folder('root1')],['root2',folder('root2')],['album-folder',folder('album-folder','root1')],['album2-folder',folder('album2-folder','root2')]]);
 const calls=[],oauth=[],creates=[],acls=new Map(),state={};
 const rows=table=>db.prepare('SELECT * FROM '+table+' ORDER BY drive_account_id').all();
 let sequence=0;
 const fetcher=async(url,opts)=>{
  const u=new URL(url),method=opts.method??'GET',id=u.pathname.split('/').at(-1);
  assert.equal(u.origin,'https://www.googleapis.com');assert.equal(opts.redirect,'error');assert.ok(opts.signal);
  const authorization=new Headers(opts.headers).get('Authorization');
  assert.match(authorization,/^Bearer fixture-(primary|secondary)$/);
  calls.push({method,path:u.pathname,authorization});
  if(state.beforeFetch)await state.beforeFetch({method,id,url:u});
  if(id==='generateIds'){const result='generated-'+(++sequence);if(state.afterGenerate)await state.afterGenerate();return Response.json({ids:[result]});}
  if(method==='POST'){
   assert.equal(u.pathname,'/drive/v3/files');
   const m=JSON.parse(opts.body),table=m.appProperties.joyfulnestPurpose==='photo-v2-private'?privateTable:livingTable;
   const allocated=rows(table).find(r=>r.folder_id===m.id);
   assert.ok(allocated,'physical creation must follow durable allocation');assert.ok(allocated.state==='allocated'||allocated.state==='ready'&&folders.has(m.id));
   assert.equal(allocated.root_folder_id,m.parents[0]);assert.equal(m.appProperties.familyId,family);
   assert.equal(authorization,'Bearer fixture-'+(allocated.drive_account_id===null?'primary':'secondary'));
   if(folders.has(m.id))return new Response('',{status:409});
   folders.set(m.id,folder(m.id,m.parents[0],m.appProperties));creates.push(m);
   if(state.afterCreate)await state.afterCreate(m);
   if(state.lost){state.lost=false;throw Error('lost response');}
   return Response.json({id:m.id});
  }
  if(id==='permissions'){
   const fid=u.pathname.split('/').at(-2);
   return Response.json(acls.get(fid)??{permissions:[{id:'drive-owner',type:'user',role:'owner'}]});
  }
  if(state.nullMetadata===id)return Response.json(null);
  return folders.has(id)?Response.json(folders.get(id)):new Response('',{status:404});
 };
 const env={DB:wrap,PHOTOS:{get:async()=>{throw Error('unexpected R2');}},APP_ORIGIN:origin,
  PHOTO_V2_EARLY_ACCESS:'true',PHOTO_V2_FAMILY_ID:family,PHOTO_V2_WRITES_ENABLED:'false',PHOTO_V2_PROVISIONING_ENABLED:'true',
  TOKEN_ENCRYPTION_KEY:'fixture',GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture'};
 const deps={getSession:async()=>owner,decrypt:async x=>x,oauthFetcher:async(url,opts)=>{
  assert.equal(url,'https://oauth2.googleapis.com/token');const token=opts.body.get('refresh_token');oauth.push(token);
  return Response.json({access_token:token,expires_in:3600});
 },driveRuntime:{fetcher}};
 const req=(action,input,{requestOrigin=origin,host=origin}={})=>new Request(host+'/api/family/photo-v2/'+action,{method:'POST',headers:{Origin:requestOrigin,'content-type':'application/json'},body:JSON.stringify(input)});
 const send=(action,input,override={},requestOptions={})=>handleProductionPhotoV2(req(action,input,requestOptions),env,{...deps,...override});
 const plan=async(q=living)=>{const result=await send('provision-plan',q);assert.equal(result.status,200);return result.json();};
 const payload=(q,p)=>({...q,routeToken:p.routeToken,acknowledgement:p.acknowledgement});
 const provision=async(q=living,p=null)=>send('provision',payload(q,p??await plan(q)));
 return {db,env,folders,calls,oauth,creates,acls,state,rows,send,plan,payload,provision,deps,req,fetcher};
}
test('08H884 actual Worker route default off before DB/auth/session/body',async()=>{
 const env={APP_ORIGIN:origin,PHOTO_V2_EARLY_ACCESS:'true',PHOTO_V2_FAMILY_ID:family,PHOTO_V2_WRITES_ENABLED:'false',
  DB:{prepare(){throw Error('must not read DB');}}};
 const request=new Request(origin+'/api/family/photo-v2/provision',{method:'POST',headers:{Origin:origin},body:'invalid'});
 assert.equal((await worker.fetch(request,env,{})).status,404);
});
test('08H884 flag combinations refuse provisioning and publication while provisioning mode active',async t=>{
 const h=await harness(t);
 h.env.PHOTO_V2_WRITES_ENABLED='true';
 assert.equal((await h.send('provision-plan',living)).status,404);
 assert.equal((await h.send('publish',{})).status,404);
 h.env.PHOTO_V2_WRITES_ENABLED='false';h.env.PHOTO_V2_PROVISIONING_ENABLED='false';
 assert.equal((await h.send('provision-plan',living)).status,404);
 assert.equal(h.calls.length,0);assert.equal(h.oauth.length,0);
});
test('08H884 plan requires owner, current session, primary family and exact origin',async t=>{
 const h=await harness(t);
 const parent={family_id:family,user_id:'parent1',role:'parent',session_id:'session2'};
 for(const s of [parent,{...owner,role:'guest'},{...owner,family_id:'other'},{...owner,session_id:'stale'}]){
  assert.equal((await h.send('provision-plan',living,{getSession:async()=>s})).status,403);
 }
 assert.equal((await h.send('provision-plan',living,{getSession:async()=>null})).status,401);
 assert.equal((await h.send('provision-plan',living,{}, {requestOrigin:'https://foreign.test'})).status,403);
 assert.equal((await h.send('provision-plan',living,{}, {host:'https://foreign.test'})).status,404);
 assert.equal(h.calls.length,0);assert.equal(h.oauth.length,0);
});
test('08H884 plan reads exact metadata only; rejects unknown inputs; no provider or registry side effects',async t=>{
 const h=await harness(t),p=await h.plan();
 assert.deepEqual(Object.keys(p).sort(),['acknowledgement','destination','livingState','privateState','productionReady','recoveryInterlock','routeToken'].sort());
 assert.equal(p.privateState,'missing');assert.equal(p.livingState,'missing');assert.equal(p.recoveryInterlock,true);assert.match(p.routeToken,/^[a-f0-9]{64}$/);
 assert.equal((await h.send('provision-plan',{...living,rootFolderId:'forged'})).status,400);
 assert.equal((await h.send('provision-plan',{destination:'memory',albumId:'unknown'})).status,409);
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.rows(livingTable).length,0);assert.equal(h.calls.length,0);assert.equal(h.oauth.length,0);
});
test('08H884 explicit acknowledgement and exact plan token required',async t=>{
 const h=await harness(t),p=await h.plan();
 assert.equal((await h.send('provision',{...h.payload(living,p),acknowledgement:'yes'})).status,400);
 assert.equal((await h.send('provision',{...h.payload(living,p),routeToken:'0'.repeat(64)})).status,409);
 assert.equal(h.calls.length,0);assert.equal(h.oauth.length,0);
});
test('08H884 primary Living provisioning allocates before creation; repeat exact request reuses and retains 0022 recovery interlock',async t=>{
 const h=await harness(t),p=await h.plan(),r=await h.provision(living,p);
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ready:true,destination:'living',privateState:'ready',livingState:'ready',recoveryInterlock:true,productionReady:false});
 assert.equal(h.creates.length,2);assert.equal(h.rows(privateTable)[0].state,'ready');assert.equal(h.rows(livingTable)[0].state,'ready');
 assert.equal(h.rows(privateTable)[0].drive_account_id,null);assert.equal(h.creates[0].appProperties.driveAccountKey,'primary');
 assert.equal((await h.provision(living,p)).status,200);assert.equal(h.creates.length,2);
 const insert=h.db.prepare("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES(?,?,?,?,?,0,'now','now','now')");
 for(const [from,to] of [['family1','other'],['other','family1']])assert.throws(()=>insert.run('r','i','owner1',from,to),/reconciliation required/);
});
test('08H884 Memory exact album pin overrides active account; only private folder allocated',async t=>{
 const h=await harness(t);h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");
 const p=await h.plan(memory);assert.equal(p.livingState,null);
 assert.equal((await h.provision(memory,p)).status,200);
 assert.equal(h.creates.length,1);assert.equal(h.rows(livingTable).length,0);assert.equal(h.rows(privateTable)[0].drive_account_id,null);
 assert.deepEqual(h.oauth,['fixture-primary']);
});
test('08H884 secondary Living and secondary Memory use same exact second-account private registry, no fallback',async t=>{
 const h=await harness(t);h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");
 assert.equal((await h.provision()).status,200);
 assert.equal(h.rows(privateTable)[0].drive_account_id,'secondary');assert.equal(h.rows(livingTable)[0].root_folder_id,'root2');
 assert.equal(h.creates[0].appProperties.driveAccountKey,'account:secondary');
 assert.equal((await h.provision({destination:'memory',albumId:'album2'})).status,200);assert.equal(h.creates.length,2);
 assert.ok(h.calls.every(c=>c.authorization==='Bearer fixture-secondary'));
});
test('08H884 account or album pin changed after plan rejects before provider',async t=>{
 const h=await harness(t),p=await h.plan(),m=await h.plan(memory);
 h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");
 assert.equal((await h.provision(living,p)).status,409);
 h.db.exec("UPDATE family_memory_albums SET drive_folder_id='new-album-folder',drive_account_id='secondary' WHERE id='album1'");
 assert.equal((await h.provision(memory,m)).status,409);
 assert.equal(h.calls.length,0);assert.equal(h.oauth.length,0);
});
test('08H884 shared root, extra ACL, shared Drive or ACL pagination prevents irreversible registry allocation',async t=>{
 const h=await harness(t),p=await h.plan(),root=h.folders.get('root1');
 root.shared=true;assert.equal((await h.provision(living,p)).status,503);root.shared=false;
 root.driveId='shared-drive';assert.equal((await h.provision(living,p)).status,503);delete root.driveId;
 h.acls.set('root1',{permissions:[{id:'drive-owner',type:'user',role:'owner'},{id:'anyone',type:'anyone',role:'reader'}]});
 assert.equal((await h.provision(living,p)).status,503);
 h.acls.set('root1',{nextPageToken:'more',permissions:[{id:'drive-owner',type:'user',role:'owner'}]});
 assert.equal((await h.provision(living,p)).status,503);
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.rows(livingTable).length,0);assert.equal(h.creates.length,0);
});
test('08H884 existing Memory archive must be direct child, same owner and private ACL before reservation',async t=>{
 const h=await harness(t),p=await h.plan(memory),album=h.folders.get('album-folder');
 album.parents=['root2'];assert.equal((await h.provision(memory,p)).status,503);album.parents=['root1'];
 album.owners=[{permissionId:'different'}];assert.equal((await h.provision(memory,p)).status,503);album.owners=[{permissionId:'drive-owner'}];
 album.shared=true;assert.equal((await h.provision(memory,p)).status,503);
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.creates.length,0);
});
test('08H884 existing ready folder missing or wrong tag never replaced or silently reallocated',async t=>{
 const h=await harness(t);
 h.db.exec("INSERT INTO photo_v2_private_folders VALUES('family1',NULL,'root1','existing','allocated'); UPDATE photo_v2_private_folders SET state='ready'");
 const p=await h.plan();assert.equal(p.privateState,'ready');
 assert.equal((await h.provision(living,p)).status,503);
 h.folders.set('existing',folder('existing','root1',{joyfulnestPurpose:'wrong',familyId:family,driveAccountKey:'primary'}));
 assert.equal((await h.provision(living,p)).status,503);
 assert.equal(h.rows(privateTable)[0].folder_id,'existing');assert.equal(h.rows(livingTable).length,0);assert.equal(h.creates.length,0);
});
test('08H884 lost create response leaves allocated, retry verifies same Drive ID and finishes once',async t=>{
 const h=await harness(t),p=await h.plan();h.state.lost=true;
 assert.equal((await h.provision(living,p)).status,503);
 const before=h.rows(privateTable)[0];assert.equal(before.state,'allocated');assert.equal(h.creates.length,1);
 assert.equal((await h.provision(living,p)).status,200);assert.equal(h.rows(privateTable)[0].folder_id,before.folder_id);
 assert.equal(h.rows(privateTable)[0].state,'ready');assert.equal(h.creates.length,2);
});
test('08H884 owner revoked after generateIds blocks reservation and physical create',async t=>{
 const h=await harness(t),p=await h.plan();
 h.state.afterGenerate=()=>h.db.exec("DELETE FROM sessions WHERE id='session1'");
 assert.equal((await h.provision(living,p)).status,403);
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.creates.length,0);
});
test('08H884 owner revoked after physical create preserves allocated row; no ready transition',async t=>{
 const h=await harness(t),p=await h.plan();
 h.state.afterCreate=()=>h.db.exec("DELETE FROM sessions WHERE id='session1'");
 assert.equal((await h.provision(living,p)).status,403);
 assert.equal(h.rows(privateTable)[0].state,'allocated');assert.equal(h.rows(livingTable).length,0);assert.equal(h.creates.length,1);
});
test('08H884 actual recovery job on either family side denies provisioning before provider access',async t=>{
 const h=await harness(t),p=await h.plan();
 const insert=h.db.prepare("INSERT INTO family_recovery_jobs(id,invitation_id,user_id,source_family_id,target_family_id,expected_count,available_at,created_at,updated_at) VALUES(?,?,?,?,?,0,'now','now','now')");
 for(const [from,to] of [[family,'other'],['other',family]]){
  insert.run('r','i','owner1',from,to);
  assert.equal((await h.provision(living,p)).status,403);h.db.exec("DELETE FROM family_recovery_jobs WHERE id='r'");
 }
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.calls.length,0);
});
test('08H884 direct internal factory cannot bypass default-off configuration or schema drift',async t=>{
 const h=await harness(t),p=await h.plan();h.env.PHOTO_V2_PROVISIONING_ENABLED='false';
 assert.throws(()=>createPhotoV2FolderProvisioner({enabled:true,env:h.env,familyId:family,...h.deps}),/provision-disabled/);
 h.env.PHOTO_V2_PROVISIONING_ENABLED='true';h.db.exec('DROP TRIGGER photo_v2_private_ready');
 assert.equal((await h.provision(living,p)).status,503);assert.equal(h.calls.length,0);
});
test('08H884 invalid success metadata or non-private child after create leaves immutable allocation, never ready',async t=>{
 const h=await harness(t),p=await h.plan();
 h.state.afterCreate=m=>{h.state.nullMetadata=m.id;};
 assert.equal((await h.provision(living,p)).status,503);
 assert.equal(h.rows(privateTable)[0].state,'allocated');assert.equal(h.creates.length,1);
 const id=h.rows(privateTable)[0].folder_id;delete h.state.nullMetadata;delete h.state.afterCreate;
 h.acls.set(id,{permissions:[{id:'drive-owner',type:'user',role:'owner'},{id:'other',type:'user',role:'reader'}]});
 assert.equal((await h.provision(living,p)).status,503);
 assert.equal(h.rows(privateTable)[0].state,'allocated');assert.equal(h.rows(livingTable).length,0);assert.equal(h.creates.length,1);
 h.acls.delete(id);
 assert.equal((await h.provision(living,p)).status,200);assert.equal(h.creates.length,2);
});
test('08H884 parallel same-plan operations use winning registry IDs; no duplicate folder',async t=>{
 const h=await harness(t),p=await h.plan();
 const results=await Promise.all([h.provision(living,p),h.provision(living,p)]);
 assert.ok(results.some(r=>r.status===200));
 assert.ok(results.every(r=>[200,409,503].includes(r.status)));
 assert.equal((await h.provision(living,p)).status,200);
 assert.equal(h.rows(privateTable).length,1);assert.equal(h.rows(livingTable).length,1);assert.equal(h.creates.length,2);
 assert.equal(new Set(h.creates.map(m=>m.id)).size,2);
});
test('08H884 atomic SQL reservation checks owner again after preflight',async t=>{
 const h=await harness(t),p=await h.plan(),prepare=h.env.DB.prepare;
 let fired=false;
 h.env.DB.prepare=function(sql){
  const original=prepare.call(this,sql);
  if(!sql.startsWith('INSERT INTO photo_v2_private_folders'))return original;
  return {bind(...args){const s=original.bind(...args);return {...s,async run(){
   fired=true;h.db.exec("DELETE FROM sessions WHERE id='session1'");return s.run();
  }};}};
 };
 assert.equal((await h.provision(living,p)).status,403);assert.equal(fired,true);
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.creates.length,0);
});
test('08H884 atomic ready transition denies owner revocation at final SQL boundary',async t=>{
 const h=await harness(t),p=await h.plan(),prepare=h.env.DB.prepare;
 let fired=false;
 h.env.DB.prepare=function(sql){
  const original=prepare.call(this,sql);
  if(!sql.startsWith('UPDATE photo_v2_private_folders SET state='))return original;
  return {bind(...args){const s=original.bind(...args);return {...s,async run(){
   fired=true;h.db.exec("DELETE FROM sessions WHERE id='session1'");return s.run();
  }};}};
 };
 assert.equal((await h.provision(living,p)).status,403);assert.equal(fired,true);
 assert.equal(h.rows(privateTable)[0].state,'allocated');assert.equal(h.creates.length,1);
});
test('08H884 provisioned registry is directly consumed by existing storage selector and Drive ACL verifier',async t=>{
 const h=await harness(t);assert.equal((await h.provision()).status,200);
 const select=createPhotoV2RegistrySelector({enabled:true,db:h.env.DB,familyId:family,requestId:'request1',journal:{lookupRoute:async()=>null}});
 const verify=createPhotoV2FolderVerifier({enabled:true,familyId:family,request:(_family,url,opts)=>h.fetcher(url,opts),
  resolveTarget:async(s,q)=>({...await select(s,q),token:'fixture-primary'})});
 const proof=await verify(owner,{destination:'living',albumId:null});
 assert.equal(proof.privateFolderRestricted,true);assert.equal(proof.driveAccountId,null);
 assert.equal(proof.privateFolderId,h.rows(privateTable)[0].folder_id);assert.equal(proof.archiveFolderId,h.rows(livingTable)[0].folder_id);
});
test('08H884 active account switch at atomic reservation boundary creates no registry on old route',async t=>{
 const h=await harness(t),p=await h.plan(),prepare=h.env.DB.prepare;
 let fired=false;
 h.env.DB.prepare=function(sql){
  const original=prepare.call(this,sql);
  if(!sql.startsWith('INSERT INTO photo_v2_private_folders'))return original;
  return {bind(...args){const s=original.bind(...args);return {...s,async run(){
   fired=true;h.db.exec("UPDATE family_drive_accounts SET is_active=1 WHERE id='secondary'");return s.run();
  }};}};
 };
 assert.equal((await h.provision(living,p)).status,409);assert.equal(fired,true);
 assert.equal(h.rows(privateTable).length,0);assert.equal(h.creates.length,0);
});
