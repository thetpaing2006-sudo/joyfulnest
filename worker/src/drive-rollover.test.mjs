import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('./index.js',import.meta.url),'utf8');
const code=src.slice(src.indexOf('async function driveUploadTarget'),src.indexOf('async function findOrCreateAlbumFolder'));
function setup(existing,guardStatus){
 let switched=false, checked=[];
 const env={DB:{prepare(sql){return {bind(){return {first:async()=>existing,all:async()=>({results:[{id:'spare'}]})}}}},batch:async()=>{switched=true}}};
 const run=new Function('activeDriveAccount','getDriveConnection','getDriveAccessToken','uploadStorageGuard','json',code+';return driveUploadTarget')(async()=>null,async()=>({}),async(e,f,a,id)=>id||'primary',async(e,f,t)=>{checked.push(t);return t==='primary'?{status:guardStatus}:null},(data,status)=>({data,status}));
 return {run:()=>run(env,'family','album',1),switched:()=>switched,checked};
}
test('full drive selects standby for new albums',async()=>{const x=setup(null,409);assert.equal((await x.run()).accountId,'spare');assert.equal(x.switched(),true)});
test('existing album never switches',async()=>{const x=setup({drive_account_id:null},409);assert.equal((await x.run()).error.status,409);assert.equal(x.switched(),false)});
test('unknown capacity never switches',async()=>{const x=setup(null,503);assert.equal((await x.run()).error.status,503);assert.equal(x.switched(),false)});
