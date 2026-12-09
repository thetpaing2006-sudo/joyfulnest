import test from "node:test";
import assert from "node:assert/strict";
import {
  createMemoryBookManifest,
  validateMemoryBookManifest,
  buildMemoryBookPageSequence
} from "./manifest.js";

const base = () => createMemoryBookManifest({
  albumId:"album-1",
  title:"Family Trip",
  language:"my",
  generatedAt:"2026-01-02T03:04:05.000Z",
  photos:[
    {id:"photo-2",caption:"Second",order:1},
    {id:"photo-1",caption:"First",order:0}
  ],
  pages:[
    {id:"page-1",layout:"single-hero",photoIds:["photo-1"]},
    {id:"page-2",layout:"two-up",photoIds:["photo-2"]}
  ]
});

test("normalizes and freezes manifest data without losing date-only values",()=>{
  const manifest=base();
  assert.equal(manifest.schemaVersion,1);
  assert.equal(manifest.language,"my");
  assert.equal(manifest.momentDate,null);
  assert.deepEqual(manifest.photos.map(photo=>photo.id),["photo-1","photo-2"]);
  assert.equal(Object.isFrozen(manifest),true);
  assert.equal(Object.isFrozen(manifest.photos),true);
  assert.deepEqual(validateMemoryBookManifest(manifest),[]);
});

test("builds a stable cover-to-back-cover page sequence",()=>{
  const sequence=buildMemoryBookPageSequence(base());
  assert.deepEqual(sequence.map(page=>page.id),[
    "front-cover","front-endpaper","page-1","page-2","back-endpaper","back-cover"
  ]);
});

test("rejects duplicate photo IDs",()=>{
  assert.throws(()=>createMemoryBookManifest({
    albumId:"album-1",
    photos:[{id:"same"},{id:"same"}],
    pages:[]
  }),/unique/);
});

test("rejects pages that reference media outside the album",()=>{
  assert.throws(()=>createMemoryBookManifest({
    albumId:"album-1",
    photos:[{id:"photo-1"}],
    pages:[{layout:"single-hero",photoIds:["missing"]}]
  }),/outside this album/);
});

test("rejects placing one photo on multiple pages",()=>{
  assert.throws(()=>createMemoryBookManifest({
    albumId:"album-1",
    photos:[{id:"photo-1"}],
    pages:[
      {id:"page-1",layout:"single-hero",photoIds:["photo-1"]},
      {id:"page-2",layout:"single-hero",photoIds:["photo-1"]}
    ]
  }),/only one page/);
});

test("rejects invalid date-only values",()=>{
  const manifest=createMemoryBookManifest({albumId:"album-1",momentDate:"2026-02-30"});
  assert.equal(manifest.momentDate,null);
});
