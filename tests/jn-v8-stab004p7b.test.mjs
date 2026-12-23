import test from 'node:test';import assert from 'node:assert/strict';
import {createLocalPhotoGalleryClient} from '../assets/js/v8/photo-gallery-v2-client.local.mjs';
for(const [name,receipt,expected] of [['authorized',{hidden:true},{hidden:true}],['malformed',{hidden:1},undefined],['absent',undefined,undefined]])test(name,async()=>{const c=createLocalPhotoGalleryClient({enabled:true,origin:'https://photo-v2.fixture.test',identity:()=> 'u',request:async()=>Response.json({metadata:{},locationEdit:receipt})});assert.deepEqual((await c.metadata('album','a','p')).locationEdit,expected);});
