import test from 'node:test';
import assert from 'node:assert/strict';
import {handleProductionPhotoV2} from '../worker/src/photo-v2-production-bridge.mjs';
const base='https://joyfulnest.life';
const env={APP_ORIGIN:base,PHOTO_V2_UI_ENABLED:'true',PHOTO_V2_METADATA_ENABLED:'true',DB:{prepare(){throw Error('unexpected DB')}},PHOTOS:{get(){throw Error('unexpected R2')}}};
const req=(options={},origin=base)=>new Request(origin+'/api/family/photo-v2/metadata?scope=album&scopeId=a&photoId=p',options);
for(const [name,request,config,status] of [['default off',req(),{...env,PHOTO_V2_METADATA_ENABLED:undefined},404],['boolean flag rejected',req(),{...env,PHOTO_V2_METADATA_ENABLED:true},404],['wrong method',req({method:'POST'}),env,404],['foreign origin',req({headers:{Origin:'https://other.test'}}),env,403],['provisioning',req(),{...env,PHOTO_V2_PROVISIONING_ENABLED:'true'},404]])test(name,async()=>{const r=await handleProductionPhotoV2(request,config,{getSession(){assert.fail('unexpected session')}});assert.equal(r.status,status);assert.equal(r.headers.get('Cache-Control'),'private, no-store');});
test('guest rejected before DB',async()=>{const r=await handleProductionPhotoV2(req(),env,{getSession:async()=>({role:'guest',family_id:'f',user_id:'u',session_id:'s'})});assert.equal(r.status,403);});
