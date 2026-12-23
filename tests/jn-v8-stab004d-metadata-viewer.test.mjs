import test from 'node:test';import assert from 'node:assert/strict';
import {createLocalPhotoGalleryClient} from '../assets/js/v8/photo-gallery-v2-client.local.mjs';
const make=(request,identity=()=> 'user')=>createLocalPhotoGalleryClient({enabled:true,origin:'https://photo-v2.fixture.test',request,identity});
test('scoped metadata allowlist',async()=>{const c=make(async(url,o)=>{assert.match(url,/metadata\?scope=album&scopeId=a&photoId=p$/);assert.equal(o.cache,'no-store');return Response.json({metadata:{photoDate:'2020-01-02',photoTime:'12:00:00',cameraMake:'Canon',iso:100,latitude:1,private_ref:'secret'}})});assert.deepEqual(await c.metadata('album','a','p'),{photoDate:'2020-01-02',photoTime:'12:00:00',cameraMake:'Canon',iso:100});});
test('reject unavailable and invalid scope',async()=>{const c=make(async()=>new Response('',{status:404}));await assert.rejects(c.metadata('album','a','p'));await assert.rejects(c.metadata('other','a','p'));});
test('reject stale identity',async()=>{let who='a';const c=make(async()=>{who='b';return Response.json({metadata:{iso:100}})},()=>who);await assert.rejects(c.metadata('album','a','p'));});
