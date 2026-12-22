// The display codec may discard an ICC emitted by its *own* explicitly sRGB
// canvas only when it exactly matches the profile emitted by an independent
// synthetic sRGB canvas. This is not an uploader or a general ICC sanitizer.
// Direct Worker/cache validation must continue to reject all ICC/APP2 bytes.
const MAX_PROFILE=65536;
const tag=(b,p,n=4)=>String.fromCharCode(...b.subarray(p,p+n));
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const join=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};

// Bounded ICC V2/V4 RGB profile structure. Exact equality to the synthetic
// reference, not a profile's claimed description, supplies the provenance.
function validProfile(b){
 if(b.length<132||b.length>MAX_PROFILE)return false;
 const d=view(b);
 if(d.getUint32(0)!==b.length||![2,4].includes(b[8])||tag(b,16)!=='RGB '||!['XYZ ','Lab '].includes(tag(b,20))||tag(b,36)!=='acsp')return false;
 const count=d.getUint32(128);
 if(!count||count>128||132+count*12>b.length)return false;
 const used=new Set(),base=132+count*12;
 for(let i=0;i<count;i++){
  const at=132+i*12,name=tag(b,at),offset=d.getUint32(at+4),size=d.getUint32(at+8);
  if(used.has(name)||offset<base||offset%4||size<8||offset>b.length||size>b.length-offset)return false;
  used.add(name);
 }
 return true;
}

function webp(b){
 if(b.length<30||tag(b,0)!=='RIFF'||tag(b,8)!=='WEBP')return null;
 const d=view(b);
 if(d.getUint32(4,true)!==b.length-8||tag(b,12)!=='VP8X'||d.getUint32(16,true)!==10||!(b[20]&32)||(b[20]&~0x3c)||b[21]||b[22]||b[23])return null;
 let at=30,icc=null,parts=[],image=false,steps=0;
 while(at<b.length){
  if(at+8>b.length||++steps>4096)return null;
  const kind=tag(b,at),n=d.getUint32(at+4,true),start=at+8,end=start+n,padded=end+(n&1);
  if(!n||padded>b.length||((n&1)&&b[end]!==0))return null;
  if(kind==='ICCP'){
   if(icc||image||parts.length||n>MAX_PROFILE)return null;
   icc=b.subarray(start,end);
  }else{
   if(!icc||!['VP8 ','VP8L','ALPH','EXIF','XMP '].includes(kind))return null;
   if(kind==='VP8 '||kind==='VP8L'){if(image)return null;image=true;}
   parts.push(b.subarray(at,padded));
  }
  at=padded;
 }
 if(!icc||!image||!validProfile(icc))return null;
 const header=b.slice(0,30);header[20]&=~32;
 return {profile:icc,strip(){const out=join([header,...parts]);view(out).setUint32(4,out.length-8,true);return out;}};
}

function jpeg(b){
 if(b.length<4||b[0]!==255||b[1]!==216)return null;
 let at=2,steps=0,total=0,declared=0,first=0,parts=[b.subarray(0,2)],icc=[];
 while(at<b.length){
  if(at+4>b.length||++steps>4096||b[at]!==255)return null;
  const start=at;while(at<b.length&&b[at]===255)at++;
  if(at+2>=b.length)return null;
  const marker=b[at++];
  if(marker===0xda){
   if(!declared||icc.length!==declared)return null;
   const profile=join(icc);if(!validProfile(profile))return null;
   parts.push(b.subarray(start));
   return {profile,strip:()=>join(parts)};
  }
  if(marker===0||marker===0xd8||marker===0xd9||marker===1||marker>=0xd0&&marker<=0xd7)return null;
  const len=b[at]*256+b[at+1],data=at+2,end=at+len;
  if(len<2||end>b.length)return null;
  if(marker===0xe2){
   if(end-data<15||tag(b,data,12)!=='ICC_PROFILE\0')return null;
   const seq=b[data+12],count=b[data+13];
   if(!count||count>16||seq!==++first||declared&&count!==declared)return null;
   declared=count;const bytes=b.subarray(data+14,end);total+=bytes.length;if(total>MAX_PROFILE||seq>count)return null;icc.push(bytes);
  }else parts.push(b.subarray(start,end));
  at=end;
 }
 return null;
}

// Only called from the browser encoder; reference must come from its own blank
// explicitly sRGB canvas. Unknown profiles, malformed chunks, extra APP2 and
// mismatches are returned unchanged for fail-closed downstream verification.
export function inspectDisplayEncoderProfile(bytes,mime){
 if(!(bytes instanceof Uint8Array))return null;
 return mime==='image/webp'?webp(bytes):mime==='image/jpeg'?jpeg(bytes):null;
}
export function removeMatchingDisplayEncoderProfile(bytes,reference,mime){
 const actual=inspectDisplayEncoderProfile(bytes,mime),known=inspectDisplayEncoderProfile(reference,mime);
 return actual&&known&&same(actual.profile,known.profile)?actual.strip():bytes;
}
