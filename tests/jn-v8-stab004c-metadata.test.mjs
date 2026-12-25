import test from 'node:test';
import assert from 'node:assert/strict';
import {photoDisplayMetadata} from '../assets/js/v8/photo-display-metadata.mjs';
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

for(const le of [true,false])test('allowlisted metadata only '+le,()=>assert.deepEqual(photoDisplayMetadata(jpeg(fixture(le))),{photoDate:'2026-12-20',photoTime:'08:15:00',cameraMake:'Fixture Camera',cameraModel:'Fixture Model',iso:100}));
test('missing and malformed fail closed',()=>{assert.equal(photoDisplayMetadata(JPEG),null);assert.equal(photoDisplayMetadata(new Uint8Array(4)),null);assert.equal(photoDisplayMetadata(new Uint8Array(2000001)),null);});
test('trailing NUL padding and CreateDate/DateTime fallbacks work',()=>{
 const mk=(hasOrig,hasCreate,pad)=>{
  const u16=v=>{const b=Buffer.alloc(2);b.writeUInt16LE(v);return b;};
  const u32=v=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return b;};
  const txt=v=>Buffer.from(v+(pad?'\0\0':'\0'));
  const e=(tag,type,raw)=>({tag,type,raw,count:raw.length/(size[type]||1)});
  const a=[e(0x010f,2,txt('Apple')),e(0x0110,2,txt('iPhone 16')),e(0x0132,2,txt('2026:11:10 09:30:00')),e(0x8769,4,u32(0))];
  const ex=[e(0x8827,3,u16(400))];
  if(hasOrig)ex.push(e(0x9003,2,txt('2026:12:20 08:15:00')));
  if(hasCreate)ex.push(e(0x9004,2,txt('2026:11:15 10:45:00')));
  const dirs=[a,ex],offsets=[];let pos=8;
  for(const d of dirs){d.sort((x,y)=>x.tag-y.tag);offsets.push(pos);pos+=6+12*d.length;}
  a.find(x=>x.tag===0x8769).raw=u32(offsets[1]);
  const tail=pos;for(const d of dirs)for(const x of d)if(x.raw.length>4)pos+=x.raw.length+(x.raw.length%2);
  const b=Buffer.alloc(pos);b.write('II');u16(42).copy(b,2);u32(8).copy(b,4);let data=tail;
  dirs.forEach((d,idx)=>{let p=offsets[idx];u16(d.length).copy(b,p);p+=2;for(const x of d){u16(x.tag).copy(b,p);u16(x.type).copy(b,p+2);u32(x.count).copy(b,p+4);if(x.raw.length<=4)x.raw.copy(b,p+8);else{u32(data).copy(b,p+8);x.raw.copy(b,data);data+=x.raw.length+(x.raw.length%2);}p+=12;}});
  return jpeg(b);
 };
 assert.deepEqual(photoDisplayMetadata(mk(true,true,true)),{photoDate:'2026-12-20',photoTime:'08:15:00',cameraMake:'Apple',cameraModel:'iPhone 16',iso:400});
 assert.deepEqual(photoDisplayMetadata(mk(false,true,true)),{photoDate:'2026-11-15',photoTime:'10:45:00',cameraMake:'Apple',cameraModel:'iPhone 16',iso:400});
 assert.deepEqual(photoDisplayMetadata(mk(false,false,true)),{photoDate:'2026-11-10',photoTime:'09:30:00',cameraMake:'Apple',cameraModel:'iPhone 16',iso:400});
});
