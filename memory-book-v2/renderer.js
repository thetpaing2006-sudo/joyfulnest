/**
 * Joyfulnest Memory Book V2 PDF renderer.
 *
 * Photos are embedded as image objects at their original pixel dimensions.
 * Only text/typography is rasterized at print resolution so browser Myanmar
 * shaping is preserved independently of the PDF reader's installed fonts.
 * No remote media URLs or Google Drive IDs are accepted by this module.
 */
import {
  validateMemoryBookManifest,
  buildMemoryBookPageSequence
} from "./manifest.js";
import { getMemoryBookCoverTemplate } from "./cover-templates.js";

export const MEMORY_BOOK_PAGE_SIZE = Object.freeze({ width: 432, height: 576 });
export const MEMORY_BOOK_PDF_MAX_BYTES = 40 * 1024 * 1024;
const DEFAULT_TEXT_SCALE = 4;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png"]);

const PAGE_BOXES = Object.freeze({
  "single-hero": [
    { image:{x:32,top:92,width:368,height:350}, caption:{x:32,top:453,width:368,height:64} }
  ],
  "two-up": [
    { image:{x:32,top:112,width:176,height:270}, caption:{x:32,top:390,width:176,height:72} },
    { image:{x:224,top:112,width:176,height:270}, caption:{x:224,top:390,width:176,height:72} }
  ],
  "two-up-horizontal": [
    { image:{x:32,top:112,width:176,height:270}, caption:{x:32,top:390,width:176,height:72} },
    { image:{x:224,top:112,width:176,height:270}, caption:{x:224,top:390,width:176,height:72} }
  ],
  "two-up-vertical": [
    { image:{x:32,top:86,width:368,height:170}, caption:{x:32,top:260,width:368,height:38} },
    { image:{x:32,top:314,width:368,height:170}, caption:{x:32,top:488,width:368,height:42} }
  ],
  "three-up": [
    { image:{x:32,top:86,width:368,height:232}, caption:{x:32,top:321,width:368,height:42} },
    { image:{x:32,top:360,width:176,height:125}, caption:{x:32,top:489,width:176,height:40} },
    { image:{x:224,top:360,width:176,height:125}, caption:{x:224,top:489,width:176,height:40} }
  ],
  "three-up-feature-top": [
    { image:{x:32,top:86,width:368,height:232}, caption:{x:32,top:321,width:368,height:42} },
    { image:{x:32,top:360,width:176,height:125}, caption:{x:32,top:489,width:176,height:40} },
    { image:{x:224,top:360,width:176,height:125}, caption:{x:224,top:489,width:176,height:40} }
  ],
  "three-up-feature-left": [
    { image:{x:32,top:92,width:215,height:356}, caption:{x:32,top:455,width:215,height:58} },
    { image:{x:260,top:92,width:140,height:165}, caption:{x:260,top:262,width:140,height:50} },
    { image:{x:260,top:319,width:140,height:165}, caption:{x:260,top:488,width:140,height:30} }
  ],
  "four-grid": [
    { image:{x:32,top:94,width:176,height:150}, caption:{x:32,top:248,width:176,height:42} },
    { image:{x:224,top:94,width:176,height:150}, caption:{x:224,top:248,width:176,height:42} },
    { image:{x:32,top:307,width:176,height:150}, caption:{x:32,top:461,width:176,height:42} },
    { image:{x:224,top:307,width:176,height:150}, caption:{x:224,top:461,width:176,height:42} }
  ],
  "full-bleed": [
    { image:{x:0,top:0,width:432,height:576}, caption:null, crop:"cover" }
  ]
});

const SCRAPBOOK_PHOTO_AREAS = Object.freeze({
  "single-hero": [
    {imageArea:{x:48,top:104,width:336,height:310},rotation:-2.8,padding:7,date:{x:54,top:448,width:324},caption:{x:54,top:464,width:324}}
  ],
  "two-up": [
    {imageArea:{x:42,top:112,width:150,height:166},rotation:-3.5,padding:7,date:{x:34,top:326,width:166},caption:{x:34,top:343,width:166}},
    {imageArea:{x:240,top:112,width:150,height:166},rotation:3.5,padding:7,date:{x:232,top:326,width:166},caption:{x:232,top:343,width:166}}
  ],
  "two-up-horizontal": [
    {imageArea:{x:42,top:112,width:150,height:166},rotation:-3.5,padding:7,date:{x:34,top:326,width:166},caption:{x:34,top:343,width:166}},
    {imageArea:{x:240,top:112,width:150,height:166},rotation:3.5,padding:7,date:{x:232,top:326,width:166},caption:{x:232,top:343,width:166}}
  ],
  "two-up-vertical": [
    {imageArea:{x:112,top:76,width:208,height:126},rotation:-3.2,padding:7,date:{x:66,top:222,width:300},caption:{x:66,top:238,width:300}},
    {imageArea:{x:112,top:302,width:208,height:126},rotation:3.2,padding:7,date:{x:66,top:448,width:300},caption:{x:66,top:464,width:300}}
  ]
});


const THEMES = Object.freeze({
  linen:{paper:"#f7f3e9", edge:"#d9cdb7", ink:"#34483b", accent:"#a9824c", muted:"#858574"},
  heirloom:{paper:"#eee5d5", edge:"#b89558", ink:"#51432f", accent:"#98733e", muted:"#8a7c67"},
  scrapbook:{paper:"#f6ead4", edge:"#d6b889", ink:"#624936", accent:"#bd805d", muted:"#9b7960"},
  editorial:{paper:"#f3f4ef", edge:"#c8cec8", ink:"#273d37", accent:"#718b78", muted:"#77847d"},
  botanical:{paper:"#f2f4e9", edge:"#c8d1bb", ink:"#354a3d", accent:"#7c946c", muted:"#7d8b76"},
  automatic:{paper:"#f7f3e9", edge:"#d9cdb7", ink:"#34483b", accent:"#a9824c", muted:"#858574"},
  classic:{paper:"#f7f3e9", edge:"#d9cdb7", ink:"#34483b", accent:"#a9824c", muted:"#858574"}
});

function cleanHex(value,fallback) {
  const match=String(value||"").match(/^#?([0-9a-f]{6})$/i);
  return match ? "#"+match[1] : fallback;
}
function pdfColor(PDFLib,hex) {
  const value=cleanHex(hex,"#000000").slice(1);
  return PDFLib.rgb(parseInt(value.slice(0,2),16)/255,parseInt(value.slice(2,4),16)/255,parseInt(value.slice(4,6),16)/255);
}
function toUint8Array(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);
  throw new TypeError("The photo loader must return image bytes.");
}
function getTheme(manifest,override) {
  const key=String(override||manifest.theme||"linen").toLowerCase();
  return THEMES[key]||THEMES.linen;
}
function assertPageSize(pageSize) {
  const width=Number(pageSize?.width),height=Number(pageSize?.height);
  if (!Number.isFinite(width)||!Number.isFinite(height)||width<200||height<200||width>1200||height>1200) {
    throw new TypeError("The Memory Book page size is invalid.");
  }
  return {width,height};
}

export function getMemoryBookPhotoBoxes(layout) {
  if (layout==="story") return [];
  const boxes=PAGE_BOXES[layout];
  if (!boxes) throw new TypeError("Unsupported photo layout: "+String(layout));
  return boxes.map(box=>({
    image:{...box.image},
    caption:box.caption ? {...box.caption} : null,
    crop:box.crop||"contain"
  }));
}

export function getMemoryBookScrapbookPhotoFrames(layout) {
  const areas=SCRAPBOOK_PHOTO_AREAS[layout];
  if (!areas) return [];
  return areas.map(item=>({
    imageArea:{...item.imageArea},rotation:item.rotation,padding:item.padding,
    date:{...item.date},caption:{...item.caption}
  }));
}

export function calculateTightPhotoFrame(placement,padding=7) {
  const inset=Math.max(0,Number(padding)||0);
  const x=Number(placement?.x),top=Number(placement?.top);
  const width=Number(placement?.width),height=Number(placement?.height);
  if (![x,top,width,height].every(Number.isFinite)||width<=0||height<=0) {
    throw new TypeError("A rendered image placement is required for a tight-fit photo frame.");
  }
  return {x:x-inset,top:top-inset,width:width+inset*2,height:height+inset*2};
}

export function calculateContainedImagePlacement(imageWidth,imageHeight,box) {
  const iw=Number(imageWidth),ih=Number(imageHeight);
  if (!(iw>0&&ih>0&&box?.width>0&&box?.height>0)) throw new TypeError("Image and box dimensions must be positive.");
  const scale=Math.min(box.width/iw,box.height/ih);
  const width=iw*scale,height=ih*scale;
  return {
    x:box.x+(box.width-width)/2,
    top:box.top+(box.height-height)/2,
    width,height,scale
  };
}

export function calculateCaptionStickyNote(caption,noteWidth=184) {
  const x=Number(caption?.x),top=Number(caption?.top);
  const width=Number(caption?.width),height=Number(caption?.height);
  const fixedWidth=Number(noteWidth);
  if (![x,top,width,height,fixedWidth].every(Number.isFinite)||width<=0||height<=0||fixedWidth<=0) {
    throw new TypeError("A valid caption area and sticky-note width are required.");
  }
  return {
    x:x+width/2-fixedWidth/2,
    top:top+1,
    width:fixedWidth,
    height:Math.max(38,height-4)
  };
}

export function calculateScrapbookPhotoComposition(layout,photoDimensions,pageSize=MEMORY_BOOK_PAGE_SIZE) {
  const size=assertPageSize(pageSize);
  const dimensions=Array.isArray(photoDimensions)?photoDimensions:[];
  const supported=["single-hero","two-up","two-up-horizontal","two-up-vertical"];
  if (!supported.includes(layout)) return [];
  const expected=layout==="single-hero"?1:2;
  if (dimensions.length!==expected) {
    throw new TypeError("The selected scrapbook layout does not match its photo count.");
  }
  const bodyTop=78;
  const bodyBottom=size.height-58;
  const bodyHeight=bodyBottom-bodyTop;
  const fit=(dimension,maxWidth,maxHeight)=>{
    const width=Number(dimension?.width),height=Number(dimension?.height);
    if (!(width>0&&height>0)) throw new TypeError("Scrapbook photo dimensions must be positive.");
    return calculateContainedImagePlacement(width,height,{x:0,top:0,width:maxWidth,height:maxHeight});
  };
  if (layout==="single-hero") {
    const padding=7,noteWidth=184,noteHeight=76,gap=15;
    const placement=fit(dimensions[0],size.width-82,326);
    const totalHeight=placement.height+padding*2+gap+noteHeight;
    const top=bodyTop+Math.max(0,(bodyHeight-totalHeight)/2);
    placement.x=(size.width-placement.width)/2;
    placement.top=top;
    return [{
      placement,rotation:-2.8,padding,
      note:{x:(size.width-noteWidth)/2,top:top+placement.height+padding*2+gap,width:noteWidth,height:noteHeight}
    }];
  }
  if (layout==="two-up-vertical") {
    const padding=6,noteWidth=184,noteHeight=76,gap=8,rowGap=6,maxPhotoHeight=112;
    const rows=dimensions.map(dimension=>fit(dimension,size.width-92,maxPhotoHeight));
    const totalHeight=rows.reduce((sum,photo)=>sum+photo.height+padding*2+gap+noteHeight,0)+rowGap;
    let top=bodyTop+Math.max(0,(bodyHeight-totalHeight)/2);
    return rows.map((placement,index)=>{
      placement.x=(size.width-placement.width)/2;
      placement.top=top;
      const note={x:(size.width-noteWidth)/2,top:top+placement.height+padding*2+gap,width:noteWidth,height:noteHeight};
      top=note.top+note.height+rowGap;
      return {placement,rotation:index===0?-3.2:3.2,padding,note};
    });
  }
  const padding=7,noteHeight=76,gap=15,maxPhotoWidth=180,maxPhotoHeight=278;
  const columnWidth=(size.width-24)/2;
  return dimensions.map((dimension,index)=>{
    const placement=fit(dimension,maxPhotoWidth,maxPhotoHeight);
    const columnX=12+index*columnWidth;
    const noteWidth=184;
    const totalHeight=placement.height+padding*2+gap+noteHeight;
    const top=bodyTop+Math.max(0,(bodyHeight-totalHeight)/2);
    placement.x=columnX+(columnWidth-placement.width)/2;
    placement.top=top;
    return {
      placement,rotation:index===0?-3.6:3.6,padding,
      note:{x:columnX+(columnWidth-noteWidth)/2,top:top+placement.height+padding*2+gap,width:noteWidth,height:noteHeight}
    };
  });
}

export function calculateCoverImagePlacement(imageWidth,imageHeight,box) {
  const iw=Number(imageWidth),ih=Number(imageHeight);
  if (!(iw>0&&ih>0&&box?.width>0&&box?.height>0)) throw new TypeError("Image and box dimensions must be positive.");
  const scale=Math.max(box.width/iw,box.height/ih);
  const width=iw*scale,height=ih*scale;
  return {
    x:box.x+(box.width-width)/2,
    top:box.top+(box.height-height)/2,
    width,height,scale,
    cropLeft:Math.max(0,(box.x-(box.x+(box.width-width)/2))/width),
    cropTop:Math.max(0,(box.top-(box.top+(box.height-height)/2))/height)
  };
}

export function buildMemoryBookRenderPlan(manifest) {
  const errors=validateMemoryBookManifest(manifest);
  if (errors.length) throw new TypeError(errors.join(" "));
  const pages=buildMemoryBookPageSequence(manifest);
  const plan=pages.map(page=>{
    if (page.type==="cover") return {id:page.id,type:"cover",photoId:manifest.cover?.photoId||null,templateId:manifest.cover?.templateId||"heritage-frame"};
    if (page.type==="endpaper") return {id:page.id,type:"endpaper"};
    if (page.type==="back-cover") return {id:page.id,type:"back-cover"};
    return {
      id:page.id,
      type:page.type,
      layout:page.layout,
      photoIds:[...(page.photoIds||[])],
      heading:page.heading||manifest.title,
      body:page.body||""
    };
  });
  return Object.freeze(plan.map(page=>Object.freeze(page)));
}

export function collectMemoryBookRenderAssetIds(manifest) {
  const plan=buildMemoryBookRenderPlan(manifest);
  const ids=[];
  for (const page of plan) {
    if (page.photoId) ids.push(page.photoId);
    if (page.photoIds) ids.push(...page.photoIds);
  }
  return [...new Set(ids)];
}

export function validateMemoryBookRenderAssets(manifest,assets) {
  const errors=[];
  const getAsset=id=>assets instanceof Map?assets.get(id):assets?.[id];
  for (const id of collectMemoryBookRenderAssetIds(manifest)) {
    const asset=getAsset(id);
    if (!asset) { errors.push("Missing image asset for photo "+id+"."); continue; }
    let bytes;
    try { bytes=toUint8Array(asset.bytes); } catch (_) { errors.push("Photo "+id+" has no valid bytes."); continue; }
    const type=String(asset.mimeType||"").toLowerCase().split(";")[0].trim();
    if (!SUPPORTED_IMAGE_TYPES.has(type)) errors.push("Photo "+id+" must be converted to JPEG or PNG before PDF embedding.");
    if (!bytes.length) errors.push("Photo "+id+" is empty.");
    if (!(Number(asset.width)>0&&Number(asset.height)>0)) errors.push("Photo "+id+" has invalid pixel dimensions.");
  }
  return [...new Set(errors)];
}

function segmentGraphemes(value,locale) {
  if (typeof Intl!=="undefined" && Intl.Segmenter) {
    return Array.from(new Intl.Segmenter(locale||"my",{granularity:"grapheme"}).segment(value),part=>part.segment);
  }
  return Array.from(value);
}

function wrapCanvasText(context,value,maxWidth,locale) {
  const normalized=String(value??"").replace(/\r\n?/g,"\n");
  const units=segmentGraphemes(normalized,locale);
  const lines=[];
  let line="";
  for (const unit of units) {
    if (unit==="\n") { lines.push(line.trimEnd()); line=""; continue; }
    const candidate=line+unit;
    if (!line || context.measureText(candidate).width<=maxWidth) { line=candidate; continue; }
    const space=line.lastIndexOf(" ");
    if (space>0) {
      lines.push(line.slice(0,space).trimEnd());
      line=line.slice(space+1).trimStart()+unit;
    } else {
      if (/^[\x00-\x7F]+$/.test(candidate) && candidate.length>1) {
        throw new Error("A long Latin word cannot fit the selected text area without being split.");
      }
      lines.push(line.trimEnd());
      line=unit;
    }
    if (context.measureText(line).width>maxWidth) {
      throw new Error("A text grapheme is wider than the available page area.");
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

function makeCanvas(width,height,factory) {
  const canvas=factory ? factory(width,height) : document.createElement("canvas");
  if (!canvas) throw new Error("A canvas is required for Myanmar text rendering.");
  canvas.width=Math.ceil(width);
  canvas.height=Math.ceil(height);
  return canvas;
}

async function canvasBlob(canvas,type="image/png",quality) {
  if (typeof canvas.toBlob==="function") {
    return await new Promise((resolve,reject)=>{
      canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not encode a Memory Book page overlay.")),type,quality);
    });
  }
  const data=canvas.toDataURL(type,quality);
  const response=await fetch(data);
  return await response.blob();
}

function textBlocksForPhotoPage(manifest,page,pageNumber,totalPages,theme,noteLayouts=[]) {
  const blocks=[
    {text:"JOYFULNEST  ·  MEMORY BOOK",x:32,top:26,width:250,fontSize:8.5,minFontSize:8,weight:600,color:theme.accent,maxLines:1},
    {text:manifest.title,x:32,top:42,width:280,fontSize:11,minFontSize:9,weight:600,color:theme.ink,maxLines:1},
    {text:String(pageNumber).padStart(2,"0")+" / "+String(totalPages).padStart(2,"0"),x:340,top:535,width:60,fontSize:8,minFontSize:7,weight:400,color:theme.muted,align:"right",maxLines:1}
  ];
  if (noteLayouts.length===page.photoIds.length && noteLayouts.every(Boolean)) {
    page.photoIds.forEach((id,index)=>{
      const photo=manifest.photos.find(item=>item.id===id);
      const note=noteLayouts[index];
      const date=String(photo?.photoDate||"").slice(0,10);
      const caption=String(photo?.caption||"").trim();
      const compact=note.height<70;
      const innerX=note.x+10,innerWidth=note.width-20;
      const labelSize=compact?6.2:7;
      const captionSize=compact?(note.width<200?7:7.8):(note.width<200?8.5:10);
      const captionLineHeight=compact?8.2:(note.width<200?11:13.2);
      const captionTop=note.top+(compact?17:29);
      const maxLines=Math.max(1,Math.floor((note.height-(compact?18:32))/captionLineHeight));
      blocks.push({
        text:date?date.replace(/-/g,"  ·  "):"A MOMENT TO KEEP",
        x:innerX,top:note.top+(compact?4:9),width:innerWidth,
        fontSize:labelSize,minFontSize:6,weight:700,color:theme.accent,
        align:"left",maxLines:1
      });
      if (caption) blocks.push({
        text:caption,x:innerX,top:captionTop,width:innerWidth,
        fontSize:captionSize,minFontSize:compact?6.6:7.8,
        weight:500,color:theme.ink,align:"left",
        maxLines:2,
        lineHeight:captionLineHeight
      });
    });
    return blocks;
  }

  const boxes=getMemoryBookPhotoBoxes(page.layout);
  page.photoIds.forEach((id,index)=>{
    const photo=manifest.photos.find(item=>item.id===id);
    const caption=String(photo?.caption||"").trim();
    const date=String(photo?.photoDate||"").slice(0,10);
    const box=boxes[index];
    if (!box?.caption) return;
    if (caption) blocks.push({
      text:caption,x:box.caption.x+8,top:box.caption.top+17,width:box.caption.width-16,
      fontSize:box.caption.width<190?7.2:8.2,minFontSize:6.6,weight:500,
      color:theme.ink,align:"left",maxLines:2,lineHeight:8.2
    });
    if (date) blocks.push({
      text:date.replace(/-/g,"  ·  "),x:box.caption.x+8,top:box.caption.top+5,width:box.caption.width-16,
      fontSize:6.5,minFontSize:6,weight:700,color:theme.accent,align:"left",maxLines:1
    });
  });
  return blocks;
}

async function addTextOverlay(PDFLib,pdfDoc,page,blocks,options={}) {
  const pageSize=assertPageSize(options.pageSize||MEMORY_BOOK_PAGE_SIZE);
  if (!blocks.length) return;
  const scale=Number(options.textScale)||DEFAULT_TEXT_SCALE;
  const canvas=makeCanvas(pageSize.width*scale,pageSize.height*scale,options.canvasFactory);
  const context=canvas.getContext("2d",{alpha:true});
  if (!context) throw new Error("The Memory Book text canvas is unavailable.");
  context.scale(scale,scale);
  context.textBaseline="top";
  context.fillStyle="#000000";
  const family=String(options.fontFamily||"Noto Sans Myanmar").replace(/["\\]/g,"");
  for (const block of blocks) {
    let fontSize=Number(block.fontSize)||12;
    const minFontSize=Number(block.minFontSize)||fontSize;
    let lines=null;
    while (fontSize>=minFontSize-0.01) {
      context.font=(block.weight||400)+" "+fontSize+"px \""+family+"\",sans-serif";
      try {
        lines=Array.isArray(block.lines)?block.lines:wrapCanvasText(context,block.text,block.width,options.language||"my");
        if (lines.length<=(Number(block.maxLines)||12)) break;
      } catch (error) {
        if (fontSize<=minFontSize) throw error;
      }
      fontSize=Math.max(minFontSize,fontSize-0.5);
      if (fontSize===minFontSize) {
        context.font=(block.weight||400)+" "+fontSize+"px \""+family+"\",sans-serif";
        lines=Array.isArray(block.lines)?block.lines:wrapCanvasText(context,block.text,block.width,options.language||"my");
        if (lines.length>(Number(block.maxLines)||12)) throw new Error("Text is too long for its Memory Book layout. Choose a larger layout or shorten the caption.");
        break;
      }
    }
    context.font=(block.weight||400)+" "+fontSize+"px \""+family+"\",sans-serif";
    context.textAlign=block.align||"left";
    context.fillStyle=block.color||"#34483b";
    const lineHeight=Number(block.lineHeight)||fontSize*1.42;
    lines.forEach((line,index)=>{
      const y=block.top+index*lineHeight;
      if(block.align==="justify" && index<lines.length-1) {
        const words=String(line).trim().split(/\\s+/).filter(Boolean);
        if(words.length>1) {
          const wordWidth=words.reduce((sum,word)=>sum+context.measureText(word).width,0);
          const gap=(block.width-wordWidth)/(words.length-1);
          let cursor=block.x;
          words.forEach(word=>{
            context.textAlign="left";
            context.fillText(word,cursor,y);
            cursor+=context.measureText(word).width+gap;
          });
          return;
        }
      }
      const x=block.align==="center" ? block.x+block.width/2 : block.align==="right" ? block.x+block.width : block.x;
      context.textAlign=block.align==="justify"?"left":(block.align||"left");
      context.fillText(line,x,y);
    });
  }
  const blob=await canvasBlob(canvas,"image/png");
  const bytes=new Uint8Array(await blob.arrayBuffer());
  const overlay=await pdfDoc.embedPng(bytes);
  page.drawImage(overlay,{x:0,y:0,width:pageSize.width,height:pageSize.height});
}

const TEXTURE_PATHS=Object.freeze({
  paper:{linen:"paper-fiber",classic:"paper-fiber",automatic:"paper-fiber",editorial:"paper-fiber",botanical:"paper-fiber",heirloom:"paper-fiber",scrapbook:"paper-fiber"},
  sticky:{linen:"paper-fiber",classic:"paper-fiber",automatic:"paper-fiber",editorial:"paper-fiber",botanical:"paper-fiber",heirloom:"paper-fiber",scrapbook:"paper-fiber"}
});
const ALLOWED_PAPER_TEXTURES=new Set([
  "paper-fiber","canson-charcoal","kraft-atelier","golden-parchment","snow-cotton"
]);

const PAPER_TEXTURE_FILES=Object.freeze({
  "paper-fiber":"paper-fiber.jpg",
  "canson-charcoal":"canson-paper-texture-3.jpg",
  "kraft-atelier":"canson-paper-texture2.jpg",
  "golden-parchment":"white-paper-texture 4.jpg",
  "snow-cotton":"white-paper-texture.jpg"
});

async function getEmbeddedTexture(PDFLib,pdfDoc,key,options,cache) {
  if(cache.has(key)) return cache.get(key);
  const file=PAPER_TEXTURE_FILES[key];
  if(!file) throw new Error("Unknown Memory Book paper texture: "+key);
  let jpgBytes;
  if(typeof options.loadTexture==="function") {
    const loaded=await options.loadTexture(file);
    jpgBytes=toUint8Array(loaded?.bytes||loaded);
    if(loaded?.mimeType && loaded.mimeType!=="image/jpeg") {
      throw new Error("Memory Book texture "+file+" must be JPEG.");
    }
  } else {
    const fetchImpl=options.fetchImpl||globalThis.fetch;
    if(typeof fetchImpl!=="function") throw new Error("A fetch implementation is required to load Memory Book textures.");
    const response=await fetchImpl("/memory-book-v2/assets/textures/"+file,{credentials:"same-origin",headers:{Accept:"image/jpeg"}});
    if(!response.ok) throw new Error("Memory Book texture "+file+" could not be loaded (HTTP "+response.status+").");
    jpgBytes=new Uint8Array(await response.arrayBuffer());
  }
  // Re-encode user-supplied JPEGs through the browser decoder. Some JPEGs
  // (notably Adobe-exported files with APP14/EXIF metadata) are valid images
  // but pdf-lib's JPEG parser rejects them as "Invalid JPEG".
  if(jpgBytes[0]===0xFF&&jpgBytes[1]===0xD8&&jpgBytes[2]===0xFF) {
    const bitmap=await decodeMemoryBookBitmap(jpgBytes,"image/jpeg");
    try {
      const canvas=makeCanvas(bitmap.width,bitmap.height,options.canvasFactory);
      const context=canvas.getContext("2d",{alpha:false});
      if(!context) throw new Error("The paper texture conversion canvas is unavailable.");
      context.fillStyle="#ffffff";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const normalized=await canvasBlob(canvas,"image/jpeg",0.94);
      jpgBytes=new Uint8Array(await normalized.arrayBuffer());
    } finally {
      bitmap.close?.();
    }
  }
  const image=await pdfDoc.embedJpg(jpgBytes);
  cache.set(key,image);
  return image;
}

async function drawPaperTexture(PDFLib,pdfDoc,page,pageSize,theme,options,cache) {
  const themeKey=Object.entries(THEMES).find(([,value])=>value===theme)?.[0]||"linen";
  const requested=String(options.paperTexture||"");
  const textureKey=ALLOWED_PAPER_TEXTURES.has(requested)?requested:(TEXTURE_PATHS.paper[themeKey]||"paper-fiber");
  // The selected image is the paper: preserve its original colour, grain and speckles.
  const texture=await getEmbeddedTexture(PDFLib,pdfDoc,textureKey,options,cache);
  page.drawImage(texture,{x:0,y:0,width:pageSize.width,height:pageSize.height,opacity:0.76});
}

async function drawBasePage(PDFLib,pdfDoc,page,theme,pageSize,options={},textureCache=new Map()) {
  await drawPaperTexture(PDFLib,pdfDoc,page,pageSize,theme,options,textureCache);
  if (options.border!==false) {
    page.drawRectangle({
      x:24,y:24,width:pageSize.width-48,height:pageSize.height-48,
      borderColor:pdfColor(PDFLib,theme.edge),borderWidth:0.8
    });
    page.drawRectangle({
      x:30,y:30,width:pageSize.width-60,height:pageSize.height-60,
      borderColor:pdfColor(PDFLib,theme.edge),borderWidth:0.35
    });
  }
}

function pdfRotation(PDFLib,angle) {
  return typeof PDFLib.degrees==="function" ? PDFLib.degrees(angle) : {type:"degrees",angle};
}

function drawTightPhotoFrame(PDFLib,page,placement,pageSize,padding=7,angle=0) {
  const frame=calculateTightPhotoFrame(placement,padding);
  const y=pageSize.height-frame.top-frame.height;
  const rotate=angle ? pdfRotation(PDFLib,angle) : undefined;
  const shared=rotate?{rotate}:{};
  page.drawRectangle({
    x:frame.x+1.2,y:y-1.8,width:frame.width,height:frame.height,
    color:pdfColor(PDFLib,"#706b61"),opacity:0.13,...shared
  });
  page.drawRectangle({
    x:frame.x,y,width:frame.width,height:frame.height,
    color:pdfColor(PDFLib,"#fffefa"),
    borderColor:pdfColor(PDFLib,"#e2ded5"),borderWidth:0.55,...shared
  });
  return rotate||null;
}

function getStickyNotePalette(theme) {
  const key=Object.entries(THEMES).find(([,value])=>value===theme)?.[0]||"scrapbook";
  const palettes={
    scrapbook:{paper:"#fff3c7",edge:"#e8dcae",tape:"#e4d2a0",shadow:"#776c52"},
    editorial:{paper:"#fffefa",edge:"#e4e2d9",tape:"#dce5dc",shadow:"#5f665f"},
    botanical:{paper:"#f0f4e5",edge:"#d9e2ce",tape:"#d7dfc7",shadow:"#596451"},
    heirloom:{paper:"#fff6e4",edge:"#e8ddc7",tape:"#e8d7b5",shadow:"#75664f"},
    linen:{paper:"#fff7e8",edge:"#e9dfcc",tape:"#e8d8b7",shadow:"#756b58"},
    classic:{paper:"#fff7e8",edge:"#e9dfcc",tape:"#e8d8b7",shadow:"#756b58"},
    automatic:{paper:"#fff6dc",edge:"#e8ddc2",tape:"#e8d8b7",shadow:"#756b58"}
  };
  return palettes[key]||palettes.scrapbook;
}

async function drawStickyNote(PDFLib,pdfDoc,page,note,pageSize,theme,options,textureCache) {
  if (!note||!(note.width>0&&note.height>0)) return;
  const palette=getStickyNotePalette(theme);
  const y=pageSize.height-note.top-note.height;
  page.drawRectangle({
    x:note.x+1.5,y:y-4,width:note.width,height:note.height,
    color:pdfColor(PDFLib,palette.shadow),opacity:0.07
  });
  page.drawRectangle({
    x:note.x+2,y:y-2.5,width:note.width,height:note.height,
    color:pdfColor(PDFLib,palette.shadow),opacity:0.12
  });
  // Sticky pads use a clean, solid theme colour; paper texture applies to pages only.
  page.drawRectangle({
    x:note.x,y,width:note.width,height:note.height,
    color:pdfColor(PDFLib,palette.paper)
  });
  page.drawRectangle({
    x:note.x,y,width:note.width,height:note.height,
    borderColor:pdfColor(PDFLib,palette.edge),borderWidth:0.65,opacity:0.55
  });
  const tapeWidth=Math.min(42,note.width*0.28);
  page.drawRectangle({
    x:note.x+(note.width-tapeWidth)/2,y:y+note.height-8,
    width:tapeWidth,height:12,
    color:pdfColor(PDFLib,palette.tape),opacity:0.68
  });
}

async function embedAsset(PDFLib,pdfDoc,asset,photoId) {
  const bytes=toUint8Array(asset.bytes);
  const mimeType=String(asset.mimeType||"").toLowerCase().split(";")[0].trim();
  if (mimeType==="image/jpeg") return pdfDoc.embedJpg(bytes);
  if (mimeType==="image/png") return pdfDoc.embedPng(bytes);
  throw new Error("Photo "+photoId+" must be JPEG or PNG before it can be embedded.");
}

async function drawPlacedImage(PDFLib,page,image,box,pageSize,fit="contain",rotation=null,placementOverride=null) {
  const placement=placementOverride||(fit==="cover"
    ?calculateCoverImagePlacement(image.width,image.height,box)
    :calculateContainedImagePlacement(image.width,image.height,box));
  const y=pageSize.height-placement.top-placement.height;
  const options={x:placement.x,y,width:placement.width,height:placement.height};
  if (rotation) options.rotate=rotation;
  page.drawImage(image,options);
}

function drawCoverDecoration(PDFLib,page,theme,pageSize,template) {
  const width=pageSize.width,height=pageSize.height;
  const accent=pdfColor(PDFLib,theme.accent),edge=pdfColor(PDFLib,theme.edge),ink=pdfColor(PDFLib,theme.ink);
  const rect=(x,top,w,h,extra={})=>page.drawRectangle({x,y:height-top-h,width:w,height:h,...extra});
  const line=(x1,top1,x2,top2,extra={})=>page.drawLine({start:{x:x1,y:height-top1},end:{x:x2,y:height-top2},...extra});
  // Decorative marks stay outside the four locked content placeholders.
  switch(template.decoration){
    case "double-frame":
      rect(20,20,width-40,height-40,{borderColor:accent,borderWidth:2});
      rect(28,28,width-56,height-56,{borderColor:edge,borderWidth:0.7});
      for(const x of [44,width-44])for(const top of [44,height-44]){
        page.drawCircle({x,y:height-top,size:3.2,color:accent});
        line(x-8,top,x+8,top,{color:accent,thickness:0.65});
      }
      break;
    case "gallery":
      rect(22,22,width-44,height-44,{borderColor:edge,borderWidth:0.8});
      rect(36,36,width-72,height-72,{borderColor:accent,borderWidth:0.35});
      line(48,144,width-48,144,{color:accent,thickness:1});
      break;
    case "side-band":
      rect(width-30,22,12,height-44,{color:ink,opacity:0.9});
      rect(width-48,22,2,height-44,{color:accent});
      line(48,160,width-72,160,{color:accent,thickness:1.1});
      line(48,390,width-72,390,{color:accent,thickness:1.1});
      break;
    case "botanical":
      rect(22,22,width-44,height-44,{borderColor:edge,borderWidth:0.8});
      for(const side of [1,-1]){
        const baseX=side===1?42:width-42;
        line(baseX,390,baseX+side*18,260,{color:accent,thickness:1});
        for(let i=0;i<5;i++){
          const y=height-205+i*24,x=baseX+side*(i*3);
          page.drawEllipse({x:x+side*8,y:y+8,xScale:5,yScale:11,rotate:pdfRotation(PDFLib,side*(20+i*4)),color:accent,opacity:0.48});
        }
      }
      page.drawCircle({x:width/2,y:height-54,size:7,borderColor:accent,borderWidth:1});
      break;
    case "polaroid":
      rect(22,22,width-44,height-44,{borderColor:edge,borderWidth:1});
      rect(width/2-30,151,60,10,{color:accent,opacity:0.42,rotate:pdfRotation(PDFLib,-5)});
      rect(42,42,width-84,2,{color:accent,opacity:0.8});
      break;
    case "colour-block":
      rect(20,20,88,18,{color:accent,opacity:0.82});
      rect(width-108,20,88,18,{color:ink,opacity:0.82});
      rect(20,height-132,16,92,{color:accent,opacity:0.72});
      rect(width-36,height-132,16,92,{color:ink,opacity:0.72});
      break;
    case "postcard":
      rect(22,22,width-44,height-44,{borderColor:accent,borderWidth:1.1});
      for(let x=42;x<width-42;x+=16){
        line(x,42,x+7,42,{color:edge,thickness:1});
        line(x,height-42,x+7,height-42,{color:edge,thickness:1});
      }
      rect(width-94,46,42,48,{borderColor:accent,borderWidth:0.8});
      line(width-88,58,width-58,58,{color:accent,thickness:0.6});
      line(width-88,70,width-58,70,{color:accent,thickness:0.6});
      break;
    case "linen-stitch":
      rect(22,22,width-44,height-44,{borderColor:edge,borderWidth:0.7});
      for(let top=48;top<height-48;top+=13){
        page.drawCircle({x:37,y:height-top,size:1.1,color:accent,opacity:0.8});
        page.drawCircle({x:width-37,y:height-top,size:1.1,color:accent,opacity:0.8});
      }
      break;
    case "midnight":
      rect(18,18,width-36,height-36,{borderColor:ink,borderWidth:2});
      rect(28,28,width-56,height-56,{borderColor:accent,borderWidth:0.75});
      page.drawCircle({x:width/2,y:height-46,size:13,borderColor:accent,borderWidth:1.1});
      page.drawCircle({x:width/2,y:height-46,size:3,color:accent});
      break;
    case "window":
      rect(20,20,width-40,height-40,{borderColor:accent,borderWidth:1.4});
      rect(30,30,width-60,height-60,{borderColor:edge,borderWidth:0.7});
      rect(42,42,width-84,height-84,{borderColor:accent,borderWidth:0.35});
      line(48,height-52,width-48,height-52,{color:accent,thickness:0.8});
      break;
    default:
      rect(22,22,width-44,height-44,{borderColor:edge,borderWidth:0.8});
  }
}
function wrapStoryLines(text,fontFamily,language,fontSize,width,canvasFactory) {
  const canvas=makeCanvas(16,16,canvasFactory);
  const context=canvas.getContext("2d");
  context.font="400 "+fontSize+"px \""+String(fontFamily||"Noto Sans Myanmar").replace(/["\\]/g,"")+"\" ,sans-serif";
  return wrapCanvasText(context,text,width,language);
}

function splitLines(lines,limit) {
  const chunks=[];
  for (let index=0;index<lines.length;index+=limit) chunks.push(lines.slice(index,index+limit));
  return chunks.length?chunks:[[]];
}

export async function renderMemoryBookPdf(options={}) {
  const PDFLib=options.PDFLib;
  if (!PDFLib?.PDFDocument || typeof options.loadAsset!=="function") {
    throw new TypeError("PDFLib and a family-Drive photo loader are required.");
  }
  const manifest=options.manifest;
  const errors=validateMemoryBookManifest(manifest);
  if (errors.length) throw new TypeError(errors.join(" "));
  const pageSize=assertPageSize(options.pageSize||MEMORY_BOOK_PAGE_SIZE);
  const theme=getTheme(manifest,options.theme);
  const coverTheme=getTheme(manifest,manifest.cover?.theme||manifest.cover?.style||options.theme);
  const fontFamily=String(options.fontFamily||"Noto Sans Myanmar");
  const language=options.language||manifest.language||"my";
  const textScale=Number(options.textScale)||DEFAULT_TEXT_SCALE;
  if (typeof document!=="undefined" && document.fonts?.ready) await document.fonts.ready;

  const sourcePlan=buildMemoryBookRenderPlan(manifest);
  const photoMap=new Map(manifest.photos.map(photo=>[photo.id,photo]));
  const renderPlan=[];
  for (const item of sourcePlan) {
    if (item.type==="story") {
      const lines=wrapStoryLines(item.body||manifest.story,fontFamily,language,14.2,pageSize.width-76,options.canvasFactory);
      const chunks=splitLines(lines,17);
      chunks.forEach((chunk,index)=>renderPlan.push({
        ...item,id:item.id+(chunks.length>1?"-"+(index+1):""),
        continuation:index>0,storyLines:chunk
      }));
    } else renderPlan.push(item);
  }

  const pdfDoc=await PDFLib.PDFDocument.create();
  pdfDoc.setTitle(String(manifest.title||"Family Memories"));
  pdfDoc.setSubject("Joyfulnest Family Memory Book");
  pdfDoc.setCreator("Joyfulnest Memory Book V2");
  pdfDoc.setProducer("Joyfulnest Memory Book V2");
  const embedded=new Map();
  const textureCache=new Map();
  async function getEmbedded(photoId) {
    if (!photoMap.has(photoId)) throw new Error("A page references a photo missing from the manifest: "+photoId);
    if (embedded.has(photoId)) return embedded.get(photoId);
    const photo=photoMap.get(photoId);
    const asset=await options.loadAsset(photo);
    if (!asset) throw new Error("Photo "+photoId+" could not be loaded from the family's connected Google Drive.");
    const type=String(asset.mimeType||"").toLowerCase().split(";")[0].trim();
    if (!SUPPORTED_IMAGE_TYPES.has(type)) throw new Error("Photo "+photoId+" could not be normalized to JPEG or PNG.");
    if (!(Number(asset.width)>0&&Number(asset.height)>0)) throw new Error("Photo "+photoId+" has invalid dimensions.");
    const image=await embedAsset(PDFLib,pdfDoc,asset,photoId);
    embedded.set(photoId,image);
    return image;
  }

  for (let index=0;index<renderPlan.length;index++) {
    const item=renderPlan[index];
    const page=pdfDoc.addPage([pageSize.width,pageSize.height]);
    if (item.type==="cover") {
      await drawBasePage(PDFLib,pdfDoc,page,coverTheme,pageSize,{border:false,...options},textureCache);
      const coverTemplate=getMemoryBookCoverTemplate(item.templateId||manifest.cover?.templateId);
      drawCoverDecoration(PDFLib,page,coverTheme,pageSize,coverTemplate);
      const photoBox=coverTemplate.photoBox;
      if(item.photoId){
        const image=await getEmbedded(item.photoId);
        const placement=calculateContainedImagePlacement(image.width,image.height,photoBox);
        drawTightPhotoFrame(PDFLib,page,placement,pageSize,7,0);
        await drawPlacedImage(PDFLib,page,image,photoBox,pageSize,"contain",null,placement);
      }
      const titleBox=coverTemplate.title,dateBox=coverTemplate.date,notesBox=coverTemplate.notes;
      const coverBlocks=[
        {text:"JOYFULNEST  ·  FAMILY MEMORIES",x:48,top:42,width:pageSize.width-96,fontSize:8.5,minFontSize:7.5,weight:600,color:coverTheme.accent,align:"center",maxLines:1},
        {text:manifest.title,x:titleBox.x,top:titleBox.top,width:titleBox.width,fontSize:25,minFontSize:16,weight:600,color:coverTheme.ink,align:"center",maxLines:2,lineHeight:29},
        {text:String(manifest.momentDate||"").slice(0,10).replace(/-/g,"  ·  "),x:dateBox.x,top:dateBox.top,width:dateBox.width,fontSize:9,minFontSize:8,weight:600,color:coverTheme.muted,align:"center",maxLines:1}
      ];
      const coverNotes=String(manifest.cover?.notes||"").trim();
      if(coverNotes)coverBlocks.push({text:coverNotes,x:notesBox.x,top:notesBox.top,width:notesBox.width,fontSize:8,minFontSize:6.8,color:coverTheme.ink,align:"center",maxLines:5,lineHeight:10});
      await addTextOverlay(PDFLib,pdfDoc,page,coverBlocks,{pageSize,fontFamily,language,textScale,canvasFactory:options.canvasFactory});
    }    } else if (item.type==="endpaper") {
      await drawBasePage(PDFLib,pdfDoc,page,theme,pageSize,{border:false,...options},textureCache);
      page.drawRectangle({x:36,y:36,width:pageSize.width-72,height:pageSize.height-72,borderColor:pdfColor(PDFLib,theme.edge),borderWidth:0.55});
      page.drawLine({start:{x:pageSize.width/2,y:42},end:{x:pageSize.width/2,y:pageSize.height-42},color:pdfColor(PDFLib,theme.edge),thickness:0.25});
    } else if (item.type==="back-cover") {
      await drawBasePage(PDFLib,pdfDoc,page,coverTheme,pageSize,{border:false,...options},textureCache);
      drawCoverDecoration(PDFLib,page,coverTheme,pageSize,"classic-frame",manifest.cover?.theme||manifest.cover?.style||"heirloom");
      await addTextOverlay(PDFLib,pdfDoc,page,[
        {text:"THE END",x:42,top:pageSize.height/2-28,width:pageSize.width-84,fontSize:30,minFontSize:24,weight:600,color:coverTheme.ink,align:"center",maxLines:1},
        {text:"JOYFULNEST  ·  FAMILY MEMORIES",x:42,top:pageSize.height/2+24,width:pageSize.width-84,fontSize:8.5,minFontSize:7.5,weight:600,color:coverTheme.muted,align:"center",maxLines:1}
      ],{pageSize,fontFamily,language,textScale,canvasFactory:options.canvasFactory});
    } else if (item.type==="story") {
      await drawBasePage(PDFLib,pdfDoc,page,theme,pageSize,options,textureCache);
      page.drawLine({start:{x:58,y:pageSize.height-155},end:{x:pageSize.width-58,y:pageSize.height-155},color:pdfColor(PDFLib,theme.edge),thickness:0.7});
      const blocks=[
        {text:item.continuation?"THE ALBUM STORY  ·  CONTINUED":"THE ALBUM STORY",x:38,top:72,width:pageSize.width-76,fontSize:9,minFontSize:8,color:theme.accent,weight:600,align:"center",maxLines:1},
        {text:item.heading||manifest.title,x:38,top:98,width:pageSize.width-76,fontSize:22,minFontSize:17,color:theme.ink,weight:600,align:"center",maxLines:2,lineHeight:26},
        {text:String(manifest.momentDate||""),x:38,top:153,width:pageSize.width-76,fontSize:9,minFontSize:8,color:theme.muted,align:"center",maxLines:1},
        {lines:item.storyLines||[],x:42,top:190,width:pageSize.width-84,fontSize:14.2,minFontSize:14.2,color:theme.ink,lineHeight:20,maxLines:17}
      ];
      await addTextOverlay(PDFLib,pdfDoc,page,blocks,{pageSize,fontFamily,language,textScale,canvasFactory:options.canvasFactory});
    } else if (item.type==="photos") {
      await drawBasePage(PDFLib,pdfDoc,page,theme,pageSize,options,textureCache);
      const boxes=getMemoryBookPhotoBoxes(item.layout);
      if (boxes.length!==item.photoIds.length) throw new Error("The "+item.layout+" layout does not match its photo count.");
      const images=[];
      for (const photoId of item.photoIds) images.push(await getEmbedded(photoId));
      const scrapbookLayouts=calculateScrapbookPhotoComposition(
        item.layout,images.map(image=>({width:image.width,height:image.height})),pageSize
      );
      const noteLayouts=[];
      if (scrapbookLayouts.length===item.photoIds.length) {
        for (let photoIndex=0;photoIndex<item.photoIds.length;photoIndex++) {
          const image=images[photoIndex],composition=scrapbookLayouts[photoIndex];
          const rotation=drawTightPhotoFrame(PDFLib,page,composition.placement,pageSize,composition.padding,composition.rotation);
          await drawPlacedImage(PDFLib,page,image,composition.placement,pageSize,"contain",rotation,composition.placement);
          noteLayouts.push(composition.note);
        }
      } else {
        for (let photoIndex=0;photoIndex<item.photoIds.length;photoIndex++) {
          const image=images[photoIndex];
          const fit=item.layout==="full-bleed"?"cover":"contain";
          const photoArea=boxes[photoIndex].image;
          const placement=fit==="cover"
            ?calculateCoverImagePlacement(image.width,image.height,photoArea)
            :calculateContainedImagePlacement(image.width,image.height,photoArea);
          if (fit!=="cover") drawTightPhotoFrame(PDFLib,page,placement,pageSize,6,0);
          await drawPlacedImage(PDFLib,page,image,photoArea,pageSize,fit,null,placement);
          if (boxes[photoIndex].caption) {
            const caption=boxes[photoIndex].caption;
            noteLayouts.push(calculateCaptionStickyNote(caption));
          } else noteLayouts.push(null);
        }
      }
      for(const note of noteLayouts) await drawStickyNote(PDFLib,pdfDoc,page,note,pageSize,theme,options,textureCache);
      await addTextOverlay(PDFLib,pdfDoc,page,textBlocksForPhotoPage(manifest,item,index+1,renderPlan.length,theme,noteLayouts),{
        pageSize,fontFamily,language,textScale,canvasFactory:options.canvasFactory
      });
    } else {
      throw new Error("Unsupported Memory Book render page type: "+String(item.type));
    }
    if (typeof options.onProgress==="function") {
      options.onProgress({pageNumber:index+1,totalPages:renderPlan.length,pageId:item.id});
    }
  }

  const bytes=new Uint8Array(await pdfDoc.save({useObjectStreams:true}));
  validateMemoryBookPdfBytes(bytes,{maxBytes:Number(options.maxBytes)||MEMORY_BOOK_PDF_MAX_BYTES});
  return Object.freeze({
    bytes,
    pageCount:renderPlan.length,
    byteLength:bytes.byteLength,
    pageSize:Object.freeze(pageSize),
    manifestVersion:manifest.schemaVersion,
    albumId:manifest.albumId
  });
}

export function validateMemoryBookPdfBytes(value,options={}) {
  const bytes=toUint8Array(value);
  const maxBytes=Number(options.maxBytes)||MEMORY_BOOK_PDF_MAX_BYTES;
  if (bytes.byteLength<100) throw new Error("The generated PDF is too small to be a complete Memory Book.");
  if (bytes.byteLength>maxBytes) throw new RangeError("The generated PDF exceeds the current 40 MB storage limit.");
  const signature=String.fromCharCode(...bytes.subarray(0,5));
  if (signature!=="%PDF-") throw new Error("The renderer did not produce a valid PDF signature.");
  const tail=String.fromCharCode(...bytes.subarray(Math.max(0,bytes.length-2048)));
  if (!tail.includes("%%EOF")) throw new Error("The PDF is incomplete because its end marker is missing.");
  return Object.freeze({valid:true,byteLength:bytes.byteLength,hasPdfSignature:true,hasEndMarker:true});
}

export async function verifyMemoryBookPdfWithPdfJs(bytes,pdfjs,expectedPageCount,options={}) {
  validateMemoryBookPdfBytes(bytes);
  if (!pdfjs?.getDocument) throw new TypeError("PDF.js is required to verify the rendered Memory Book.");
  const copy=toUint8Array(bytes).slice();
  const task=pdfjs.getDocument({data:copy});
  const documentProxy=await task.promise;
  const renderedPages=[];
  try {
    if (!documentProxy.numPages) throw new Error("The rendered Memory Book has no pages.");
    if (Number.isInteger(expectedPageCount)&&documentProxy.numPages!==expectedPageCount) {
      throw new Error("The rendered PDF page count does not match the expected page sequence.");
    }
    const scale=Math.max(0.1,Math.min(0.35,Number(options.scale)||0.18));
    // Mobile browsers have tight canvas/memory budgets. The full PDF page tree and
    // page count are still validated, while a representative page is raster-tested.
    const maxRenderedPages=Number.isInteger(options.maxRenderedPages)&&options.maxRenderedPages>0
      ? Math.min(documentProxy.numPages,options.maxRenderedPages)
      : documentProxy.numPages;
    for (let pageNumber=1;pageNumber<=maxRenderedPages;pageNumber++) {
      const pdfPage=await documentProxy.getPage(pageNumber);
      const viewport=pdfPage.getViewport({scale});
      const canvas=makeCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height),options.canvasFactory);
      const context=canvas.getContext("2d",{alpha:false});
      if (!context) throw new Error("PDF.js could not create a verification canvas for page "+pageNumber+".");
      await pdfPage.render({canvasContext:context,viewport}).promise;
      renderedPages.push(pageNumber);
      // Release each raster immediately; larger books must not retain all verification canvases.
      canvas.width=1;
      canvas.height=1;
    }
    return Object.freeze({valid:true,pageCount:documentProxy.numPages,renderedPageCount:renderedPages.length});
  } finally {
    await documentProxy.destroy?.();
  }
}

/**
 * Same-origin private media loader. Videos are represented by their approved
 * Drive thumbnail; regular photos use the original approved image bytes.
 * WebP/GIF/other browser-decodable formats are normalized at native dimensions.
 */
export function createMemoryBookDriveAssetLoader(options={}) {
  const fetchImpl=options.fetchImpl||globalThis.fetch;
  const basePath=String(options.basePath||"/api/memories").replace(/\/$/,"");
  const maxAssetBytes=Number(options.maxAssetBytes)||40*1024*1024;
  if (typeof fetchImpl!=="function") throw new TypeError("A fetch implementation is required.");
  return async function loadAsset(photo) {
    const id=encodeURIComponent(String(photo?.id||""));
    if (!id) throw new TypeError("A stable photo ID is required.");
    const endpoint=photo.renderMode==="video-poster" ? basePath+"/"+id+"/thumbnail" : basePath+"/"+id+"/content";
    const response=await fetchImpl(endpoint,{credentials:"same-origin",headers:{Accept:"image/jpeg,image/png,image/webp,image/*"}});
    if (!response.ok) throw new Error("A family photo could not be loaded (HTTP "+response.status+").");
    const declaredType=String(response.headers.get("content-type")||"").toLowerCase().split(";")[0].trim();
    if (!declaredType.startsWith("image/")) throw new Error("The selected family media is not an image or approved video poster.");
    const sourceBytes=new Uint8Array(await response.arrayBuffer());
    if (!sourceBytes.length||sourceBytes.byteLength>maxAssetBytes) throw new Error("A family image is empty or exceeds the renderer's per-image size limit.");
    if (SUPPORTED_IMAGE_TYPES.has(declaredType)) {
      const bitmap=await decodeMemoryBookBitmap(sourceBytes,declaredType);
      try {
        return Object.freeze({bytes:sourceBytes,mimeType:declaredType,width:bitmap.width,height:bitmap.height});
      } finally { bitmap.close?.(); }
    }
    const bitmap=await decodeMemoryBookBitmap(sourceBytes,declaredType);
    try {
      const canvas=makeCanvas(bitmap.width,bitmap.height,options.canvasFactory);
      const context=canvas.getContext("2d",{alpha:false});
      if (!context) throw new Error("The image conversion canvas is unavailable.");
      context.fillStyle="#ffffff";context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const blob=await canvasBlob(canvas,"image/jpeg",0.94);
      const bytes=new Uint8Array(await blob.arrayBuffer());
      return Object.freeze({bytes,mimeType:"image/jpeg",width:bitmap.width,height:bitmap.height});
    } finally { bitmap.close?.(); }
  };
}

async function decodeMemoryBookBitmap(bytes,mimeType) {
  const blob=new Blob([bytes],{type:mimeType});
  if (typeof createImageBitmap==="function") {
    try { return await createImageBitmap(blob); } catch (_) {}
  }
  if (typeof document==="undefined") throw new Error("This browser cannot decode the selected image format.");
  const url=URL.createObjectURL(blob);
  try {
    const image=await new Promise((resolve,reject)=>{
      const element=new Image();
      element.onload=()=>resolve(element);
      element.onerror=()=>reject(new Error("The original family photo could not be decoded."));
      element.src=url;
    });
    image.close=()=>{};
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}
