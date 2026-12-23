import test from 'node:test';
import assert from 'node:assert/strict';
import {handleProductionPhotoV2} from '../worker/src/photo-v2-production-bridge.mjs';
const base='https://joyfulnest.life';
const env={APP_ORIGIN:base,PHOTO_V2_UI_ENABLED:'true',PHOTO_V2_WRITES_ENABLED:'true',PHOTO_V2_METADATA_ENABLED:'true',PHOTO_V2_METADATA_PERSISTENCE_ENABLED:'true',PHOTO_V2_METADATA_EDIT_ENABLED:'true',DB:{prepare(){assert.fail('unexpected DB')}},PHOTOS:{get(){assert.fail('unexpected R2')}}};
const req=(method='POST',origin=base,query='')=>new Request(base+'/api/family/photo-v2/metadata-edit'+query,{method,headers:{Origin:origin}});
for(const [name,r,e,status] of [['disabled',req(),{...env,PHOTO_V2_METADATA_EDIT_ENABLED:undefined},404],['boolean flag',req(),{...env,PHOTO_V2_METADATA_EDIT_ENABLED:true},404],['wrong method',req('GET'),env,404],['foreign origin',req('POST','https://other.test'),env,403],['query rejected',req('POST',base,'?x=1'),env,404],['writes disabled',req(),{...env,PHOTO_V2_WRITES_ENABLED:'false'},404]])test(name,async()=>{const out=await handleProductionPhotoV2(r,e,{getSession(){assert.fail('unexpected session')}});assert.equal(out.status,status);});
for(const role of ['guest','parent','child'])test(role+' edit denied before DB',async()=>{const out=await handleProductionPhotoV2(req(),env,{getSession:async()=>({role,family_id:'f',user_id:'u',session_id:'s'})});assert.equal(out.status,403);});
