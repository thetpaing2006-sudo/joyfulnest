import {extractPhotoExif} from './photo-exif.mjs';
// Pure archive projection. Not an authorization boundary or public endpoint.
export function photoDisplayMetadata(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length>2000000)return null;
 try{
 const r=extractPhotoExif(bytes);if(r.format!=='jpeg'||!r.hasExif)return null;
 const {dirs,littleEndian}=r.metadata;
 const ascii=(dir,tag)=>{const e=dirs[dir].find(x=>x.tag===tag);if(e?.type!==2||e.count!==e.raw.length||e.count>128||e.raw.at(-1)!==0)return null;let end=e.raw.length;while(end>0&&e.raw[end-1]===0)end--;const s=String.fromCharCode(...e.raw.subarray(0,end)).trim();return /^[\x20-\x7e]+$/.test(s)?s:null;};
 const out={};
 const date=ascii('exif',0x9003)||ascii('exif',0x9004)||ascii('ifd0',0x0132);
 const m=date?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
 if(m){const [,y,mo,d,h,mi,s]=m;const iso=`${y}-${mo}-${d}T${h}:${mi}:${s}Z`;const t=new Date(iso);if(Number(y)>=1&&Number.isFinite(+t)&&t.toISOString().slice(0,19)===iso.slice(0,19)){out.photoDate=`${y}-${mo}-${d}`;out.photoTime=`${h}:${mi}:${s}`;}}
 for(const [key,tag] of [['cameraMake',0x010f],['cameraModel',0x0110]]){const v=ascii('ifd0',tag);if(v)out[key]=v;}
 const e=dirs.exif.find(x=>x.tag===0x8827);if(e?.count===1&&((e.type===3&&e.raw.length===2)||(e.type===4&&e.raw.length===4))){const v=new DataView(e.raw.buffer,e.raw.byteOffset,e.raw.byteLength);const n=e.type===3?v.getUint16(0,littleEndian):v.getUint32(0,littleEndian);if(n>0&&n<10000000)out.iso=n;}
 return out;
 }catch{return null;}
}
