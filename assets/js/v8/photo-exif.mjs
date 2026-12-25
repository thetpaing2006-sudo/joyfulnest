// JN-V8-008C.2 / 08A.2 — bounded, local-only EXIF extraction and JPEG restoration.
// No network, storage, browser globals or upload activation. Source lineage:
// TIFF/EXIF IFDs, JPEG APP1, PNG eXIf, WebP EXIF, HEIF Exif item.
// Rebuild only supported capture metadata. Do not copy opaque offset-dependent
// MakerNotes, embedded source thumbnails, XMP, proprietary tags or source ICC.
const LIMIT=64*1024-10, MAX_SOURCE=64*1024*1024, MAX_TAGS=256, MAX_BOXES=4096;
const TYPES={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8};
const KEEP={
 ifd0:new Set([0x010e,0x010f,0x0110,0x0132,0x013b,0x8298]),
 exif:new Set([0x829a,0x829d,0x8822,0x8824,0x8827,0x8828,0x8830,0x8831,0x8832,0x8833,0x8834,0x8835,0x9000,0x9003,0x9004,0x9010,0x9011,0x9012,0x9201,0x9202,0x9203,0x9204,0x9205,0x9206,0x9207,0x9208,0x9209,0x920a,0x9214,0x9290,0x9291,0x9292,0xa000,0xa20e,0xa20f,0xa210,0xa214,0xa215,0xa217,0xa300,0xa301,0xa302,0xa401,0xa402,0xa403,0xa404,0xa405,0xa406,0xa407,0xa408,0xa409,0xa40a,0xa40b,0xa40c,0xa420,0xa430,0xa431,0xa432,0xa433,0xa434,0xa435,0xa460,0xa461,0xa462]),
 gps:new Set(Array.from({length:32},(_,i)=>i))
};
// Pixel-coordinate and focal-plane fields can become inaccurate on resize.
for(const tag of [0x9214,0xa20e,0xa20f,0xa210,0xa214,0xa302])KEEP.exif.delete(tag);
export class PhotoExifError extends Error{
 constructor(code){super('EXIF: '+code);this.name='PhotoExifError';this.code=code;}
}
const bad=code=>{throw new PhotoExifError(code);};
const check=(ok,code)=>{if(!ok)bad(code);};
const bytes=v=>v instanceof Uint8Array?v:v instanceof ArrayBuffer?new Uint8Array(v):bad('invalid-input');
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const text=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const checked=(b,p,n)=>check(Number.isSafeInteger(p)&&Number.isSafeInteger(n)&&p>=0&&n>=0&&p<=b.length-n,'out-of-bounds');
const copy=(b,p,n)=>{checked(b,p,n);return new Uint8Array(b.subarray(p,p+n));};
function concat(parts,max=MAX_SOURCE){let n=0;for(const p of parts){n+=p.length;check(n<=max,'size-limit');}const out=new Uint8Array(n);let pos=0;for(const p of parts){out.set(p,pos);pos+=p.length;}return out;}
function unwrapExif(b){return text(b,0,6)==='Exif\0\0'?b.subarray(6):b;}
function parseTiff(input){
 const b=unwrapExif(bytes(input));check(b.length>=8&&b.length<=LIMIT,'tiff-size');
 const d=view(b),endian=text(b,0,2),le=endian==='II';
 check(le||endian==='MM','byte-order');check(d.getUint16(2,le)===42,'tiff-magic');
 const u16=p=>{checked(b,p,2);return d.getUint16(p,le);},u32=p=>{checked(b,p,4);return d.getUint32(p,le);};
 const dirs={ifd0:[],exif:[],gps:[]},omitted=[],seen=new Set(),ranges=[],valueRanges=[];
 let total=0,orientation=1;const normalized={};
 function dir(offset,name){
  check(offset>=8&&!seen.has(offset),'ifd-loop-or-offset');seen.add(offset);
  const count=u16(offset);total+=count;check(total<=MAX_TAGS,'tag-limit');checked(b,offset,2+12*count+4);
  const end=offset+2+12*count+4;
  check(!ranges.some(([a,z])=>offset<z&&end>a),'overlapping-ifd');ranges.push([offset,end]);
  const tags=new Set(),pointers={};
  for(let i=0;i<count;i++){
   const at=offset+2+i*12,tag=u16(at),type=u16(at+2),n=u32(at+4);
   check(!tags.has(tag),'duplicate-tag');tags.add(tag);
   check(Object.hasOwn(TYPES,type)&&n>0&&n<=LIMIT,'unsupported-tiff-type-or-count');
   const size=TYPES[type]*n;check(size<=LIMIT,'tag-size');
   const pos=size<=4?at+8:u32(at+8);if(size>4){check(pos>=8,'invalid-tag-offset');valueRanges.push([pos,pos+size]);}
   const raw=copy(b,pos,size);
   if(type===2)check(raw.at(-1)===0,'unterminated-ascii');
   if(type===5||type===10){const v=view(raw);for(let j=0;j<n;j++)check(v.getUint32(j*8+4,le)!==0,'zero-rational-denominator');}
   if(name==='ifd0'&&tag===0x0112){check(type===3&&n===1,'invalid-orientation');orientation=view(raw).getUint16(0,le);check(orientation>=1&&orientation<=8,'invalid-orientation');continue;}
   if(name==='ifd0'&&(tag===0x8769||tag===0x8825)){check(type===4&&n===1,'invalid-ifd-pointer');pointers[tag]=view(raw).getUint32(0,le);continue;}
   if((name==='ifd0'&&[0x0100,0x0101].includes(tag))||(name==='exif'&&[0xa001,0xa002,0xa003].includes(tag))){
    check((type===3||type===4)&&n===1,'invalid-dimension-or-color-tag');normalized[tag]=type===3?view(raw).getUint16(0,le):view(raw).getUint32(0,le);continue;
   }
   if(KEEP[name].has(tag))dirs[name].push({tag,type,count:n,raw});
   else omitted.push({directory:name,tag});
  }
  const next=u32(end-4);
  // Never reuse embedded thumbnails: they can carry old pixels or metadata.
  if(next){check(name==='ifd0'&&next>=8&&next<=b.length-2&&!seen.has(next),'invalid-next-ifd');omitted.push({directory:'thumbnail',tag:null});}
  for(const [tag,child] of [[0x8769,'exif'],[0x8825,'gps']])if(Object.hasOwn(pointers,tag))dir(pointers[tag],child);
 }
 dir(u32(4),'ifd0');
 for(const [a,z] of valueRanges)check(!ranges.some(([x,y])=>a<y&&z>x),'overlapping-tag-data');
 return {littleEndian:le,orientation,dirs,omitted,normalized};
}
function numeric(tag,type,value,le){
 const raw=new Uint8Array(TYPES[type]),v=view(raw);
 if(type===3)v.setUint16(0,value,le);else v.setUint32(0,value,le);
 return {tag,type,count:1,raw};
}
function buildTiff(source,{width,height,pixelsNormalized,srgb}){
 check(Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&width<=65535&&height<=65535,'invalid-output-dimensions');
 check(pixelsNormalized===true,'orientation-normalization-not-confirmed');
 check(srgb===true,'srgb-encoding-not-confirmed');
 const le=source.littleEndian,dirs={ifd0:[...source.dirs.ifd0],exif:[...source.dirs.exif],gps:[...source.dirs.gps]};
 dirs.ifd0.push(numeric(0x0100,4,width,le),numeric(0x0101,4,height,le),numeric(0x0112,3,1,le));
 dirs.exif.push(numeric(0xa001,3,1,le),numeric(0xa002,4,width,le),numeric(0xa003,4,height,le));
 dirs.ifd0.push(numeric(0x8769,4,0,le));if(dirs.gps.length)dirs.ifd0.push(numeric(0x8825,4,0,le));
 const names=['ifd0','exif',...(dirs.gps.length?['gps']:[])],offsets={};let end=8;
 for(const name of names){dirs[name].sort((a,b)=>a.tag-b.tag);offsets[name]=end;end+=6+12*dirs[name].length;}
 for(const [tag,name] of [[0x8769,'exif'],[0x8825,'gps']]){
  const entry=dirs.ifd0.find(e=>e.tag===tag);if(entry)entry.raw=numeric(tag,4,offsets[name],le).raw;
 }
 let size=end;for(const name of names)for(const e of dirs[name])if(e.raw.length>4)size+=e.raw.length+(e.raw.length%2);
 check(size<=LIMIT,'exif-too-large');const result=new Uint8Array(size),d=view(result);
 result.set(le?[0x49,0x49]:[0x4d,0x4d]);d.setUint16(2,42,le);d.setUint32(4,8,le);
 let tail=end;
 for(const name of names){let p=offsets[name];d.setUint16(p,dirs[name].length,le);p+=2;
  for(const e of dirs[name]){
   d.setUint16(p,e.tag,le);d.setUint16(p+2,e.type,le);d.setUint32(p+4,e.count,le);
   if(e.raw.length<=4)result.set(e.raw,p+8);
   else{d.setUint32(p+8,tail,le);result.set(e.raw,tail);tail+=e.raw.length+(e.raw.length%2);}
   p+=12;
  }
 }
 return result;
}
const SOF=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
function jpegParts(b){
 check(b.length>=4&&b[0]===255&&b[1]===216,'invalid-jpeg');
 const d=view(b),segments=[];let p=2,tiff=null,width=0,height=0;
 while(p<b.length){
  const start=p;check(b[p++]===255,'jpeg-marker');while(b[p]===255)p++;checked(b,p,1);const marker=b[p++];
  check(marker!==0&&marker!==0xd8&&marker!==0xd9&&!(marker>=0xd0&&marker<=0xd7),'jpeg-marker');
  checked(b,p,2);const len=d.getUint16(p);check(len>=2,'jpeg-segment-length');checked(b,p,len);
  const data=p+2,end=p+len;let exif=false;
  if(marker===0xe1&&text(b,data,Math.min(4,len-2))==='Exif'){
   check(len>=8&&text(b,data,6)==='Exif\0\0','invalid-app1-exif');check(tiff===null,'multiple-exif');
   tiff=b.subarray(data+6,end);exif=true;
  }
  if(SOF.has(marker)){check(!width&&len>=8,'jpeg-sof');height=d.getUint16(data+1);width=d.getUint16(data+3);check(width>0&&height>0,'jpeg-dimensions');}
  if(marker===0xda){check(width>0&&height>0&&b.at(-2)===255&&b.at(-1)===217,'jpeg-scan');return {segments,scan:start,tiff,width,height};}
  segments.push({start,end,marker,exif,data});p=end;check(segments.length<=MAX_BOXES,'jpeg-segment-limit');
 }
 bad('missing-jpeg-scan');
}
// The compatibility path only accepts encoder EXIF in the pre-scan header.
// Inspect markers between scans too: progressive JPEGs may have several scans.
// Never change entropy bytes or remove a segment embedded after the first SOS.
function assertNoLateEncoderExif(b,scan,{allowTrailing=false,rejectLateMetadata=false}={}){
 const d=view(b);let p=scan,inScan=false,steps=0;
 while(p<b.length){
  if(inScan){while(p<b.length&&b[p]!==255)p++;}
  check(p<b.length&&b[p++]===255,'encoder-jpeg-marker');
  while(b[p]===255)p++;
  checked(b,p,1);const marker=b[p++];
  if(inScan&&(marker===0||(marker>=0xd0&&marker<=0xd7)))continue;
  inScan=false;
  if(marker===0xd9){check(allowTrailing||p===b.length,'encoder-jpeg-trailing-data');return b.length-p;}
  check(++steps<=MAX_BOXES&&marker!==0&&marker!==0xd8&&!(marker>=0xd0&&marker<=0xd7),'encoder-jpeg-marker');
  checked(b,p,2);const len=d.getUint16(p);check(len>=2,'encoder-jpeg-segment-length');checked(b,p,len);
  if(rejectLateMetadata)check(!((marker>=0xe0&&marker<=0xef)||marker===0xfe),'display-jpeg-late-metadata');
  if(marker===0xe1)check(text(b,p+2,Math.min(4,len-2))!=='Exif','encoder-exif-after-scan');
  p+=len;inScan=marker===0xda;
 }
 bad('encoder-jpeg-missing-eoi');
}
// The encoder-generated EXIF is never authoritative. Remove exactly its one
// structurally bounded APP1 segment and retain every other byte. TIFF contents
// of this discarded segment are deliberately not read or merged.
function removeEncoderExif(jpeg,parts){
 const segment=parts.segments.find(s=>s.exif);
 check(segment,'encoder-exif-segment-missing');
 return concat([jpeg.subarray(0,segment.start),jpeg.subarray(segment.end)]);
}
function webpExif(b,displayOnly=false){
 const d=view(b);check(b.length>=12&&text(b,0,4)==='RIFF'&&text(b,8,4)==='WEBP'&&d.getUint32(4,true)===b.length-8,'invalid-webp');
 let p=12,found=null,flags=null,n=0,images=0;
 while(p<b.length){checked(b,p,8);const tag=text(b,p,4),size=d.getUint32(p+4,true);checked(b,p+8,size+(size%2));if(tag==='VP8X'){check(size===10&&flags===null,'invalid-vp8x');flags=b[p+8];}
  if(displayOnly){
   check(!['EXIF','XMP ','ICCP'].includes(tag)&&!(tag==='VP8X'&&(flags&0x2c)),'display-metadata-present');
   check(['VP8X','VP8 ','VP8L','ALPH'].includes(tag)&&!(tag==='VP8X'&&(flags&~0x10)),'display-unsupported-chunk-or-flags');
   if(tag==='VP8 '||tag==='VP8L')images++;
  }
  if(tag==='EXIF'){check(found===null,'multiple-exif');found=b.subarray(p+8,p+8+size);}
  p+=8+size+(size%2);check(++n<=MAX_BOXES,'chunk-limit');
 }
 check(flags!==null?Boolean(flags&8)===(found!==null):found===null,'webp-exif-flag');if(displayOnly)check(images===1,'display-image-count');return found;
}
function crc32(b){let c=0xffffffff;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;}
function pngExif(b){
 check(equal(b.subarray(0,8),new Uint8Array([137,80,78,71,13,10,26,10])),'invalid-png');
 const d=view(b);let p=8,found=null,n=0;
 while(p<b.length){checked(b,p,12);const size=d.getUint32(p),tag=text(b,p+4,4);checked(b,p+8,size+4);const end=p+8+size;
  if(n===0)check(tag==='IHDR'&&size===13,'invalid-png-ihdr');
  if(tag==='eXIf'){check(found===null&&size<=LIMIT,'multiple-or-large-exif');check(crc32(b.subarray(p+4,end))===d.getUint32(end),'png-exif-crc');found=b.subarray(p+8,end);}
  p=end+4;check(++n<=MAX_BOXES,'chunk-limit');
  if(tag==='IEND'){check(size===0&&p===b.length,'invalid-png-end');return found;}
 }
 bad('missing-png-end');
}
// Minimal bounded ISO-BMFF parser for the primary still-image Exif item.
// Unsupported item layouts/relations fail closed instead of reporting no EXIF.
function heifExif(b){
 const d=view(b);let count=0;
 function integer(p,n,end=b.length){check(n>=0&&n<=8&&p+n<=end,'heif-integer-bounds');let v=0;for(let j=0;j<n;j++){v=v*256+b[p+j];check(Number.isSafeInteger(v),'heif-integer-overflow');}return v;}
 function boxes(start,end){const out=[];let p=start;while(p<end){check(end-p>=8&&++count<=MAX_BOXES,'heif-box-limit');
  let size=integer(p,4,end),head=8;const type=text(b,p+4,4);if(size===1){size=integer(p+8,8,end);head=16;}else if(size===0)size=end-p;
  check(size>=head&&size<=end-p,'heif-box-size');out.push({type,start:p+head,end:p+size});p+=size;
 }return out;}
 function one(list,type,required=true){const a=list.filter(x=>x.type===type);check(a.length<=1&&(!required||a.length===1),'heif-'+type);return a[0];}
 function full(x){check(x.end-x.start>=4,'heif-full-box');return {version:b[x.start],p:x.start+4,end:x.end};}
 const top=boxes(0,b.length),f=one(top,'ftyp');check(f.end-f.start>=8,'heif-ftyp');
 const brands=[text(b,f.start,4)];for(let p=f.start+8;p+4<=f.end;p+=4)brands.push(text(b,p,4));
 check(brands.some(x=>['heic','heix','hevc','hevx','mif1','avif'].includes(x)),'unsupported-heif-brand');
 const m=full(one(top,'meta'));check(m.version===0,'heif-meta-version');const children=boxes(m.p,m.end);
 const info=full(one(children,'iinf'));check(info.version===0||info.version===1,'heif-iinf-version');const countBytes=info.version===0?2:4,entries=boxes(info.p+countBytes,info.end);
 check(integer(info.p,countBytes,info.end)===entries.length,'heif-iinf-count');let exifId=null;const ids=new Set();
 for(const e of entries){check(e.type==='infe','heif-item-type');const t=full(e);check(t.version===2||t.version===3,'unsupported-heif-infe');const n=t.version===2?2:4,id=integer(t.p,n,t.end);check(!ids.has(id),'heif-duplicate-item');ids.add(id);check(t.p+n+6<=t.end,'heif-infe-bounds');
  if(text(b,t.p+n+2,4)==='Exif'){check(exifId===null,'ambiguous-heif-exif');exifId=id;}
 }
 if(exifId===null)return null;
 const primary=full(one(children,'pitm'));check(primary.version===0||primary.version===1,'heif-pitm-version');const primaryId=integer(primary.p,primary.version===0?2:4,primary.end);check(ids.has(primaryId)&&primaryId!==exifId,'heif-primary-item');
 const refs=full(one(children,'iref'));check(refs.version===0||refs.version===1,'heif-iref-version');const n=refs.version===0?2:4;
 const irefBoxes=boxes(refs.p,refs.end);
 const primaryDerived=new Set();
 for(const r of irefBoxes){
  if(r.type!=='dimg')continue;
  const id=integer(r.start,n,r.end),num=integer(r.start+n,2,r.end);
  if(r.start+n+2+num*n!==r.end)continue;
  for(let k=0;k<num;k++)if(integer(r.start+n+2+k*n,n,r.end)===primaryId)primaryDerived.add(id);
 }
 let referenceCount=0;
 for(const r of irefBoxes){if(r.type!=='cdsc')continue;const id=integer(r.start,n,r.end),num=integer(r.start+n,2,r.end);check(r.start+n+2+num*n===r.end,'heif-reference-bounds');if(id===exifId){const tos=[];for(let k=0;k<num;k++)tos.push(integer(r.start+n+2+k*n,n,r.end));check(tos.includes(primaryId)&&tos.every(t=>t===primaryId||primaryDerived.has(t)),'heif-exif-not-primary');referenceCount++;}}
 check(referenceCount===1,'heif-exif-relation');
 const l=full(one(children,'iloc'));check(l.version<=2,'heif-iloc-version');let p=l.p;
 const read=n=>{const v=integer(p,n,l.end);p+=n;return v;};const sizes=read(1),extra=read(1),offsetSize=sizes>>4,lengthSize=sizes&15,baseSize=extra>>4,indexSize=l.version?extra&15:0;
 for(const s of [offsetSize,lengthSize,baseSize,indexSize])check(s<=8,'heif-iloc-field-size');
 const itemCount=read(l.version<2?2:4);check(itemCount<=MAX_BOXES,'heif-item-limit');let parts=null,totalExtents=0;
 const idat=one(children,'idat',false),mdats=top.filter(x=>x.type==='mdat');
 for(let i=0;i<itemCount;i++){
  const id=read(l.version<2?2:4),method=l.version?read(2):0,dataRef=read(2),base=read(baseSize),num=read(2);
  totalExtents+=num;check(totalExtents<=MAX_BOXES,'heif-extent-limit');if(id===exifId){check(parts===null&&num>0&&num<=64&&dataRef===0&&(method===0||method===1)&&lengthSize>0,'unsupported-heif-exif-layout');parts=[];}
  for(let j=0;j<num;j++){
   if(l.version&&indexSize)read(indexSize);const off=read(offsetSize),length=read(lengthSize);
   if(id!==exifId)continue;const from=method===1?(check(idat,'heif-idat'),idat.start):0,to=method===1?idat.end:b.length;
   const start=from+base+off;check(Number.isSafeInteger(start)&&start>=from&&length>0&&length<=LIMIT+10&&start<=to-length,'heif-exif-extent');if(method===0)check(mdats.some(x=>start>=x.start&&start<=x.end-length),'heif-exif-outside-mdat');parts.push(b.subarray(start,start+length));
  }
 }
 check(p===l.end&&parts!==null,'heif-iloc-exif');const item=concat(parts,LIMIT+10);check(item.length>=12,'heif-exif-item');const start=4+view(item).getUint32(0);check(start<=item.length-8,'heif-tiff-offset');return item.subarray(start);
}
export function extractPhotoExif(source){
 const b=bytes(source);check(b.length>=12&&b.length<=MAX_SOURCE,'source-size');
 let format,tiff;
 if(b[0]===255&&b[1]===216){format='jpeg';tiff=jpegParts(b).tiff;}
 else if(text(b,0,4)==='RIFF'&&text(b,8,4)==='WEBP'){format='webp';tiff=webpExif(b);}
 else if(b[0]===137&&text(b,1,3)==='PNG'){format='png';tiff=pngExif(b);}
 else if(text(b,4,4)==='ftyp'){format='heif';tiff=heifExif(b);}
 else bad('unsupported-photo-format');
 const parsed=tiff===null?null:parseTiff(tiff);
 // Return explicitly scoped metadata, not source EXIF bytes or raw private previews.
 return {format,hasExif:parsed!==null,metadata:parsed,omitted:parsed?.omitted||[]};
}
// Private archival sidecar only. Return the exact TIFF bytes as delivered by the
// browser, including opaque tags and any embedded thumbnail. Never use this for
// public or guest display. No claim is made about external offsets or HEIF.
// Count only; never claim that a primary TIFF capture preserves appended data.
export function inspectPrivateJpegEnvelope(source){
 const b=bytes(source);check(b.length>=12&&b.length<=MAX_SOURCE,'source-size');
 check(b[0]===255&&b[1]===216,'private-sidecar-jpeg-only');
 const j=jpegParts(b),trailingBytes=assertNoLateEncoderExif(b,j.scan,{allowTrailing:true});
 if(j.tiff!==null)parseTiff(j.tiff);
 return {hasExif:j.tiff!==null,payloadBytes:j.tiff?.length??0,trailingBytes};
}
// Local display fallback only: remove APP metadata and comments, retaining
// minimal structural JFIF/Adobe headers. Reject APP2 (possible ICC/color or
// multi-picture data), unknown Adobe variants and any metadata after SOS.
export function cleanMetadataFreeDisplayJpeg(input,{width,height},{stripModerationIcc=false}={}){
 let iccSeen=false;
 const b=bytes(input);check(b.length<=2000000,'display-jpeg-size');
 const j=jpegParts(b);assertNoLateEncoderExif(b,j.scan,{rejectLateMetadata:true});
 check(j.width===width&&j.height===height,'display-jpeg-dimensions');
 const parts=[b.subarray(0,2)];let removed=0;
 for(const seg of j.segments){
  const marker=seg.marker,len=seg.end-seg.data;
  if(marker===0xe2){
   check(stripModerationIcc===true&&!iccSeen,'display-jpeg-app2-review-required');
   check(len>=146&&text(b,seg.data,12)==='ICC_PROFILE\0','display-jpeg-app2-review-required');
   check(b[seg.data+12]===1&&b[seg.data+13]===1,'display-jpeg-app2-review-required');
   const profile=b.subarray(seg.data+14,seg.end);
   const pv=new DataView(profile.buffer,profile.byteOffset,profile.byteLength);
   check(pv.getUint32(0)===profile.length&&text(profile,36,4)==='acsp','display-jpeg-app2-review-required');
   check(text(profile,16,4)==='RGB ','display-jpeg-app2-review-required');
   const tags=pv.getUint32(128);
   check(tags<=128&&132+tags*12<=profile.length,'display-jpeg-app2-review-required');
   for(let i=0;i<tags;i++){
    const at=132+i*12;
    const offset=pv.getUint32(at+4),size=pv.getUint32(at+8);
    check(offset>=132+tags*12&&offset%4===0&&size>=8&&offset<=profile.length&&size<=profile.length-offset,'display-jpeg-app2-review-required');
   }
   iccSeen=true;
   removed++;
   continue;
  }
  if(marker===0xe0&&len===14&&text(b,seg.data,5)==='JFIF\0'&&b[seg.data+12]===0&&b[seg.data+13]===0){parts.push(b.subarray(seg.start,seg.end));continue;}
  if(marker===0xee){check(len===12&&text(b,seg.data,5)==='Adobe','display-jpeg-adobe-review-required');parts.push(b.subarray(seg.start,seg.end));continue;}
  if((marker>=0xe0&&marker<=0xef)||marker===0xfe){removed++;continue;}
  parts.push(b.subarray(seg.start,seg.end));
 }
 parts.push(b.subarray(j.scan));const out=concat(parts);const read=jpegParts(out);
 check(read.tiff===null&&read.width===width&&read.height===height,'display-jpeg-verify');
 return {bytes:out,removedMetadata:{jpegSegments:removed}};
}
// Exact private byte ranges; the trailing bytes are opaque and never interpreted
// as a single image or forwarded to R2. The strict v1 function below is unchanged.
export function copyPrivateJpegSupplement(source){
 const b=bytes(source);check(b.length>=12&&b.length<=MAX_SOURCE,'source-size');
 check(b[0]===255&&b[1]===216,'private-sidecar-jpeg-only');
 const j=jpegParts(b),trailingBytes=assertNoLateEncoderExif(b,j.scan,{allowTrailing:true});
 if(j.tiff!==null)parseTiff(j.tiff);
 return {tiff:new Uint8Array(j.tiff||0),trailing:new Uint8Array(b.subarray(b.length-trailingBytes))};
}
export function copyPrivateJpegExifPayload(source){
 const b=bytes(source);check(b.length>=12&&b.length<=MAX_SOURCE,'source-size');
 check(b[0]===255&&b[1]===216,'private-sidecar-jpeg-only');
 const j=jpegParts(b);assertNoLateEncoderExif(b,j.scan);
 if(j.tiff===null)return null;
 parseTiff(j.tiff);return new Uint8Array(j.tiff);
}
function verify(source,out,width,height){
 for(const name of ['ifd0','exif','gps']){
  const want=source.dirs[name],got=out.dirs[name];
  check(want.length===got.length,'restore-tag-count');
  for(const e of want){const r=got.find(t=>t.tag===e.tag);check(r&&r.type===e.type&&r.count===e.count&&equal(r.raw,e.raw),'restore-tag-mismatch');}
 }
 check(out.orientation===1&&out.littleEndian===source.littleEndian,'restore-orientation');
 check(out.normalized[0x0100]===width&&out.normalized[0x0101]===height&&out.normalized[0xa002]===width&&out.normalized[0xa003]===height&&out.normalized[0xa001]===1,'restore-dimensions-or-color');
}
// Accept the actual compressed JPEG bytes, not a filename or declared MIME.
// Output dimensions are read from SOF; caller explicitly confirms pixel orientation
// and sRGB. Original metadata is parsed again from source, not caller-supplied tags.
export function restorePhotoExif(source,encodedJpeg,{pixelsNormalized=false,srgb=false,allowOmittedMetadata=false,replaceEncoderExif=false}={}){
 const extracted=extractPhotoExif(source);let jpeg=bytes(encodedJpeg);check(jpeg.length<=MAX_SOURCE,'output-size');
 let j=jpegParts(jpeg);const encoderExifRemoved=j.tiff!==null;
 check(!encoderExifRemoved||replaceEncoderExif===true,'encoded-jpeg-already-has-exif');
 check(pixelsNormalized===true&&srgb===true,'pixel-and-color-confirmation-required');
 check(!extracted.omitted.length||allowOmittedMetadata===true,'omitted-metadata-review-required');
 if(replaceEncoderExif===true)assertNoLateEncoderExif(jpeg,j.scan);
 if(encoderExifRemoved){
  jpeg=removeEncoderExif(jpeg,j);j=jpegParts(jpeg);
  check(j.tiff===null,'encoder-exif-removal-failed');
 }
 if(!extracted.hasExif)return {bytes:new Uint8Array(jpeg),hasExif:false,omitted:[],preservedTags:0,width:j.width,height:j.height,encoderExifRemoved};
 const tiff=buildTiff(extracted.metadata,{width:j.width,height:j.height,pixelsNormalized,srgb});
 const segment=new Uint8Array(4+6+tiff.length);segment.set([255,225]);view(segment).setUint16(2,segment.length-2);segment.set([69,120,105,102,0,0],4);segment.set(tiff,10);
 // APP0/JFIF should remain first where present.
 const at=j.segments[0]?.marker===0xe0?j.segments[0].end:2;
 const output=concat([jpeg.subarray(0,at),segment,jpeg.subarray(at)]);
 const restored=extractPhotoExif(output);verify(extracted.metadata,restored.metadata,j.width,j.height);
 return {bytes:output,hasExif:true,omitted:extracted.omitted,preservedTags:Object.values(extracted.metadata.dirs).reduce((n,a)=>n+a.length,0),width:j.width,height:j.height,encoderExifRemoved};
}

// Metadata gate only: image structure, moderation and byte limits remain separate.
export function assertMetadataFreeDisplayWebp(input){
 const b=bytes(input);check(b.length<=MAX_SOURCE,'source-size');webpExif(b,true);return true;
}
