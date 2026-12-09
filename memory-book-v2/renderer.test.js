import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryBookManifest } from "./manifest.js";
import {
  MEMORY_BOOK_PAGE_SIZE,
  getMemoryBookPhotoBoxes,
  calculateContainedImagePlacement,
  calculateCoverImagePlacement,
  calculateScrapbookPhotoComposition,
  calculateCaptionStickyNote,
  getMemoryBookScrapbookPhotoFrames,
  calculateTightPhotoFrame,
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
  assert.equal(getMemoryBookPhotoBoxes("two-up-horizontal").length,2);
  assert.equal(getMemoryBookPhotoBoxes("two-up-vertical").length,2);
  assert.equal(getMemoryBookPhotoBoxes("three-up").length,3);
  assert.equal(getMemoryBookPhotoBoxes("three-up-feature-left").length,3);
  assert.equal(getMemoryBookPhotoBoxes("three-up-feature-top").length,3);
  assert.equal(getMemoryBookPhotoBoxes("four-grid").length,4);
  assert.equal(getMemoryBookPhotoBoxes("full-bleed").length,1);
  assert.deepEqual(getMemoryBookPhotoBoxes("story"),[]);
  assert.throws(()=>getMemoryBookPhotoBoxes("unknown"),/Unsupported photo layout/);
});
test("uses most of the page for single and two-photo scrapbook compositions",()=>{
  const single=calculateScrapbookPhotoComposition("single-hero",[{width:1200,height:1600}])[0];
  assert.ok(single.placement.height>300);
  assert.ok(single.placement.width>200);
  assert.ok(single.placement.x>0&&single.placement.x+single.placement.width<=432);
  assert.ok(single.note.top>single.placement.top+single.placement.height);
  assert.ok(single.note.top+single.note.height<=518);

  const pair=calculateScrapbookPhotoComposition("two-up-horizontal",[
    {width:1200,height:1600},{width:1600,height:1200}
  ]);
  assert.equal(pair.length,2);
  assert.ok(pair[0].placement.width>=130);
  assert.ok(pair[1].placement.width>=170);
  assert.ok(pair[0].placement.x<pair[1].placement.x);
  assert.ok(pair[0].note.top>pair[0].placement.top+pair[0].placement.height);
  assert.ok(pair[1].note.top>pair[1].placement.top+pair[1].placement.height);
  pair.forEach(item=>{
    assert.ok(item.note.x>=0&&item.note.x+item.note.width<=432);
    assert.ok(item.note.top+item.note.height<=518);
  });
});

test("keeps sticky-note width fixed across narrow and wide caption layouts",()=>{
  for(const captionWidth of [140,176,215,368]){
    const note=calculateCaptionStickyNote({x:40,top:250,width:captionWidth,height:42});
    assert.equal(note.width,184);
    assert.equal(note.x+note.width/2,40+captionWidth/2);
    assert.equal(note.height,38);
    assert.equal(note.top,251);
  }
  const taller=calculateCaptionStickyNote({x:20,top:100,width:368,height:72});
  assert.equal(taller.width,184);
  assert.equal(taller.height,68);
  assert.equal(taller.x,112);
});

test("uses two full-width alternating rows for the vertical scrapbook layout",()=>{
  const rows=calculateScrapbookPhotoComposition("two-up-vertical",[
    {width:1600,height:900},{width:900,height:1600}
  ]);
  assert.equal(rows.length,2);
  assert.ok(rows[0].placement.top<rows[1].placement.top);
  assert.ok(rows[0].note.top+rows[0].note.height<rows[1].placement.top+12);
  assert.ok(rows[1].note.top+rows[1].note.height<=518);
  assert.ok(rows.every(item=>item.note.width===184&&item.note.height===76));
  assert.equal(rows[0].note.width,rows[1].note.width);
  assert.equal(rows[0].note.height,rows[1].note.height);
  assert.equal(calculateScrapbookPhotoComposition("four-grid",[
    {width:1200,height:900},{width:1200,height:900},{width:1200,height:900},{width:1200,height:900}
  ]).length,0);
});

test("tight photo mat follows actual rendered portrait and landscape image dimensions",()=>{
  const portrait=calculateContainedImagePlacement(900,1600,{x:42,top:112,width:150,height:166});
  const portraitFrame=calculateTightPhotoFrame(portrait,7);
  assert.equal(portraitFrame.width,portrait.width+14);
  assert.equal(portraitFrame.height,portrait.height+14);
  assert.equal(portraitFrame.x,portrait.x-7);
  assert.equal(portraitFrame.top,portrait.top-7);

  const landscape=calculateContainedImagePlacement(1600,900,{x:42,top:112,width:150,height:166});
  const landscapeFrame=calculateTightPhotoFrame(landscape,7);
  assert.equal(landscapeFrame.width,landscape.width+14);
  assert.equal(landscapeFrame.height,landscape.height+14);
  assert.ok(landscapeFrame.width<150+14 || landscapeFrame.height<166+14);
  assert.throws(()=>calculateTightPhotoFrame({x:0,top:0,width:0,height:10}),/placement/);
});

test("single and two-photo scrapbook layouts define opposite tilt and separate caption space",()=>{
  const single=getMemoryBookScrapbookPhotoFrames("single-hero");
  assert.equal(single.length,1);
  assert.equal(single[0].rotation,-2.8);
  const pair=getMemoryBookScrapbookPhotoFrames("two-up-horizontal");
  assert.equal(pair.length,2);
  assert.ok(pair[0].rotation<0&&pair[1].rotation>0);
  assert.ok(Math.abs(pair[0].rotation)>=3&&Math.abs(pair[0].rotation)<=4);
  assert.ok(Math.abs(pair[1].rotation)>=3&&Math.abs(pair[1].rotation)<=4);
  assert.equal(getMemoryBookScrapbookPhotoFrames("two-up").length,2);
  assert.equal(getMemoryBookScrapbookPhotoFrames("two-up-vertical").length,2);
  assert.deepEqual(getMemoryBookScrapbookPhotoFrames("four-grid"),[]);
  for(const frame of [...single,...pair]) {
    assert.ok(frame.imageArea.width>0&&frame.imageArea.height>0);
    assert.ok(frame.padding>=5&&frame.padding<=8);
    assert.ok(frame.caption.top>frame.imageArea.top+frame.imageArea.height);
    assert.ok(frame.date.top>frame.imageArea.top+frame.imageArea.height);
  }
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

test("renders a complete PDF object sequence and embeds each original photo only once",async()=>{
  const { renderMemoryBookPdf } = await import("./renderer.js");
  const manifest=sampleManifest();
  const pages=[];
  const tiltedImages=[];
  const rotatedRectangles=[];
  const noteRectangles=[];
  let jpgEmbeds=0,pngEmbeds=0;
  const pdfDoc={
    setTitle(){},setSubject(){},setCreator(){},setProducer(){},
    async embedJpg(){jpgEmbeds++;return {width:1600,height:1200};},
    async embedPng(){pngEmbeds++;return {width:1728,height:2304};},
    addPage(size){
      const page={
        size,
        drawRectangle(options){
          if(options?.rotate)rotatedRectangles.push(options);
          if(options?.borderColor&&options?.borderWidth===0.65&&options?.height===76)noteRectangles.push(options);
        },
        drawLine(){},
        drawCircle(){},
        drawEllipse(){},
        drawImage(image,options){if(options?.rotate)tiltedImages.push(options);}
      };
      pages.push(page);return page;
    },
    async save(){return new TextEncoder().encode("%PDF-1.7\\n"+("x".repeat(160))+"\\n%%EOF");}
  };
  const PDFLib={PDFDocument:{async create(){return pdfDoc;}},rgb(r,g,b){return {r,g,b};}};
  const loaded=[];
  const result=await renderMemoryBookPdf({
    PDFLib,manifest,fontFamily:"Noto Sans Myanmar",language:"my",
    canvasFactory(width,height){
      const context={
        font:"400 12px sans-serif",
        measureText(value){
          const size=Number((this.font.match(/([0-9.]+)px/)||[])[1]||12);
          return {width:Array.from(String(value)).length*size*0.48};
        },
        scale(){},fillText(){},fillRect(){},beginPath(){},stroke(){},moveTo(){},lineTo(){}
      };
      return {
        width,height,
        getContext(){return context;},
        toBlob(callback,type){callback(new Blob([new Uint8Array([1,2,3])],{type:type||"image/png"}));}
      };
    },
    async loadTexture(){
      return {bytes:new Uint8Array([9,8,7]),mimeType:"image/jpeg"};
    },
    async loadAsset(photo){
      loaded.push(photo.id);
      return {
        bytes:new Uint8Array([1,2,3]),
        mimeType:photo.id==="photo-3"?"image/png":"image/jpeg",
        width:photo.id==="photo-3"?800:1600,
        height:photo.id==="photo-3"?800:1200
      };
    }
  });
  assert.equal(result.pageCount,7);
  assert.equal(pages.length,7);
  assert.deepEqual([...new Set(loaded)].sort(),["photo-2","photo-3","photo-cover"]);
  assert.equal(loaded.length,3);
  assert.equal(jpgEmbeds,3); // two photos plus one shared raster paper texture
  assert.equal(pngEmbeds,6); // five text overlays plus the original PNG photo
  assert.deepEqual(tiltedImages.map(item=>item.rotate.angle),[-3.6,3.6,-2.8]);
  assert.equal(rotatedRectangles.length,6); // shadow and white mat for each tilted print
  assert.equal(noteRectangles.length,3); // two captions on the two-up page and one on the single-photo page
  assert.equal(result.bytes[0],37);
});

test("maps every selectable paper texture to its real JPEG asset",async()=>{
  const rendererSource=await import("node:fs/promises").then(fs=>fs.readFile(new URL("./renderer.js",import.meta.url),"utf8"));
  const mappings={
    "paper-fiber":"paper-fiber.jpg",
    "canson-charcoal":"canson-paper-texture-3.jpg",
    "kraft-atelier":"canson-paper-texture2.jpg",
    "golden-parchment":"white-paper-texture 4.jpg",
    "snow-cotton":"white-paper-texture.jpg"
  };
  for(const [texture,file] of Object.entries(mappings)) {
    assert.ok(rendererSource.includes('"'+texture+'":"'+file+'"'),"Missing texture mapping for "+texture);
  }
});
test("verifies that PDF.js can render every page before accepting the PDF",async()=>{
  const {verifyMemoryBookPdfWithPdfJs}=await import("./renderer.js");
  const pdfBytes=new TextEncoder().encode("%PDF-1.7\\n"+("x".repeat(160))+"\\n%%EOF");
  const rendered=[];
  const pdfjs={
    getDocument(){
      return {
        promise:Promise.resolve({
          numPages:3,
          async getPage(number){
            return {
              getViewport({scale}){return {width:300*scale,height:400*scale};},
              render(){rendered.push(number);return {promise:Promise.resolve()};}
            };
          },
          async destroy(){}
        })
      };
    }
  };
  const result=await verifyMemoryBookPdfWithPdfJs(pdfBytes,pdfjs,3,{
    canvasFactory(width,height){
      return {width,height,getContext(){return {};}};
    }
  });
  assert.deepEqual(rendered,[1,2,3]);
  assert.deepEqual(result,{valid:true,pageCount:3,renderedPageCount:3});
});
test("limits mobile PDF verification to one representative page when requested",async()=>{
  const {verifyMemoryBookPdfWithPdfJs}=await import("./renderer.js");
  const pdfBytes=new TextEncoder().encode("%PDF-1.7\\n"+("x".repeat(160))+"\\n%%EOF");
  const rendered=[];
  const pdfjs={
    getDocument(){
      return {promise:Promise.resolve({
        numPages:12,
        async getPage(number){
          return {
            getViewport(){return {width:300,height:400};},
            render(){rendered.push(number);return {promise:Promise.resolve()};}
          };
        },
        async destroy(){}
      })};
    }
  };
  const result=await verifyMemoryBookPdfWithPdfJs(pdfBytes,pdfjs,12,{
    maxRenderedPages:1,scale:0.12,
    canvasFactory(width,height){return {width,height,getContext(){return {};}};}
  });
  assert.deepEqual(rendered,[1]);
  assert.deepEqual(result,{valid:true,pageCount:12,renderedPageCount:1});
});
test("rejects a PDF when any page fails PDF.js rendering",async()=>{
  const {verifyMemoryBookPdfWithPdfJs}=await import("./renderer.js");
  const pdfBytes=new TextEncoder().encode("%PDF-1.7\\n"+("x".repeat(160))+"\\n%%EOF");
  const pdfjs={
    getDocument(){
      return {
        promise:Promise.resolve({
          numPages:2,
          async getPage(number){
            return {
              getViewport(){return {width:80,height:100};},
              render(){return {promise:number===2?Promise.reject(new Error("corrupt page")):Promise.resolve()};}
            };
          },
          async destroy(){}
        })
      };
    }
  };
  await assert.rejects(
    verifyMemoryBookPdfWithPdfJs(pdfBytes,pdfjs,2,{canvasFactory(width,height){return {width,height,getContext(){return {};}};}}),
    /corrupt page/
  );
});
