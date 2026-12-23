import test from 'node:test';
import assert from 'node:assert/strict';
import {readPublishedPhotoV2Archive} from '../worker/pilots/hub-device-photos/photo-provider-v2.mjs';
import {readScopedPhotoV2Metadata} from '../worker/src/photo-v2-metadata-provider.mjs';
test('disabled composition returns null without dependencies',async()=>assert.equal(await readScopedPhotoV2Metadata(),null));
test('guest cannot reach provider',async()=>assert.equal(await readPublishedPhotoV2Archive({enabled:true,session:{role:'guest',family_id:'f'},proof:{familyId:'f'},resolveTarget:()=>assert.fail()}),null));
test('cross family cannot reach provider',async()=>assert.equal(await readPublishedPhotoV2Archive({enabled:true,session:{role:'owner',family_id:'x'},proof:{familyId:'f'},resolveTarget:()=>assert.fail()}),null));
