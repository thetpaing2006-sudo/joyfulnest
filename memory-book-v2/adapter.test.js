import test from "node:test";
import assert from "node:assert/strict";
import { buildMemoryBookManifestFromAlbum } from "./adapter.js";

function source(overrides={}) {
  return {
    album:{id:"album-1",name:"Family Day",...overrides.album},
    media:[
      {id:"photo-1",mediaType:"image",mimeType:"image/jpeg",caption:"Morning together",createdAt:"2026-01-01"},
      {id:"photo-2",mediaType:"image",mimeType:"image/jpeg",caption:"At the park",createdAt:"2026-01-02"},
      {id:"photo-3",mediaType:"image",mimeType:"image/jpeg",caption:"",createdAt:"2026-01-03"},
      {id:"video-1",mediaType:"video",mimeType:"video/mp4",caption:"A little video",createdAt:"2026-01-04",hasThumbnail:true},
      {id:"pending-1",mediaType:"image",mimeType:"image/jpeg",moderationStatus:"pending"}
    ],
    ...overrides
  };
}

test("automatically includes every approved album photo and its saved caption",()=>{
  const result=buildMemoryBookManifestFromAlbum(source(),{generatedAt:"2026-12-01T00:00:00.000Z"});
  assert.equal(result.includedMediaCount,4);
  assert.deepEqual(result.manifest.photos.map(photo=>photo.id),["photo-1","photo-2","photo-3","video-1"]);
  assert.deepEqual(result.manifest.photos.map(photo=>photo.caption),["Morning together","At the park","","A little video"]);
  assert.equal(result.manifest.pages.flatMap(page=>page.photoIds).length,4);
});

test("uses Myanmar by default and honors English book language setting",()=>{
  assert.equal(buildMemoryBookManifestFromAlbum(source(),{generatedAt:"2026-12-01T00:00:00.000Z"}).manifest.language,"my");
  assert.equal(buildMemoryBookManifestFromAlbum(source(),{language:"en",generatedAt:"2026-12-01T00:00:00.000Z"}).manifest.language,"en");
});

test("uses selected design theme and keeps layouts stable across rebuild timestamps",()=>{
  const first=buildMemoryBookManifestFromAlbum(source(),{theme:"botanical",generatedAt:"2026-12-01T00:00:00.000Z"});
  const second=buildMemoryBookManifestFromAlbum(source(),{theme:"botanical",generatedAt:"2026-12-09T00:00:00.000Z"});
  assert.equal(first.manifest.theme,"botanical");
  assert.equal(first.manifest.cover.theme,"botanical");
  assert.deepEqual(first.manifest.pages.map(page=>page.layout),second.manifest.pages.map(page=>page.layout));
});
