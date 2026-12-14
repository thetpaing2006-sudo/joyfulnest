import {cachedDriveToken} from "./drive-token.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("./index.js",import.meta.url),"utf8");
const extract=source.slice(source.indexOf("async function driveAccountForAlbum"),source.indexOf("async function findOrCreateAlbumFolder"));
const accounts=[{id:"secondary",family_id:"f",is_active:1,refresh_token_encrypted:"secondary-token",root_folder_id:"new-root"},{id:"other",family_id:"g",is_active:1,refresh_token_encrypted:"other-token"}];
const primary={family_id:"f",refresh_token_encrypted:"primary-token",root_folder_id:"old-root"};
const albums=[{id:"old",family_id:"f",name:"Old",drive_account_id:null},{id:"new",family_id:"f",name:"New",drive_account_id:"secondary"}];
const env={DB:{prepare(sql){return {bind(...args){return {async first(){
 if(sql.includes("family_memory_albums"))return albums.find(a=>a.family_id===args[0]&&(sql.includes("name=?")?a.name:a.id)===args[1])||null;
 if(sql.includes("family_drive_connections"))return primary.family_id===args[0]?primary:null;
 if(sql.includes("family_drive_accounts"))return accounts.find(a=>a.family_id===args[0]&&(sql.includes("is_active=1")?a.is_active:a.id===args[1]))||null;
 throw Error(sql)
}}}}}}};
const {driveAccountForAlbum,getDriveConnection,getDriveAccessToken,driveUploadTarget}=new Function("decryptSecret","cachedDriveToken","countKpis","uploadStorageGuard","json",extract+"\nreturn {driveAccountForAlbum,getDriveConnection,getDriveAccessToken,driveUploadTarget};")(async x=>x,(...args)=>cachedDriveToken(...args,async(url,opts)=>({ok:true,json:async()=>({access_token:opts.body.get("refresh_token")})})),async()=>{},async()=>null,(data,status)=>({data,status}));
test("old memories retain their original Drive after selecting a secondary",async()=>{assert.equal(await getDriveAccessToken(env,"f","old"),"primary-token");assert.equal(await getDriveAccessToken(env,"f","new"),"secondary-token");});
test("new albums follow selected account, existing albums do not",async()=>{assert.equal((await driveUploadTarget(env,"f","Future",10)).accountId,"secondary");assert.equal((await driveUploadTarget(env,"f","Old",10)).accountId,null);assert.equal((await driveUploadTarget(env,"f","New",10)).token,"secondary-token");});
test("foreign family account cannot be selected",async()=>{assert.equal(await getDriveConnection(env,"f","other"),null);await assert.rejects(getDriveAccessToken(env,"f",null,"other"));await assert.rejects(driveAccountForAlbum(env,"g","old"));});
