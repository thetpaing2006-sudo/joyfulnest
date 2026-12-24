import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import worker from './index.js';
import {registerLocalPhotoV2Fixture,handleLocalPhotoV2Fixture,PHOTO_V2_FIXTURE_ORIGIN,PHOTO_V2_FIXTURE_BASE} from './photo-v2-fixture-bridge.mjs';
const root=new URL('../',import.meta.url),ORIGIN='https://joyfulnest.test';

function d1(db){
 const make=(sql,args=[])=>({
  bind:(...a)=>make(sql,a),
  async first(){return db.prepare(sql).get(...args)??null},
  async all(){return {success:true,results:db.prepare(sql).all(...args)}},
  async run(){const r=db.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}}},
  exec(){const s=db.prepare(sql);if(s.columns().length)return {success:true,results:s.all(...args),meta:{changes:0}};return {success:true,results:[],meta:{changes:Number(s.run(...args).changes)}}}
 });
 return {prepare:make,async batch(list){db.exec('BEGIN');try{const out=list.map(s=>s.exec());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
}
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('schema.sql',root),'utf8'));
 const files=readdirSync(new URL('migrations/',root));
 const need=['family_hub_posts','hub_post_comments','hub_post_reactions','family_guest_permissions','family_media','family_memory_albums','memory_comments','memory_reactions','event_outbox','notifications'];
 const sources=[...files.filter(f=>f.endsWith('.sql')&&!/^002[2-9]/.test(f)).sort().map(f=>'migrations/'+f),...readdirSync(new URL('email-migrations/',root)).sort().map(f=>'email-migrations/'+f)];
 for(const f of sources){for(const s of readFileSync(new URL(f,root),'utf8').split(/;\s*\n/)){if(/CREATE (TABLE|INDEX|UNIQUE INDEX)|ALTER TABLE \w+ ADD/i.test(s)){try{db.exec(s)}catch{}}}}
 const have=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name));
 assert.deepEqual(need.filter(t=>!have.has(t)),[]);
 const now='2026-12-01T00:00:00.000Z';
 const run=(sql,...a)=>db.prepare(sql).run(...a);
 const add=(table,row)=>run(`INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(()=>'?')})`,...Object.values(row));
 for(const id of ['home','other'])add('families',{id,name:id,created_at:now});
 const tokens={};
 const cols=db.prepare('PRAGMA table_info(users)').all().filter(c=>c.notnull&&c.dflt_value===null).map(c=>c.name);
 const person=(name,family,role,token)=>{
  if(!db.prepare('SELECT 1 FROM users WHERE id=?').get(name)){const u={id:name,email:name+'@x.test',display_name:name,status:'active',created_at:now};for(const c of cols)if(!(c in u))u[c]='x';add('users',u);}
  add('family_members',{id:name+family,family_id:family,user_id:name,role,status:'active',created_at:now});
  tokens[token]=createHash('sha256').update(token).digest('hex');
  add('sessions',{id:'s-'+token.slice(0,3),user_id:name,family_id:family,token_hash:tokens[token],expires_at:'2099-01-01T00:00:00.000Z',created_at:now});
  return token;
 };
 const t={owner:person('owner','home','owner','a'.repeat(64)),guest:person('guest','home','guest','b'.repeat(64)),
  otherOwner:person('cousin','other','owner','c'.repeat(64)),connected:person('cousin','home','guest','d'.repeat(64)),admin:person('admin','other','owner','e'.repeat(64))};
 for(const [id,fam,shared] of [['p-shared','home',true],['p-private','home',false],['p-other','other',true]]){
  add('family_hub_posts',{id,family_id:fam,author_user_id:fam==='home'?'owner':'cousin',body:id,visibility:'family',created_at:now,updated_at:now});
  if(shared)add('app_settings',{key:'hub.audience.'+id,value_json:'true',scope:'family',family_id:fam,updated_at:now});
 }
 const env={DB:d1(db),GLOBAL_ADMIN_USER_ID:'admin',APP_ORIGIN:ORIGIN};
 const jobs=[],ctx={waitUntil:j=>jobs.push(Promise.resolve(j).catch(()=>{}))};
 const call=async(path,token,{method='GET',body,origin=ORIGIN}={})=>{
  const headers={Origin:origin,'Content-Type':'application/json'};
  if(token){const name=readFileSync(new URL('src/index.js',root),'utf8').match(/SESSION_COOKIE\s*=\s*["']([^"']+)/)[1];headers.Cookie=name+'='+token;}
  const r=await worker.fetch(new Request(ORIGIN+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})}),env,ctx);
  let data=null;try{data=await r.clone().json()}catch{}
  return {status:r.status,data};
 };
 const set=(enabled,familyId='home')=>call('/api/admin/family-beta',t.admin,{method:'POST',body:{familyId,enabled}});
 return {db,env,call,set,t,add,now};
}
const posts='/api/family/hub/posts',talk='/api/family/hub/interactions?postId=';
const ids=r=>r.data.posts.map(p=>p.id).sort();

test('default OFF denies guest and connected-family feed read, post, comment, reaction and media',async()=>{
 const x=setup();
 for(const who of [x.t.guest,x.t.connected]){
  for(const path of [posts,posts+'?postId=p-shared',posts+'?after=p-private']){const r=await x.call(path,who);assert.equal(r.status,403);assert.equal(r.data.posts,undefined);}
  assert.equal((await x.call(posts,who,{method:'POST',body:{body:'hi'}})).status,403);
  for(const [method,body] of [['GET'],['POST',{body:'hi'}],['PUT',{active:true}]])assert.equal((await x.call(talk+'p-shared',who,{method,body})).status,403);
  for(const target of ['&commentId=c1','&reactionUserId=owner'])assert.equal((await x.call(talk+'p-shared'+target,who,{method:'DELETE'})).status,403);
  assert.equal((await x.call('/api/family/hub/post-media?postId=p-shared',who)).status,403);
  assert.equal((await x.call(posts+'?postId=p-shared',who,{method:'DELETE'})).status,403);
 }
 for(const table of ['hub_post_comments','hub_post_reactions'])assert.equal(x.db.prepare(`SELECT count(*) n FROM ${table}`).get().n,0);
 assert.equal(x.db.prepare('SELECT count(*) n FROM family_hub_posts').get().n,3);
});
test('primary family keeps the whole feed while OFF',async()=>{
 const x=setup();
 assert.deepEqual(ids(await x.call(posts,x.t.owner)),['p-private','p-shared']);
 assert.equal((await x.call(posts,x.t.owner,{method:'POST',body:{body:'ours'}})).status,201);
 assert.equal((await x.call(talk+'p-private',x.t.owner,{method:'POST',body:{body:'ok'}})).status,200);
});
test('ON grants only the shared audience of that family',async()=>{
 const x=setup();assert.equal((await x.set(true)).status,200);
 for(const who of [x.t.guest,x.t.connected]){
  assert.ok(ids(await x.call(posts,who)).includes('p-shared'));
  assert.ok(!ids(await x.call(posts,who)).some(id=>id==='p-private'||id==='p-other'));
  assert.equal((await x.call(talk+'p-shared',who,{method:'POST',body:{body:'hi'}})).status,200);
  assert.equal((await x.call(talk+'p-shared',who,{method:'PUT',body:{active:true}})).status,200);
  assert.equal((await x.call(talk+'p-private',who)).status,404);
  assert.equal((await x.call(talk+'p-other',who)).status,404);
  assert.equal((await x.call(posts,who,{method:'POST',body:{body:'hello'}})).status,201);
 }
});
test('the switch for one family does not open another',async()=>{
 const x=setup();await x.set(true,'other');
 assert.equal((await x.call(posts,x.t.guest)).status,403);
});
test('switching OFF applies to the existing session on the next request',async()=>{
 const x=setup();await x.set(true);
 assert.equal((await x.call(posts,x.t.guest)).status,200);
 assert.equal((await x.set(false)).data.enabled,false);
 assert.equal((await x.call(posts,x.t.guest)).status,403);
 assert.equal((await x.call(talk+'p-shared',x.t.guest)).status,403);
});
test('removed membership loses access even while ON',async()=>{
 const x=setup();await x.set(true);
 x.db.exec("UPDATE family_members SET status='removed' WHERE user_id='guest'");
 assert.equal((await x.call(posts,x.t.guest)).status,401);
 assert.equal((await x.call('/api/family/shared-memories?albums=1',x.t.guest)).status,403);
});
test('policy lookup failure denies guests and leaves primary family working',async()=>{
 const x=setup();await x.set(true);const prepare=x.env.DB.prepare;
 x.env.DB.prepare=sql=>{const s=prepare(sql);return sql.startsWith("SELECT value_json FROM app_settings WHERE key=? AND scope='platform'")?{bind:()=>({first:async()=>{throw Error('down')}})}:s};
 assert.equal((await x.call(posts,x.t.guest)).status,403);
 assert.equal((await x.call(posts,x.t.owner)).status,200);
});
test('shared albums stay readable while OFF and private albums stay hidden',async()=>{
 const x=setup();
 for(const [id,shared] of [['al-shared',true],['al-private',false]]){
  const cols=x.db.prepare('PRAGMA table_info(family_memory_albums)').all().filter(c=>c.notnull&&c.dflt_value===null).map(c=>c.name);
  const row={id,family_id:'home',name:id,created_at:x.now};for(const c of cols)if(!(c in row))row[c]=c==='drive_folder_id'?id:x.now;
  x.add('family_memory_albums',row);
  if(shared)x.add('app_settings',{key:'album.audience.'+id,value_json:'true',scope:'family',family_id:'home',updated_at:x.now});
 }
 for(const who of [x.t.guest,x.t.connected]){
  const r=await x.call('/api/family/shared-memories?albums=1',who);
  assert.equal(r.status,200);assert.deepEqual(r.data.albums.map(a=>a.id),['al-shared']);
  assert.equal((await x.call('/api/family/shared-memories?albumId=al-private',who)).status,404);
 }
});
test('admin write is authorised, strict, audited and repeatable',async()=>{
 const x=setup(),path='/api/admin/family-beta',body={familyId:'home',enabled:true};
 for(const [token,status] of [[null,401],[x.t.owner,403],[x.t.guest,403]])assert.equal((await x.call(path,token,{method:'POST',body})).status,status);
 assert.equal((await x.call(path,x.t.admin,{method:'POST',body,origin:'https://evil.test'})).status,403);
 for(const bad of [{familyId:'home',enabled:'true'},{familyId:'',enabled:true},{enabled:true}])assert.equal((await x.call(path,x.t.admin,{method:'POST',body:bad})).status,400);
 assert.equal((await x.call(path,x.t.admin,{method:'POST',body:{familyId:'nope',enabled:true}})).status,404);
 assert.equal(x.db.prepare('SELECT count(*) n FROM audit_logs').get().n,0);
 for(const value of [true,true,false])assert.deepEqual((await x.set(value)).data,{ok:true,familyId:'home',enabled:value});
 assert.equal(x.db.prepare("SELECT count(*) n FROM app_settings WHERE key='feature:controlled_family_beta:home'").get().n,1);
 assert.deepEqual(x.db.prepare('SELECT action FROM audit_logs ORDER BY rowid').all().map(r=>r.action),['advanced_sharing_on','advanced_sharing_on','advanced_sharing_off']);
 const list=(await x.call(path,x.t.admin)).data;assert.equal(list.enforcementReady,true);assert.equal(list.families.find(f=>f.id==='home').enabled,false);
});
test('no public audience or anonymous feed access exists',async()=>{
 const x=setup();await x.set(true);
 for(const path of [posts,talk+'p-shared','/api/family/hub/post-media?postId=p-shared','/api/family/shared-memories','/media/family/home/m/image/9999999999/sig'])
  assert.ok([401,403,404].includes((await x.call(path,null)).status),path);
 await x.call(posts,x.t.owner,{method:'POST',body:{body:'z',audience:'public'}});
 assert.equal(x.db.prepare("SELECT count(*) n FROM family_hub_posts WHERE visibility<>'family'").get().n,0);
 assert.equal(x.db.prepare("SELECT count(*) n FROM app_settings WHERE value_json='\"public\"'").get().n,0);
});
test('generic settings rule cannot hide the Owner Review card',()=>{
 const html=readFileSync(new URL('../index.html',root),'utf8');
 const rules=html.match(/\.family-settings-grid\s*>\s*section:not\(#jnInvitationPanel\)[^,{]*/g)||[];
 assert.ok(rules.length>0);
 for(const rule of rules)assert.ok(rule.includes(':not(#jnOwnerReviewCard)'),rule);
});
test('OFF blocks a guest from deleting even their own post, comment or reaction',async()=>{
 const x=setup();await x.set(true);
 const made=await x.call(posts,x.t.guest,{method:'POST',body:{body:'mine'}}),id=made.data.post.id;
 assert.equal((await x.call(talk+id,x.t.guest,{method:'POST',body:{body:'note'}})).status,200);
 assert.equal((await x.call(talk+id,x.t.guest,{method:'PUT',body:{active:true}})).status,200);
 const comment=x.db.prepare('SELECT id FROM hub_post_comments').get().id;
 await x.set(false);
 for(const path of [posts+'?postId='+id,talk+id+'&commentId='+comment,talk+id+'&reactionUserId=guest'])assert.equal((await x.call(path,x.t.guest,{method:'DELETE'})).status,403);
 assert.equal(x.db.prepare('SELECT deleted_at FROM family_hub_posts WHERE id=?').get(id).deleted_at,null);
 for(const table of ['hub_post_comments','hub_post_reactions'])assert.equal(x.db.prepare(`SELECT count(*) n FROM ${table}`).get().n,1);
 // The primary family can still remove it.
 assert.equal((await x.call(posts+'?postId='+id,x.t.owner,{method:'DELETE'})).status,200);
});
test('local Photo V2 fixture: guest feed reads follow the switch, album scope does not',async()=>{
 const x=setup(),seen=[];
 const publication={execute:async()=>null,saveToMemories:async()=>null,postPage:async()=>{seen.push('post');return {photos:[]}},albumPage:async()=>{seen.push('album');return {photos:[]}},readMedia:async(s,q)=>{seen.push(q.scope);return new Blob(['x'],{type:'image/webp'})}};
 const no=async()=>null,store={read:no,putIfAbsent:no};
 registerLocalPhotoV2Fixture(x.env,{enabled:true,familyId:'home',resolveFolders:no,approveArchive:no,drive:store,cache:store,journal:{claim:no,refresh:no,seal:no,release:no},publication});
 const get=async q=>(await handleLocalPhotoV2Fixture(new Request(PHOTO_V2_FIXTURE_ORIGIN+PHOTO_V2_FIXTURE_BASE+q),x.env,async()=>({role:'guest',family_id:'home',user_id:'guest',session_id:'s'}))).status;
 const feed=['post?postId=p','media?scope=post&scopeId=p&photoId=a&kind=viewer'],album=['album?albumId=a','media?scope=album&scopeId=a&photoId=a&kind=viewer'];
 for(const q of feed)assert.equal(await get(q),403);
 assert.deepEqual(seen,[]);
 for(const q of album)assert.equal(await get(q),200);
 await x.set(true);
 for(const q of feed)assert.equal(await get(q),200);
});
