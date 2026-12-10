import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { handlePlatformAppearance } from "./platform-appearance.js";
function setup(){
 const db=new DatabaseSync(":memory:");
 db.exec(`CREATE TABLE app_settings(key TEXT PRIMARY KEY,value_json TEXT,scope TEXT,family_id TEXT,updated_by TEXT,updated_at TEXT);
 CREATE TABLE audit_logs(id TEXT PRIMARY KEY,family_id TEXT,actor_user_id TEXT,action TEXT,target_type TEXT,target_id TEXT,metadata_json TEXT,created_at TEXT);
 INSERT INTO audit_logs VALUES ('bootstrap','family','platform-owner','initial_owner_created','user','platform-owner',NULL,'2026-12-01');`);
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this},first(){return stmt.get(...params)},run(){return stmt.run(...params)}}},async batch(ops){db.exec("BEGIN");try{for(const op of ops)op.run();db.exec("COMMIT")}catch(e){db.exec("ROLLBACK");throw e}}};
 return {db,env:{DB}};
}
const origin="https://joyfulnest.example";
const owner={user_id:"platform-owner",role:"owner"};
const other={user_id:"other-owner",role:"owner"};
function req(path="/api/admin/appearance",method="GET",body,requestOrigin=origin){return new Request(origin+path,{method,headers:{"Origin":requestOrigin,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})})}
test("public read returns a harmless default, ordinary family owner cannot publish",async()=>{
 const {env}=setup();
 let r=await handlePlatformAppearance(req("/api/platform/appearance"),env);assert.deepEqual(await r.json(),{darkPalette:"forest"});
 assert.equal((await handlePlatformAppearance(req(),env)).status,401);
 assert.equal((await handlePlatformAppearance(req(),env,other)).status,403);
 assert.equal((await handlePlatformAppearance(req(),env,{...owner,role:"child"})).status,403);
 assert.equal((await handlePlatformAppearance(req("/api/platform/appearance","POST",{}),env)).status,405);
});
test("authorized appearance publishes persist and are audited; invalid values and cross-origin are rejected",async()=>{
 const {env,db}=setup();
 assert.equal((await handlePlatformAppearance(req("/api/admin/appearance","POST",{darkPalette:"bad"}),env,owner)).status,400);
 assert.equal((await handlePlatformAppearance(req("/api/admin/appearance","POST",{darkPalette:"cocoa"},"https://attacker.example"),env,owner)).status,403);
 assert.equal((await handlePlatformAppearance(req("/api/admin/appearance","POST",{darkPalette:"midnight"}),env,other)).status,403);
 assert.equal((await handlePlatformAppearance(req("/api/admin/appearance","POST",{darkPalette:"midnight"}),env,owner)).status,200);
 assert.deepEqual(await (await handlePlatformAppearance(req("/api/platform/appearance"),env)).json(),{darkPalette:"midnight"});
 assert.equal(db.prepare("SELECT scope FROM app_settings").get().scope,"platform");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='platform_dark_palette_updated'").get().n,1);
 assert.equal((await handlePlatformAppearance(req("/api/admin/appearance","POST",{darkPalette:"plum"}),env,owner)).status,200);
 assert.deepEqual(await (await handlePlatformAppearance(req(),env,owner)).json(),{darkPalette:"plum",canPublish:true});
});
test("configured global admin identity overrides bootstrap owner",async()=>{
 const {env}=setup();env.GLOBAL_ADMIN_USER_ID="other-owner";
 assert.equal((await handlePlatformAppearance(req(),env,owner)).status,403);
 assert.equal((await handlePlatformAppearance(req(),env,other)).status,200);
});
