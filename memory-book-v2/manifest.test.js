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
  assert.deepEqual(buildMemoryBookPageSequence(base()).map(p=>p.id),["front-cover","page-1","page-2","the-end"]);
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
test("builds a Burmese-first automatic book from existing album title, date and notes",()=>{
  const result=buildMemoryBookManifestFromAlbum({
    album:{id:"album-2",name:"Family Weekend",aboutNotes:"မိသားစုအမှတ်တရ",momentDate:"2026-02-03",bookStyle:"scrapbook",
      bookConfig:{photoOrder:["p3","p1"],pageLayouts:["three-feature-top"],coverStyle:"botanical"}},
    media:[
      {id:"p1",mediaType:"image",mimeType:"image/jpeg",caption:"One",createdAt:"2026-01-01"},
      {id:"p2",mediaType:"image",mimeType:"image/jpeg",caption:"Two",createdAt:"2026-01-02"},
      {id:"p3",mediaType:"video",mimeType:"video/mp4",caption:"Three",createdAt:"2026-01-03",hasThumbnail:1},
      {id:"v-no-poster",mediaType:"video",mimeType:"video/mp4",createdAt:"2026-01-04",hasThumbnail:0}
    ]
  },{generatedAt:"2026-02-04T00:00:00Z"});
  assert.deepEqual(result.manifest.photos.map(p=>p.id),["p3","p1","p2"]);
  assert.ok(result.manifest.pages.every(page=>page.type==="photos"));
  assert.deepEqual(result.manifest.pages.flatMap(page=>page.photoIds),["p3","p1","p2"]);
  assert.equal(result.manifest.momentDate,"2026-02-03");
  assert.equal(result.manifest.cover.notes,"မိသားစုအမှတ်တရ");
  assert.equal(result.manifest.language,"my");
  assert.ok(result.manifest.cover.templateId);
  assert.equal(result.manifest.photos[0].mediaType,"video");
  assert.equal(result.manifest.photos[0].renderMode,"video-poster");
  assert.deepEqual(result.excludedMedia,[{id:"v-no-poster",reason:"video-poster-not-available"}]);
  assert.deepEqual(validateMemoryBookManifest(result.manifest),[]);
});
test("automatically composes short albums without per-page layout settings",()=>{
  const result=buildMemoryBookManifestFromAlbum({
    album:{id:"album-3",name:"Short Album",bookStyle:"botanical",bookConfig:{pageLayouts:["three-feature-left"]}},
    media:[{id:"a",mediaType:"image",createdAt:"2026-01-01"},{id:"b",mediaType:"image",createdAt:"2026-01-02"}]
  },{generatedAt:"2026-01-03T00:00:00Z"});
  assert.equal(result.manifest.pages.length,1);
  assert.equal(result.manifest.pages[0].photoIds.length,2);
  assert.equal(result.manifest.pages[0].type,"photos");
});
test("refuses truncated album source rather than silently omitting memories",()=>{
  assert.throws(()=>buildMemoryBookManifestFromAlbum({album:{id:"album-4"},media:[],truncated:true}),/truncated/);
});

test("automatically distributes all approved photos across one-to-four-photo pages",()=>{
  const result=buildMemoryBookManifestFromAlbum({
    album:{id:"album-layouts",name:"Automatic Layout",bookStyle:"classic",bookConfig:{pageLayouts:["single","single","single","single"]}},
    media:Array.from({length:13},(_,index)=>({id:"p"+index,mediaType:"image",createdAt:"2026-01-"+String(index+1).padStart(2,"0")}))
  },{generatedAt:"2026-01-20T00:00:00Z"});
  assert.equal(result.manifest.pages.flatMap(page=>page.photoIds).length,13);
  assert.ok(result.manifest.pages.every(page=>page.photoIds.length>=1&&page.photoIds.length<=4));
  assert.ok(result.manifest.pages.every(page=>page.type==="photos"));
  assert.ok(result.manifest.pages.some(page=>page.photoIds.length>1));
});
