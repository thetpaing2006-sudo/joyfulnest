/* JN-V8-004A: balanced photo transport validation (no storage or HTTP side effects). */
export const HUB_PHOTO_LIMITS=Object.freeze({count:9,dimension:1280,targetBytes:200000,maxBytes:250000,totalBytes:2250000,concurrency:2,captionLength:300,sourceBytes:20*1024*1024});
const bad=message=>{throw new TypeError(message);};
function bytesOf(input){
 if(input instanceof ArrayBuffer)return new Uint8Array(input);
 if(ArrayBuffer.isView(input))return new Uint8Array(input.buffer,input.byteOffset,input.byteLength);
 return bad('Photo must be bytes');
}
// Validates container, declared dimensions and allowed chunks. It is not a full image decoder or moderation engine.
export function validateHubPhoto(input,mime='image/webp'){
 const b=bytesOf(input),n=b.length,L=HUB_PHOTO_LIMITS;
 if(mime!=='image/webp'||n<20||n>L.maxBytes)bad('Invalid photo MIME or size');
 const v=new DataView(b.buffer,b.byteOffset,n),tag=i=>String.fromCharCode(...b.subarray(i,i+4));
 if(tag(0)!=='RIFF'||tag(8)!=='WEBP'||v.getUint32(4,true)!==n-8)bad('Invalid WebP container');
 let pos=12,w=0,h=0,canvas=null,alpha=false,image=false,kind='',chunks=0;
 const dim=(x,y)=>{if(!x||!y||x>L.dimension||y>L.dimension)bad('Photo dimensions exceed limit');};
 while(pos<n){
  if(pos+8>n)bad('Truncated WebP chunk');
  const k=tag(pos),size=v.getUint32(pos+4,true),start=pos+8,end=start+size,padded=end+(size&1);
  if(padded>n||(size&1&&b[end]!==0))bad('Invalid WebP chunk length or padding');
  if(k==='VP8X'){
   if(chunks||canvas||size!==10||(b[start]&~0x10)||b[start+1]||b[start+2]||b[start+3])bad('Unsupported extended WebP flags');
   const u24=i=>b[i]+256*b[i+1]+65536*b[i+2];
   canvas=[u24(start+4)+1,u24(start+7)+1,b[start]&0x10];dim(canvas[0],canvas[1]);
  }else if(k==='ALPH'){
   if(!canvas||!canvas[2]||alpha||image||size<1)bad('Invalid alpha chunk');alpha=true;
  }else if(k==='VP8 '){
   if(image||size<10||(b[start]&1)||b[start+3]!==0x9d||b[start+4]!==1||b[start+5]!==0x2a)bad('Invalid VP8 key frame');
   w=v.getUint16(start+6,true)&0x3fff;h=v.getUint16(start+8,true)&0x3fff;dim(w,h);image=true;kind=k;
  }else if(k==='VP8L'){
   if(image||alpha||size<5||b[start]!==0x2f)bad('Invalid VP8L header');
   const bits=v.getUint32(start+1,true);if(bits>>>29)bad('Unsupported VP8L version');
   w=(bits&0x3fff)+1;h=((bits>>>14)&0x3fff)+1;dim(w,h);image=true;kind=k;
  }else bad('Forbidden WebP chunk: '+k);
  chunks++;pos=padded;
 }
 if(!image||pos!==n||canvas&&(canvas[0]!==w||canvas[1]!==h)||alpha&&kind!=='VP8 ')bad('Invalid image dimensions or chunks');
 return Object.freeze({mime,width:w,height:h,bytes:n});
}
export function validateHubPhotoBatch(photos){
 if(!Array.isArray(photos)||photos.length<1||photos.length>HUB_PHOTO_LIMITS.count)bad('Invalid photo count');
 let total=0;
 const normalized=photos.map(p=>{
  if(!p||typeof p.caption!=='string'||p.caption.length>HUB_PHOTO_LIMITS.captionLength)bad('Invalid photo caption');
  if(p.mime!=='image/webp')bad('Invalid photo MIME');
  const meta=validateHubPhoto(p.bytes,p.mime);total+=meta.bytes;
  if(total>HUB_PHOTO_LIMITS.totalBytes)bad('Post photos exceed total byte limit');
  return {...meta,caption:p.caption};
 });
 return {photos:normalized,totalBytes:total};
}
