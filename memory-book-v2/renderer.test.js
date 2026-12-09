import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryBookManifest } from "./manifest.js";
import {
  MEMORY_BOOK_PAGE_SIZE,
  getMemoryBookPhotoBoxes,
  calculateContainedImagePlacement,
  calculateCoverImagePlacement,
  buildMemoryBookRenderPlan,
  collectMemoryBookRenderAssetIds,
  validateMemoryBookRenderAssets,
  validateMemoryBookPdfBytes
} from "./renderer.js";

function sampleManifest() {
  return createMemoryBookManifest({
    albumId:"album-render",
    title:"Family Journey",
    momentDate:"2026-03-15",
    story:"A story that should appear in the printed book.",
    theme:"heirloom",
    cover:{style:"heirloom",photoId:"photo-cover"},
    photos:[
      {id:"photo-cover",caption:"Cover photo",mimeType:"image/jpeg"},
      {id:"photo-2",caption:"Second photo",mimeType:"image/jpeg"},
      {id:"photo-3",caption:"Third photo",mimeType:"image/png"}
    ],
    pages:[
      {id:"story-page",type:"story",layout:"story",photoIds:[],heading:"Our Story",body:"A story that should appear in the printed book."},
      {id:"photo-page",type:"photos",layout:"two-up",photoIds:["photo-cover","photo-2"]},
      {id:"last-page",type:"photos",layout:"single-hero",photoIds:["photo-3"]}
    ]
  });
}

test("uses the intended 6 by 8 inch PDF page geometry",()=>{
  assert.deepEqual(MEMORY_BOOK_PAGE_SIZE,{width:432,height:576});
});
test("defines photo boxes for every supported image layout",()=>{
  assert.equal(getMemoryBookPhotoBoxes("single-hero").length,1);
  assert.equal(getMemoryBookPhotoBoxes("two-up").length,2);
  assert.equal(getMemoryBookPhotoBoxes("three-up").length,3);
  assert.equal(getMemoryBookPhotoBoxes("four-grid").length,4);
  assert.equal(getMemoryBookPhotoBoxes("full-bleed").length,1);
  assert.deepEqual(getMemoryBookPhotoBoxes("story"),[]);
  assert.throws(()=>getMemoryBookPhotoBoxes("unknown"),/Unsupported photo layout/);
});
test("contain placement preserves image ratio and stays inside the photo frame",()=>{
  const box={x:20,top:40,width:300,height:200};
  const place=calculateContainedImagePlacement(4000,3000,box);
  assert.ok(Math.abs(place.width/place.height-(4/3))<0.000001);
  assert.ok(place.x>=box.x&&place.top>=box.top);
  assert.ok(place.x+place.width<=box.x+box.width+0.0001);
  assert.ok(place.top+place.height<=box.top+box.height+0.0001);
});
test("cover placement fills the target and explicitly crops excess edges",()=>{
  const box={x:0,top:0,width:432,height:576};
  const place=calculateCoverImagePlacement(1600,900,box);
  assert.ok(place.width>=box.width);
  assert.ok(place.height>=box.height);
  assert.ok(place.x<=0);
  assert.equal(place.top,0);
});
test("builds an ordered render plan with cover, endpapers, story and photo pages",()=>{
  const plan=buildMemoryBookRenderPlan(sampleManifest());
  assert.deepEqual(plan.map(page=>page.type),["cover","endpaper","story","photos","photos","endpaper","back-cover"]);
  assert.equal(plan[0].photoId,"photo-cover");
  assert.deepEqual(plan[3].photoIds,["photo-cover","photo-2"]);
});
test("collects unique image IDs in render order",()=>{
  assert.deepEqual(collectMemoryBookRenderAssetIds(sampleManifest()),["photo-cover","photo-2","photo-3"]);
});
test("accepts complete JPEG and PNG render assets",()=>{
  const assets=new Map([
    ["photo-cover",{bytes:new Uint8Array([1,2,3]),mimeType:"image/jpeg",width:1600,height:1200}],
    ["photo-2",{bytes:new Uint8Array([4,5,6]),mimeType:"image/jpeg",width:1200,height:1600}],
    ["photo-3",{bytes:new Uint8Array([7,8,9]),mimeType:"image/png",width:800,height:800}]
  ]);
  assert.deepEqual(validateMemoryBookRenderAssets(sampleManifest(),assets),[]);
});
test("rejects missing or unsupported render assets",()=>{
  const assets=new Map([
    ["photo-cover",{bytes:new Uint8Array([1]),mimeType:"image/webp",width:100,height:100}]
  ]);
  const errors=validateMemoryBookRenderAssets(sampleManifest(),assets);
  assert.ok(errors.some(error=>error.includes("converted to JPEG or PNG")));
  assert.ok(errors.some(error=>error.includes("Missing image asset")));
});
test("rejects image assets with invalid dimensions",()=>{
  const assets={};
  for (const id of collectMemoryBookRenderAssetIds(sampleManifest())) {
    assets[id]={bytes:new Uint8Array([1]),mimeType:"image/jpeg",width:0,height:100};
  }
  assert.ok(validateMemoryBookRenderAssets(sampleManifest(),assets).some(error=>error.includes("invalid pixel dimensions")));
});
test("validates PDF signature and end marker before any Drive upload",()=>{
  const good=new TextEncoder().encode("%PDF-1.7\n"+("0".repeat(120))+"\n%%EOF");
  assert.deepEqual(validateMemoryBookPdfBytes(good),{
    valid:true,byteLength:good.byteLength,hasPdfSignature:true,hasEndMarker:true
  });
  assert.throws(()=>validateMemoryBookPdfBytes(new TextEncoder().encode("not a pdf"+("0".repeat(120))+"%%EOF")),/signature/);
  assert.throws(()=>validateMemoryBookPdfBytes(new TextEncoder().encode("%PDF-1.7\n"+"0".repeat(120))),/end marker/);
});
