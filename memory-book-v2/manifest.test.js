import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryBookManifest, validateMemoryBookManifest, buildMemoryBookPageSequence } from "./manifest.js";
import { buildMemoryBookManifestFromAlbum } from "./adapter.js";

const base=()=>createMemoryBookManifest({
  albumId:"album-1",title:"Family Trip",language:"my",generatedAt:"2026-01-02T03:04:05.000Z",
  photos:[{id:"photo-2",caption:"Second",order:1},{id:"photo-1",caption:"First",order:0}],
  pages:[{id:"page-1",layout:"single-hero",photoIds:["photo-1"]},{id:"page-2",layout:"single-hero",photoIds:["photo-2"]}]
});

test("normalizes and freezes manifest data",()=>{
  const m=base(); assert.equal(m.schemaVersion,1); assert.equal(m.language,"my");
  assert.equal(m.momentDate,null); assert.deepEqual(m.photos.map(p=>p.id),["photo-1","photo-2"]);
  assert.equal(Object.isFrozen(m),true); assert.equal(Object.isFrozen(m.photos),true);
  assert.deepEqual(validateMemoryBookManifest(m),[]);
});
test("builds deterministic cover-to-back sequence",()=>{
  assert.deepEqual(buildMemoryBookPageSequence(base()).map(p=>p.id),["front-cover","front-endpaper","page-1","page-2","back-endpaper","back-cover"]);
});
test("rejects duplicate photo IDs",()=>{
  assert.throws(()=>createMemoryBookManifest({albumId:"a",photos:[{id:"same"},{id:"same"}],pages:[]}),/unique/);
});
test("rejects photo references outside album",()=>{
  assert.throws(()=>createMemoryBookManifest({albumId:"a",photos:[{id:"p"}],pages:[{layout:"single-hero",photoIds:["missing"]}]}),/outside this album/);
});
test("rejects reusing photo on multiple pages",()=>{
  assert.throws(()=>createMemoryBookManifest({albumId:"a",photos:[{id:"p"}],pages:[{id:"one",layout:"single-hero",photoIds:["p"]},{id:"two",layout:"single-hero",photoIds:["p"]}]}),/only one page/);
});
test("rejects layout/photo-count mismatch",()=>{
  assert.throws(()=>createMemoryBookManifest({albumId:"a",photos:[{id:"p"}],pages:[{layout:"two-up",photoIds:["p"]}]}),/exactly 2/);
});
test("normalizes invalid date-only value to null",()=>{
  assert.equal(createMemoryBookManifest({albumId:"a",momentDate:"2026-02-30"}).momentDate,null);
});
test("adapts existing album data, photo order, legacy layouts and Burmese story",()=>{
  const result=buildMemoryBookManifestFromAlbum({
    album:{id:"album-2",name:"Family Weekend",aboutNotes:"မိသားစုအမှတ်တရ",momentDate:"2026-02-03",bookStyle:"scrapbook",
      bookConfig:{photoOrder:["p3","p1"],pageLayouts:["three-feature-top"],coverStyle:"botanical"}},
    media:[
      {id:"p1",mediaType:"image",mimeType:"image/jpeg",caption:"One",createdAt:"2026-01-01"},
      {id:"p2",mediaType:"image",mimeType:"image/jpeg",caption:"Two",createdAt:"2026-01-02"},
      {id:"p3",mediaType:"video",mimeType:"video/mp4",caption:"Three",createdAt:"2026-01-03",hasThumbnail:1},
      {id:"v-no-poster",mediaType:"video",mimeType:"video/mp4",createdAt:"2026-01-04",hasThumbnail:0}
    ]
  },{language:"my",generatedAt:"2026-02-04T00:00:00Z"});
  assert.deepEqual(result.manifest.photos.map(p=>p.id),["p3","p1","p2"]);
  assert.equal(result.manifest.pages[0].type,"story");
  assert.equal(result.manifest.pages[0].body,"မိသားစုအမှတ်တရ");
  assert.equal(result.manifest.pages[1].layout,"three-up-feature-top");
  assert.equal(result.manifest.photos[0].mediaType,"video");
  assert.equal(result.manifest.photos[0].renderMode,"video-poster");
  assert.deepEqual(result.excludedMedia,[{id:"v-no-poster",reason:"video-poster-not-available"}]);
  assert.deepEqual(validateMemoryBookManifest(result.manifest),[]);
});
test("adapts partial legacy layouts without creating under-filled layout pages",()=>{
  const result=buildMemoryBookManifestFromAlbum({
    album:{id:"album-3",name:"Short Album",bookStyle:"automatic",bookConfig:{pageLayouts:["three-feature-left"]}},
    media:[{id:"a",mediaType:"image",createdAt:"2026-01-01"},{id:"b",mediaType:"image",createdAt:"2026-01-02"}]
  });
  assert.equal(result.manifest.pages[0].layout,"two-up");
});
test("refuses truncated album source rather than silently omitting memories",()=>{
  assert.throws(()=>buildMemoryBookManifestFromAlbum({album:{id:"album-4"},media:[],truncated:true}),/truncated/);
});

test("preserves the selected horizontal and vertical two-photo layouts",()=>{
  const result=buildMemoryBookManifestFromAlbum({
    album:{id:"album-layouts",name:"Layout Choices",bookStyle:"classic",bookConfig:{pageLayouts:["two-horizontal","two-vertical"]}},
    media:[
      {id:"a",mediaType:"image",createdAt:"2026-01-01"},
      {id:"b",mediaType:"image",createdAt:"2026-01-02"},
      {id:"c",mediaType:"image",createdAt:"2026-01-03"},
      {id:"d",mediaType:"image",createdAt:"2026-01-04"}
    ]
  });
  assert.deepEqual(result.manifest.pages.map(page=>page.layout),["two-up-horizontal","two-up-vertical"]);
});
