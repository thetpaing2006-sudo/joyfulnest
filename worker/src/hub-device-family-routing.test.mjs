import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeviceFamilyRouting} from './hub-device-family-routing.mjs';

function fixture(familyId='family-a') {
  const state={active:null, enabled:true, connectionOverride:undefined, folderOverride:undefined, token:'valid-token'};
  const calls=[];
  const route=createDeviceFamilyRouting({
    familyId,
    selectAccount:async f=>{calls.push(['select',f]);return state.active;},
    allowAccount:async(f,a)=>{calls.push(['allow',f,a]);return state.enabled;},
    getConnection:async(f,a)=>{
      calls.push(['connection',f,a]);
      return state.connectionOverride===undefined ?
        {family_id:f,id:a,root_folder_id:'root-'+(a??'primary'),refresh_token_encrypted:'fixture'} : state.connectionOverride;
    },
    getFolder:async(f,a,root)=>{
      calls.push(['folder',f,a,root]);
      return state.folderOverride===undefined ?
        {family_id:f,drive_account_id:a,root_folder_id:root,folder_id:'folder-'+(a??'primary'),state:'ready'} : state.folderOverride;
    },
    getToken:async(f,a)=>{calls.push(['token',f,a]);return state.token;}
  });
  return {state,calls,route};
}

test('new selection follows the current account; pinned lookup does not reselect',async()=>{
 const {route,state,calls}=fixture();
 assert.equal(await route.selectDriveAccount('family-a'),null);
 state.active='secondary';
 assert.equal(await route.selectDriveAccount('family-a'),'secondary');
 calls.length=0;
 assert.deepEqual(await route.resolveTarget('family-a',null),{
  drive_account_id:null,root_folder_id:'root-primary',folder_id:'folder-primary',token:'valid-token'
 });
 assert.ok(!calls.some(c=>c[0]==='select'));
 state.active='third';
 assert.equal((await route.resolveTarget('family-a','secondary')).folder_id,'folder-secondary');
 assert.ok(!calls.some(c=>c[0]==='select'));
});

test('family scope is enforced before any storage dependency is called',async()=>{
 const a=fixture(),b=fixture('family-b');
 assert.equal(await a.route.selectDriveAccount('family-b'),undefined);
 assert.equal(await a.route.resolveTarget('family-b','secondary'),null);
 assert.deepEqual(a.calls,[]);
 assert.equal(await b.route.selectDriveAccount('family-b'),null);
 assert.ok(await b.route.resolveTarget('family-b',null));
 assert.ok(b.calls.every(c=>c[1]==='family-b'));
});

test('undefined or invalid accounts never fall back to primary',async()=>{
 const {route,state,calls}=fixture();
 for(const account of [undefined,'','../other',42]) {
  state.active=account;
  assert.equal(await route.selectDriveAccount('family-a'),undefined);
  assert.equal(await route.resolveTarget('family-a',account),null);
 }
 assert.ok(!calls.some(c=>['connection','folder','token'].includes(c[0])));
});

test('denied accounts never reach storage or credentials',async()=>{
 const {route,state,calls}=fixture();state.enabled=false;state.active='secondary';
 assert.equal(await route.selectDriveAccount('family-a'),undefined);
 assert.equal(await route.resolveTarget('family-a','secondary'),null);
 assert.ok(!calls.some(c=>['connection','folder','token'].includes(c[0])));
});

test('disconnected, wrong-family or wrong-account connection fails closed',async()=>{
 const {route,state,calls}=fixture();
 for(const row of [null,
   {family_id:'other',id:'secondary',root_folder_id:'root',refresh_token_encrypted:'fixture'},
   {family_id:'family-a',id:'other',root_folder_id:'root',refresh_token_encrypted:'fixture'},
   {family_id:'family-a',id:'secondary',root_folder_id:'root',refresh_token_encrypted:''}]) {
  state.connectionOverride=row;
  assert.equal(await route.resolveTarget('family-a','secondary'),null);
 }
 state.connectionOverride={family_id:'family-a',id:'secondary',root_folder_id:'root',refresh_token_encrypted:'fixture'};
 assert.equal(await route.resolveTarget('family-a',null),null);
 assert.ok(!calls.some(c=>['folder','token','select'].includes(c[0])));
});

test('folder must match family, account, root and readiness before token access',async()=>{
 const {route,state,calls}=fixture();
 const valid={family_id:'family-a',drive_account_id:'secondary',root_folder_id:'root-secondary',folder_id:'folder-secondary',state:'ready'};
 for(const row of [null,{...valid,family_id:'other'},{...valid,drive_account_id:null},
   {...valid,root_folder_id:'old-root'},{...valid,folder_id:'root-secondary'},
   {...valid,state:'allocated'},{...valid,folder_id:'../folder'}]) {
  state.folderOverride=row;
  assert.equal(await route.resolveTarget('family-a','secondary'),null);
 }
 assert.ok(!calls.some(c=>c[0]==='token'));
 state.folderOverride=valid;
 assert.equal((await route.resolveTarget('family-a','secondary')).drive_account_id,'secondary');
});

test('missing token fails closed and missing dependencies are rejected',async()=>{
 const {route,state}=fixture();state.token=' ';
 assert.equal(await route.resolveTarget('family-a',null),null);
 assert.throws(()=>createDeviceFamilyRouting({familyId:'family-a'}),/dependencies/);
});
