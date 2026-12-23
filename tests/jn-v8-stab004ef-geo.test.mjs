import test from 'node:test';import assert from 'node:assert/strict';
import {resolveViewerPlace} from '../worker/src/photo-v2-viewer-geo.mjs';
import {createLocalPhotoGalleryClient} from '../assets/js/v8/photo-gallery-v2-client.local.mjs';
test('geo disabled never reads settings or calls provider',async()=>assert.equal(await resolveViewerPlace({env:{DB:{prepare:()=>assert.fail()}},geoFetcher:()=>assert.fail()}),null));
test('guest cannot resolve even with configured service',async()=>assert.equal(await resolveViewerPlace({env:{PHOTO_V2_VIEWER_GEO_ENABLED:'true',JN_GEO_SERVICE_URL:'https://example.test/resolve',JN_GEO_SERVICE_TOKEN:'a'.repeat(32)},session:{role:'guest'},recheck:()=>assert.fail(),geoFetcher:()=>assert.fail()}),null));
test('client accepts place label only, not GPS',async()=>{const c=createLocalPhotoGalleryClient({enabled:true,origin:'https://photo-v2.fixture.test',identity:()=> 'u',request:async()=>Response.json({metadata:{placeName:'Yangon, Myanmar',latitude:1,longitude:2}})});assert.deepEqual(await c.metadata('album','a','p'),{placeName:'Yangon, Myanmar'});});
