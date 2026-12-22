import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {copyPrivateJpegExifPayload} from '../assets/js/v8/photo-exif.mjs';
import {inspectPrivateJpegExifCapture,createPrivateJpegExifSidecar,verifyPrivateJpegExifSidecar} from '../assets/js/v8/photo-exif-sidecar.mjs';
import {extractPhotoExif,restorePhotoExif,assertMetadataFreeDisplayWebp,PhotoExifError} from '../assets/js/v8/photo-exif.mjs';
// Real 32x24 JPEG from a programmatically generated RGB gradient; its EXIF APP1
// was removed in the fixture generator. No personal image or GPS is used.
const JPEG=Buffer.from('/9j/4AAQSkZJRgABAQAASABIAAD/7QA4UGhvdG9zaG9wIDMuMAA4QklNBAQAAAAAAAA4QklNBCUAAAAAABDUHYzZjwCyBOmACZjs+EJ+/8AAEQgAGAAgAwEiAAIRAQMRAf/EAB8AAAEFAQEBAQEBAAAAAAAAAAABAgMEBQYHCAkKC//EALUQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+v/EAB8BAAMBAQEBAQEBAQEAAAAAAAABAgMEBQYHCAkKC//EALURAAIBAgQEAwQHBQQEAAECdwABAgMRBAUhMQYSQVEHYXETIjKBCBRCkaGxwQkjM1LwFWJy0QoWJDThJfEXGBkaJicoKSo1Njc4OTpDREVGR0hJSlNUVVZXWFlaY2RlZmdoaWpzdHV2d3h5eoKDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uLj5OXm5+jp6vLz9PX29/j5+v/bAEMAAgICAgICAwICAwUDAwMFBgUFBQUGCAYGBgYGCAoICAgICAgKCgoKCgoKCgwMDAwMDA4ODg4ODw8PDw8PDw8PD//bAEMBAgICBAQEBwQEBxALCQsQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEP/dAAQAAv/aAAwDAQACEQMRAD8A/HvSPA33f3f6V6lpHgb7v7v9K950jwN9393+leo6R4G+7+7/AErhwGceZ8vwL4pfD754NpHgb7v7v9K9S0jwN9393+le86R4G+7+7/SvUdI8Dfd/d/pX2mAzjzP7M4F8Uvh98//Q0dI8Dfd/d/pXqWkeBvu/u/0qfSO1epaP/DX5TgMVPuf5ycC8Q4r3feK+keBvu/u/0r1LSPA33f3f6VPo/wDDXqWkdVr7XAYmfc/svgXiHFe77x//2Q==','base64');
const WEBP=Buffer.from('UklGRjIAAABXRUJQVlA4ICYAAABQAQCdASoIAAYAAUAmJQBOgCgAAP7v/cJ2rY+TH6Fesvvpi4AAAA==','base64');
const size={1:1,2:1,3:2,4:4,5:8,7:1};
const be=(v,n=4)=>{const b=Buffer.alloc(n);b.writeUIntBE(v,0,n);return b;};
function fixture(le=true,{badDenominator=false,badPointer=false,unknownType=false,thumbnail=true}={}){
 const u16=v=>{const b=Buffer.alloc(2);le?b.writeUInt16LE(v):b.writeUInt16BE(v);return b;};
 const u32=v=>{const b=Buffer.alloc(4);le?b.writeUInt32LE(v):b.writeUInt32BE(v);return b;};
 const text=v=>Buffer.from(v+'\0');const rational=(...pairs)=>Buffer.concat(pairs.flatMap(([a,b])=>[u32(a),u32(b)]));
 const e=(tag,type,raw)=>({tag,type,raw,count:raw.length/(size[type]||1)});
 const a=[e(0x0100,4,u32(4032)),e(0x0101,4,u32(3024)),e(0x010f,2,text('Fixture Camera')),e(0x0110,2,text('Fixture Model')),e(0x0112,3,u16(6)),e(0x0132,2,text('2026:12:20 08:15:00')),e(0x8769,4,u32(0)),e(0x8825,4,u32(0))];
 const ex=[e(0x829a,5,rational([1,badDenominator?0:250])),e(0x829d,5,rational([18,10])),e(0x8827,3,u16(100)),e(0x9003,2,text('2026:12:20 08:15:00')),e(0x9004,2,text('2026:12:20 08:15:00')),e(0x9011,2,text('+06:30')),e(0x9291,2,text('123')),e(0x927c,7,Buffer.from('PRIVATE-MAKERNOTE-OFFSET-BLOCK')),e(0xa001,3,u16(65535)),e(0xa002,4,u32(4032)),e(0xa003,4,u32(3024)),e(0xa434,2,text('Fixture Lens'))];
 const gps=[e(0,1,Buffer.from([2,3,0,0])),e(1,2,text('N')),e(2,5,rational([10,1],[20,1],[30,1])),e(3,2,text('E')),e(4,5,rational([20,1],[10,1],[0,1])),e(5,1,Buffer.from([0])),e(6,5,rational([42,1]))];
 if(unknownType)ex.push(e(0xc001,99,Buffer.from([1])));
 const dirs=[a,ex,gps],offsets=[];let pos=8;
 for(const d of dirs){d.sort((x,y)=>x.tag-y.tag);offsets.push(pos);pos+=6+12*d.length;}
 a.find(x=>x.tag===0x8769).raw=u32(badPointer?0:offsets[1]);a.find(x=>x.tag===0x8825).raw=u32(offsets[2]);
 const tail=pos;for(const d of dirs)for(const x of d)if(x.raw.length>4)pos+=x.raw.length+(x.raw.length%2);
 const thumbnailAt=pos;if(thumbnail)pos+=6+25;
 const b=Buffer.alloc(pos);b.write(le?'II':'MM');u16(42).copy(b,2);u32(8).copy(b,4);let data=tail;
 dirs.forEach((d,idx)=>{let p=offsets[idx];u16(d.length).copy(b,p);p+=2;
  for(const x of d){u16(x.tag).copy(b,p);u16(x.type).copy(b,p+2);u32(x.count).copy(b,p+4);
   if(x.raw.length<=4)x.raw.copy(b,p+8);else{u32(data).copy(b,p+8);x.raw.copy(b,data);data+=x.raw.length+(x.raw.length%2);}p+=12;
  }
  if(idx===0&&thumbnail){u32(thumbnailAt).copy(b,p);Buffer.from('PRIVATE-EMBEDDED-THUMBNAIL').copy(b,thumbnailAt+6);}
 });
 return b;
}
function jpeg(tiff){const data=Buffer.concat([Buffer.from('Exif\0\0'),tiff]);return Buffer.concat([JPEG.subarray(0,2),Buffer.from([255,225]),be(data.length+2,2),data,JPEG.subarray(2)]);}
function chunk(tag,data){const n=Buffer.alloc(4);n.writeUInt32LE(data.length);return Buffer.concat([Buffer.from(tag),n,data,...(data.length%2?[Buffer.alloc(1)]:[])]);}
function webp(tiff,tag='EXIF'){
 const vp8x=Buffer.alloc(10);vp8x[0]=tag==='EXIF'?8:tag==='XMP '?4:32;vp8x[4]=7;vp8x[7]=5;
 const body=Buffer.concat([Buffer.from('WEBP'),chunk('VP8X',vp8x),WEBP.subarray(12),chunk(tag,tiff)]),n=Buffer.alloc(4);n.writeUInt32LE(body.length);
 return Buffer.concat([Buffer.from('RIFF'),n,body]);
}
const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
function pngChunk(tag,data){const b=Buffer.concat([Buffer.from(tag),data]);return Buffer.concat([be(data.length),b,be(crc(b))]);}
function png(tiff){const h=Buffer.alloc(13);h.writeUInt32BE(32);h.writeUInt32BE(24,4);h[8]=8;h[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',h),...(tiff?[pngChunk('eXIf',tiff)]:[]),pngChunk('IEND',Buffer.alloc(0))]);}
const box=(type,...parts)=>{const body=Buffer.concat(parts);return Buffer.concat([be(body.length+8),Buffer.from(type),body]);};
const full=(type,v,...parts)=>box(type,Buffer.from([v,0,0,0]),...parts);
function heif(tiff,{method=0,wrongReference=false,duplicate=false,missingRef=false,badExtent=false,offsetHeader=6}={}){
 const ftyp=box('ftyp',Buffer.from('heic'),be(0),Buffer.from('mif1'));
 const infe=(id,type)=>full('infe',2,be(id,2),be(0,2),Buffer.from(type+'\0'));
 const entries=[infe(1,'hvc1'),infe(2,'Exif'),...(duplicate?[infe(3,'Exif')]:[])];
 const iinf=full('iinf',0,be(entries.length,2),...entries);
 const pitm=full('pitm',0,be(1,2));
 const iref=full('iref',0,box('cdsc',be(2,2),be(1,2),be(wrongReference?3:1,2)));
 const item=Buffer.concat([be(offsetHeader),offsetHeader===6?Buffer.from('Exif\0\0'):Buffer.alloc(0),tiff]);
 const iloc=off=>full('iloc',1,Buffer.from([0x44,0]),be(1,2),be(2,2),be(method,2),be(0,2),be(1,2),be(off),be(badExtent?item.length+999:item.length));
 const meta=off=>full('meta',0,pitm,iinf,...(missingRef?[]:[iref]),iloc(off),...(method===1?[box('idat',item)]:[]));
 return method===1?Buffer.concat([ftyp,meta(0)]):Buffer.concat([ftyp,meta(ftyp.length+meta(0).length+8),box('mdat',item)]);
}
function fields(r){const tags={};for(const [name,entries] of Object.entries(r.metadata.dirs))for(const e of entries)tags[name+':'+e.tag.toString(16)]=[e.type,e.count,Buffer.from(e.raw).toString('hex')];return tags;}
function val(r,dir,tag){return r.metadata.dirs[dir].find(x=>x.tag===tag);}
for(const le of [true,false])test('JPEG EXIF round-trip '+(le?'little':'big')+' endian: capture, GPS, lens and normalized dimensions',()=>{
 const source=jpeg(fixture(le)),before=extractPhotoExif(source);
 assert.equal(before.metadata.orientation,6);
 assert.equal(Buffer.from(val(before,'exif',0x9003).raw).toString(),'2026:12:20 08:15:00\0');
 assert.equal(Buffer.from(val(before,'ifd0',0x010f).raw).toString(),'Fixture Camera\0');
 assert.equal(Buffer.from(val(before,'exif',0xa434).raw).toString(),'Fixture Lens\0');
 const result=restorePhotoExif(source,JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true});
 const after=extractPhotoExif(result.bytes);assert.deepEqual(fields(after),fields(before));assert.equal(after.metadata.orientation,1);
 for(const tag of [0x0100,0xa002])assert.equal(after.metadata.normalized[tag],32);
 for(const tag of [0x0101,0xa003])assert.equal(after.metadata.normalized[tag],24);
 assert.equal(after.metadata.normalized[0xa001],1);
 assert.equal(result.preservedTags,Object.keys(fields(before)).length);assert.ok(result.preservedTags>=18);assert.ok(result.omitted.some(x=>x.tag===0x927c));assert.ok(result.omitted.some(x=>x.directory==='thumbnail'));
 assert.equal(Buffer.from(result.bytes).includes(Buffer.from('PRIVATE-')),false);
 // Verify exact original compressed scan bytes are retained after APP1 insertion.
 assert.ok(Buffer.from(result.bytes).subarray(-100).equals(JPEG.subarray(-100)));
});
for(const [name,wrap] of [['WebP',webp],['PNG',png],['HEIF mdat',t=>heif(t)],['HEIF idat',t=>heif(t,{method:1})],['HEIF zero TIFF offset',t=>heif(t,{offsetHeader:0})]])test(name+' EXIF extraction and JPEG restoration',()=>{
 const tiff=fixture(),input=wrap(tiff);const before=extractPhotoExif(input);
 const out=restorePhotoExif(input,JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true});
 assert.deepEqual(fields(extractPhotoExif(out.bytes)),fields(before));assert.equal(out.hasExif,true);
});
test('metadata-free inputs: JPEG and WebP and PNG remain metadata-free, no synthetic GPS or date',()=>{
 for(const source of [JPEG,WEBP,png(null)]){
  assert.equal(extractPhotoExif(source).hasExif,false);
  const out=restorePhotoExif(source,JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true});
  assert.equal(out.hasExif,false);assert.deepEqual(Buffer.from(out.bytes),JPEG);
 }
});
test('R2 derivative metadata gate rejects EXIF, XMP, ICC and malformed lengths',()=>{
 assert.equal(assertMetadataFreeDisplayWebp(WEBP),true);
 for(const tag of ['EXIF','XMP ','ICCP'])assert.throws(()=>assertMetadataFreeDisplayWebp(webp(fixture(),tag)),/display-metadata-present/);
 assert.throws(()=>assertMetadataFreeDisplayWebp(WEBP.subarray(0,-1)),PhotoExifError);
});
test('corrupt TIFF, invalid GPS rational, unknown TIFF type and malformed container fail closed',()=>{
 for(const t of [fixture(true,{badDenominator:true}),fixture(true,{badPointer:true}),fixture(true,{unknownType:true}),Buffer.from('broken')]){
  assert.throws(()=>restorePhotoExif(jpeg(t),JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true}),PhotoExifError);
 }
 const duplicate=jpeg(fixture());const second=Buffer.concat([duplicate.subarray(0,duplicate.length-JPEG.length+2),duplicate.subarray(2)]);
 assert.throws(()=>extractPhotoExif(second),/multiple-exif/);
 const pngBroken=png(fixture());pngBroken[60]^=1;assert.throws(()=>extractPhotoExif(pngBroken),/png-exif-crc/);
 const webpBroken=webp(fixture());webpBroken[20]=0;assert.throws(()=>extractPhotoExif(webpBroken),/webp-exif-flag/);
});
test('HEIF ambiguous/foreign/missing reference and bad extent fail closed',()=>{
 for(const options of [{wrongReference:true},{missingRef:true},{duplicate:true},{badExtent:true},{method:2}])assert.throws(()=>extractPhotoExif(heif(fixture(),options)),PhotoExifError);
});
test('orientation and color ownership explicit, output must be real JPEG without old EXIF',()=>{
 const source=jpeg(fixture());
 for(const opt of [{},{pixelsNormalized:true},{srgb:true}])assert.throws(()=>restorePhotoExif(source,JPEG,opt),/confirmation-required/);
 assert.throws(()=>restorePhotoExif(source,source,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true}),/already-has-exif/);
 assert.throws(()=>restorePhotoExif(source,WEBP,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true}),PhotoExifError);
});

test('unknown or opaque EXIF omissions require explicit review before restoration',()=>{
 const input=jpeg(fixture());
 assert.throws(()=>restorePhotoExif(input,JPEG,{pixelsNormalized:true,srgb:true}),/omitted-metadata-review-required/);
 const approved=restorePhotoExif(input,JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true});
 assert.deepEqual(approved.omitted,extractPhotoExif(input).omitted);
});

test('08A3R1 explicit encoder EXIF replacement uses original tags, not encoder tags or thumbnail',()=>{
 const source=jpeg(fixture(false)),encoded=jpeg(fixture(true));
 const options={pixelsNormalized:true,srgb:true,allowOmittedMetadata:true,replaceEncoderExif:true};
 const actual=restorePhotoExif(source,encoded,options);
 const expected=restorePhotoExif(source,JPEG,options);
 assert.equal(actual.encoderExifRemoved,true);
 assert.equal(expected.encoderExifRemoved,false);
 assert.deepEqual(actual.bytes,expected.bytes);
 assert.deepEqual(fields(extractPhotoExif(actual.bytes)),fields(extractPhotoExif(source)));
 assert.equal(extractPhotoExif(actual.bytes).metadata.orientation,1);
 assert.equal(extractPhotoExif(actual.bytes).metadata.littleEndian,false);
 assert.deepEqual(actual.omitted,extractPhotoExif(source).omitted);
 assert.throws(()=>restorePhotoExif(source,encoded,{...options,allowOmittedMetadata:false}),/omitted-metadata-review-required/);
});
test('08A3R1 encoder EXIF on metadata-free source is removed without inventing capture data',()=>{
 const encoded=jpeg(fixture());
 const result=restorePhotoExif(JPEG,encoded,{pixelsNormalized:true,srgb:true,replaceEncoderExif:true});
 assert.equal(result.encoderExifRemoved,true);assert.equal(result.hasExif,false);
 assert.deepEqual(Buffer.from(result.bytes),JPEG);assert.equal(extractPhotoExif(result.bytes).hasExif,false);
});
test('08A3R1 strip only bounded EXIF, preserve non-EXIF APP1 and encoded scan bytes',()=>{
 const xmp=Buffer.from('http://ns.adobe.com/xap/1.0/\0synthetic');
 const segment=Buffer.concat([Buffer.from([255,225]),be(xmp.length+2,2),xmp]);
 const noExif=Buffer.concat([JPEG.subarray(0,2),segment,JPEG.subarray(2)]);
 const exif=jpeg(fixture());
 const encoded=Buffer.concat([exif.subarray(0,2),segment,exif.subarray(2)]);
 const opt={pixelsNormalized:true,srgb:true,replaceEncoderExif:true,allowOmittedMetadata:true};
 const source=jpeg(fixture(false));
 assert.deepEqual(restorePhotoExif(source,encoded,opt).bytes,restorePhotoExif(source,noExif,opt).bytes);
});
test('08A3R1 duplicate, malformed or late encoder EXIF and appended data fail closed',()=>{
 const exif=jpeg(fixture()),segment=exif.subarray(2,exif.length-JPEG.length+2);
 const opt={pixelsNormalized:true,srgb:true,replaceEncoderExif:true,allowOmittedMetadata:true};
 const duplicated=Buffer.concat([exif.subarray(0,2),segment,exif.subarray(2)]);
 assert.throws(()=>restorePhotoExif(JPEG,duplicated,opt),/multiple-exif/);
 const malformed=Buffer.from(exif);malformed[10]=1;
 assert.throws(()=>restorePhotoExif(JPEG,malformed,opt),/invalid-app1-exif/);
 const late=Buffer.concat([JPEG.subarray(0,-2),segment,JPEG.subarray(-2)]);
 assert.throws(()=>restorePhotoExif(JPEG,late,opt),/encoder-exif-after-scan/);
 const appended=Buffer.concat([JPEG,Buffer.from([255,217])]);
 assert.throws(()=>restorePhotoExif(JPEG,appended,opt),/encoder-jpeg-trailing-data/);
});

// 08A.4: exact private sidecar bytes, using synthetic metadata only.
const sidecarOpt={cryptoProvider:webcrypto};
function sidecarInputs(le=true){
 const raw=fixture(le),src=jpeg(raw),out=restorePhotoExif(src,JPEG,{pixelsNormalized:true,srgb:true,allowOmittedMetadata:true}).bytes;
 return {raw,src,out};
}
for(const le of [true,false])test('08A4 private payload byte-exact round-trip; maker note and thumbnail '+(le?'LE':'BE'),async()=>{
 const {raw,src,out}=sidecarInputs(le);
 const capture=copyPrivateJpegExifPayload(src);
 assert.deepEqual(Buffer.from(capture),raw);
 assert.equal(Buffer.from(capture).includes(Buffer.from('PRIVATE-MAKERNOTE')),true);
 assert.equal(Buffer.from(capture).includes(Buffer.from('PRIVATE-EMBEDDED-THUMB')),true);
 assert.equal(Buffer.from(out).includes(Buffer.from('PRIVATE-')),false);
 const data=await createPrivateJpegExifSidecar(src,out,sidecarOpt);
 const verified=await verifyPrivateJpegExifSidecar(data,out,{...sidecarOpt,source:src});
 assert.equal(verified.sourceVerified,true);assert.equal(verified.payloadBytes,raw.length);
 assert.equal(verified.sidecarBytes,raw.length+116);assert.deepEqual(Buffer.from(verified.rawExifBytes),raw);
 capture.fill(0);assert.deepEqual(Buffer.from(copyPrivateJpegExifPayload(src)),raw);
});
test('08A4 metadata-free input creates no sidecar or invented EXIF',async()=>{
 assert.equal(copyPrivateJpegExifPayload(JPEG),null);
 assert.equal(await createPrivateJpegExifSidecar(JPEG,JPEG,sidecarOpt),null);
 assert.deepEqual(inspectPrivateJpegExifCapture(JPEG),{hasExif:false,payloadBytes:0,copyVerified:true});
});
test('08A4 capture diagnostic reports only byte count, not metadata contents',()=>{
 const {raw,src}=sidecarInputs();
 assert.deepEqual(inspectPrivateJpegExifCapture(src),{hasExif:true,payloadBytes:raw.length,copyVerified:true});
});
test('08A4 reject other source/archive association at creation',async()=>{
 const {src}=sidecarInputs();const {out}=sidecarInputs(false);
 await assert.rejects(createPrivateJpegExifSidecar(src,out,sidecarOpt),/archive-source-exif-mismatch/);
 await assert.rejects(createPrivateJpegExifSidecar(src,JPEG,sidecarOpt),/archive-source-exif-mismatch/);
});
test('08A4 detects modified payload, archive or source',async()=>{
 const {src,out}=sidecarInputs(),data=await createPrivateJpegExifSidecar(src,out,sidecarOpt);
 const corrupt=new Uint8Array(data);corrupt[corrupt.length-1]^=1;
 await assert.rejects(verifyPrivateJpegExifSidecar(corrupt,out,sidecarOpt),/payload-hash-mismatch/);
 const other=new Uint8Array(out);other[other.length-3]^=1;
 await assert.rejects(verifyPrivateJpegExifSidecar(data,other,sidecarOpt),/archive-hash-mismatch/);
 const altered=new Uint8Array(src);altered[altered.length-3]^=1;
 await assert.rejects(verifyPrivateJpegExifSidecar(data,out,{...sidecarOpt,source:altered}),/source-hash-mismatch/);
});
test('08A4 strict bounded header, source JPEG only, duplicate EXIF rejected',async()=>{
 const {src,out}=sidecarInputs(),data=await createPrivateJpegExifSidecar(src,out,sidecarOpt);
 const wrongMagic=new Uint8Array(data);wrongMagic[0]=0;
 await assert.rejects(verifyPrivateJpegExifSidecar(wrongMagic,out,sidecarOpt),/invalid-header/);
 await assert.rejects(verifyPrivateJpegExifSidecar(data.subarray(0,data.length-1),out,sidecarOpt),/length-mismatch/);
 assert.throws(()=>copyPrivateJpegExifPayload(WEBP),/private-sidecar-jpeg-only/);
 const exif=src.subarray(2,src.length-JPEG.length+2);
 assert.throws(()=>copyPrivateJpegExifPayload(Buffer.concat([src.subarray(0,2),exif,src.subarray(2)])),/multiple-exif/);
});
test('08A4 requires secure SHA-256; no insecure silent fallback; retrieval without original is scoped',async()=>{
 const {raw,src,out}=sidecarInputs();
 await assert.rejects(createPrivateJpegExifSidecar(src,out,{cryptoProvider:{}}),/secure-sha256-required/);
 const data=await createPrivateJpegExifSidecar(src,out,sidecarOpt);
 const readback=await verifyPrivateJpegExifSidecar(data,out,sidecarOpt);
 assert.equal(readback.sourceVerified,false);assert.deepEqual(Buffer.from(readback.rawExifBytes),raw);
});
test('08A5R2 source trailing JPEG data reported without claiming verified sidecar',async()=>{
 const {src,out}=sidecarInputs(),extra=Buffer.concat([src,JPEG]);
 const detail=inspectPrivateJpegExifCapture(extra);
 assert.equal(detail.trailingBytes,JPEG.length);assert.equal(detail.hasExif,true);assert.equal(detail.copyVerified,false);
 await assert.rejects(createPrivateJpegExifSidecar(extra,out,sidecarOpt),/encoder-jpeg-trailing-data/);
});
test('08A5R2 fallback sanitizer strips EXIF and private APP13 without re-encoding scan',async()=>{
 const {cleanMetadataFreeDisplayJpeg}=await import('../assets/js/v8/photo-exif.mjs');
 const input=jpeg(fixture()),r=cleanMetadataFreeDisplayJpeg(input,{width:32,height:24});
 assert.equal(extractPhotoExif(r.bytes).hasExif,false);assert.equal(Buffer.from(r.bytes).includes(Buffer.from('PRIVATE-')),false);
 assert.ok(Buffer.from(r.bytes).subarray(-100).equals(JPEG.subarray(-100)));
 const icc=Buffer.concat([JPEG.subarray(0,2),Buffer.from([255,226,0,4,0,0]),JPEG.subarray(2)]);
 assert.throws(()=>cleanMetadataFreeDisplayJpeg(icc,{width:32,height:24}),/app2-review-required/);
 const comment=Buffer.concat([JPEG.subarray(0,-2),Buffer.from([255,254,0,4,65,66]),JPEG.subarray(-2)]);
 assert.throws(()=>cleanMetadataFreeDisplayJpeg(comment,{width:32,height:24}),/late-metadata/);
});
test('08A5R3 private v2 preserves exact TIFF and opaque suffix, strict v1 unchanged',async()=>{
 const {createPrivateJpegSupplement,verifyPrivateJpegSupplement,inspectPrivateJpegSupplement}=await import('../assets/js/v8/photo-original-supplement.mjs');
 const {src,out,raw}=sidecarInputs(),compound=Buffer.concat([src,JPEG]);
 const stats=inspectPrivateJpegSupplement(compound);
 assert.deepEqual(stats,{payloadBytes:raw.length,trailingBytes:JPEG.length,copyVerified:true,hashVerified:false});
 const data=await createPrivateJpegSupplement(compound,out,sidecarOpt);
 const verified=await verifyPrivateJpegSupplement(data,out,{...sidecarOpt,source:compound});
 assert.equal(verified.sourceVerified,true);assert.deepEqual(Buffer.from(verified.rawExifBytes),raw);
 assert.deepEqual(Buffer.from(verified.rawTrailingBytes),JPEG);assert.equal(data.length,152+raw.length+JPEG.length);
 const altered=new Uint8Array(data);altered[altered.length-1]^=1;
 await assert.rejects(verifyPrivateJpegSupplement(altered,out,sidecarOpt),/trailing-hash-mismatch/);
 await assert.rejects(createPrivateJpegExifSidecar(compound,out,sidecarOpt),/encoder-jpeg-trailing-data/);
});
test('08A5R3 no-EXIF compound preserves tail; no-supplement source stays null',async()=>{
 const {createPrivateJpegSupplement,verifyPrivateJpegSupplement}=await import('../assets/js/v8/photo-original-supplement.mjs');
 const src=Buffer.concat([JPEG,JPEG]),data=await createPrivateJpegSupplement(src,JPEG,sidecarOpt);
 const verified=await verifyPrivateJpegSupplement(data,JPEG,{source:src,...sidecarOpt});
 assert.equal(verified.payloadBytes,0);assert.deepEqual(Buffer.from(verified.rawTrailingBytes),JPEG);
 assert.equal(await createPrivateJpegSupplement(JPEG,JPEG,sidecarOpt),null);
 await assert.rejects(createPrivateJpegSupplement(src,JPEG,{cryptoProvider:{}}),/secure-sha256-required/);
});
