/* Local-only photo processing. No original bytes sent or stored. */
(() => {

function clean(buffer) {
  const v = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const tag = i => String.fromCharCode(...bytes.slice(i,i+4));

  if (bytes.length < 12 || tag(0) !== 'RIFF' ||
      tag(8) !== 'WEBP' ||
      v.getUint32(4,true)+8 !== bytes.length)
    throw Error('Invalid WebP');

  const parts = [];
  let i = 12, total = 12, images = 0;

  while (i < bytes.length) {
    if (i+8 > bytes.length)
      throw Error('Invalid chunk');

    const kind = tag(i);
    const n = v.getUint32(i+4,true);
    const end = i+8+n+(n%2);

    if (end > bytes.length)
      throw Error('Invalid chunk length');

    if (['ICCP','EXIF','XMP '].includes(kind)) {
      i = end;
      continue;
    }

    if (!['VP8 ','VP8L','VP8X','ALPH'].includes(kind))
      throw Error('Unsupported WebP chunk: '+kind);

    const part = bytes.slice(i,end);

    if (kind === 'VP8X') {
      if (n !== 10 || (part[8] & 0x02))
        throw Error('Invalid or animated WebP');
      part[8] &= 0x10;
    }

    if (kind === 'VP8 ' || kind === 'VP8L')
      images++;

    parts.push(part);
    total += part.length;
    i = end;
  }

  if (images !== 1)
    throw Error('Invalid image count');

  const out = new Uint8Array(total);
  out.set(bytes.slice(0,12));
  new DataView(out.buffer).setUint32(4,total-8,true);

  let offset = 12;
  for (const part of parts) {
    out.set(part,offset);
    offset += part.length;
  }

  return new Blob([out],{type:'image/webp'});
}

const isHeic=file=>!!file&&(/^(image\/(heic|heif)(-sequence)?)$/i.test(file.type)||/\.(heic|heif)$/i.test(file.name||''));
window.JN726IsHeic=isHeic;
const decoderURL=new URL('v726-libheif-bundle.js',document.currentScript.src).href;
let decoderPromise, decodeTail=Promise.resolve();
function loadDecoder(){
 if(!decoderPromise)decoderPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=decoderURL;
  script.onload=async()=>{try{let lib=window.libheif;if(typeof lib==='function'&&!lib.HeifDecoder)lib=await lib();if(!lib?.HeifDecoder)throw Error('libheif API unavailable');resolve(lib);}catch(e){script.remove();reject(e);}};
  script.onerror=()=>{script.remove();reject(Error('libheif script blocked or missing'));};document.head.append(script);
 }).catch(e=>{decoderPromise=null;throw e;});
 return decoderPromise;
}
async function decodeHeic(file){
 const lib=await loadDecoder();const decoder=new lib.HeifDecoder();let images=[];
 try{
  images=decoder.decode(new Uint8Array(await file.arrayBuffer()));
  if(!images?.length)throw Error('No decodable HEIC image');
  const image=images[0],w=image.get_width(),h=image.get_height();
  if(!w||!h||w*h>80000000)throw Error('HEIC dimensions exceed limit');
  const data=new ImageData(w,h);
  const decoded=await new Promise((resolve,reject)=>{try{image.display(data,result=>result?resolve(result):reject(Error('HEIC pixel decode failed')));}catch(e){reject(e);}});
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
  ctx.putImageData(decoded instanceof ImageData?decoded:new ImageData(new Uint8ClampedArray(decoded.data),w,h),0,0);
  try{return await createImageBitmap(canvas);}finally{canvas.width=canvas.height=1;}
 }finally{for(const image of images||[])image.free?.();decoder.free?.();}
}
async function decodePhoto(file){
 try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch(e){if(!isHeic(file))throw e;}
 const job=decodeTail.then(()=>decodeHeic(file));decodeTail=job.catch(()=>{});
 try{return await job;}catch(e){throw Error('HEIC decode: '+(e?.message||String(e)),{cause:e});}
}
const PHOTO_PROFILES=Object.freeze({
 memory:Object.freeze({
  maxEdge:2560,targetBytes:500000,maxBytes:800000
 }),
 living:Object.freeze({
  maxEdge:1280,targetBytes:200000,maxBytes:250000
 })
});

window.JN726PhotoProfiles=PHOTO_PROFILES;

async function isJpegBytes(file){
 try{
  const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
  return head.length>=2&&head[0]===0xff&&head[1]===0xd8;
 }catch{return false;}
}
function toJpegName(name){
 const base=String(name||'photo').replace(/\.[^./\\]+$/,'').trim()||'photo';
 return base+'.jpg';
}
window.JN726ToJpeg=async file=>{
 if(!(file instanceof Blob)||!file.size)throw Error('Invalid image file');
 if(await isJpegBytes(file)){
  if(file.type==='image/jpeg'&&file instanceof File&&file.name)return file;
  return new File([file],toJpegName(file.name),{type:'image/jpeg',lastModified:file.lastModified||Date.now()});
 }
 const bitmap=await decodePhoto(file);
 const canvas=document.createElement('canvas');
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>80000000)throw Error('Image dimensions');
  const maxEdge=4096;
  const scale=Math.min(1,maxEdge/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Canvas unavailable');
  ctx.fillStyle='#ffffff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.92,.85,.78]){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(!blob||blob.type!=='image/jpeg')throw Error('JPEG conversion unavailable');
   if(blob.size<=24*1024*1024||quality===.78){
    return new File([blob],toJpegName(file.name),{type:'image/jpeg',lastModified:file.lastModified||Date.now()});
   }
  }
  throw Error('Image exceeds JPEG size limit');
 }finally{
  canvas.width=canvas.height=1;
  bitmap.close();
 }
};

window.JN726Compress=async (file,profileName='living')=>{
 if(!Object.hasOwn(PHOTO_PROFILES,profileName))
  throw Error('Unknown photo profile');
 const profile=PHOTO_PROFILES[profileName];
 const bitmap=await decodePhoto(file);
 const canvas=document.createElement('canvas');
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>80000000)throw Error('Image dimensions');
  let scale=Math.min(1,profile.maxEdge/Math.max(bitmap.width,bitmap.height));
  for(let step=0;step<8;step++){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));
   canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d');
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.82,.76,.68,.60]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(!blob||blob.type!=='image/webp')throw Error('WebP unavailable');
    if(blob.size<=profile.targetBytes||(quality===.60&&blob.size<=profile.maxBytes)){
     return clean(await blob.arrayBuffer());
    }
   }
   scale*=.8;
  }
  throw Error('Size limit');
 }finally{
  canvas.width=canvas.height=1;
  bitmap.close();
 }
};
window.JN_V8_MEMORY_COMPRESSION_READY=true;
})();
