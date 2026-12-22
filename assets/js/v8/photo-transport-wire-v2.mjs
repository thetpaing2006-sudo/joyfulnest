// Local fixture wire codec for a future separately gated upload endpoint.
// No fetch, session token or remote URL. Never send this to a legacy route.
const check=(ok,code)=>{if(!ok)throw Object.assign(new Error(code),{code});};
const keys=(x,names)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===names.length&&names.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const roles=['archive','supplement','viewer','thumbnail'];
const MAX_ASSETS=32*1024*1024,MAX_WIRE=MAX_ASSETS+65536,MAX_HEADER=16384;
function header(h){
 check(keys(h,['version','requestId','destination','albumId','audience','photos'])&&h.version===2&&id(h.requestId),'invalid-wire-header');
 check(h.destination==='memory'?id(h.albumId)&&h.audience==='family':h.destination==='living'&&h.albumId===null&&['family','guests'].includes(h.audience),'invalid-wire-scope');
 check(Array.isArray(h.photos)&&h.photos.length>=1&&h.photos.length<=9,'invalid-wire-count');
 for(const p of h.photos)check(keys(p,['caption','supplement'])&&typeof p.caption==='string'&&p.caption.length<=300&&typeof p.supplement==='boolean','invalid-wire-photo');
 return h;
}
function fileCheck(f,role){
 const types=role==='archive'?['image/jpeg']:role==='supplement'?['application/octet-stream']:['image/webp','image/jpeg'];
 check(f instanceof Blob&&f.size>0&&types.includes(f.type),'invalid-wire-file');
}
export function encodePhotoTransportWireV2(input){
 check(keys(input,['version','requestId','destination','albumId','audience','photos'])&&Array.isArray(input.photos),'invalid-wire-envelope');
 for(const p of input.photos)check(keys(p,['caption',...roles]),'invalid-wire-photo');
 const h=header({...input,photos:input.photos.map(p=>({caption:p.caption,supplement:p.supplement!==null}))});
 const text=JSON.stringify(h);check(new TextEncoder().encode(text).length<=MAX_HEADER,'wire-header-limit');
 const form=new FormData();form.append('manifest',text);let total=0;
 for(let i=0;i<input.photos.length;i++)for(const role of roles){
  const f=input.photos[i][role];if(role==='supplement'&&f===null)continue;
  fileCheck(f,role);total+=f.size;check(total<=MAX_ASSETS,'wire-byte-limit');
  // Fixed synthetic filename: original filename never crosses this wire.
  form.append(i+'.'+role,f,role+'.bin');
 }
 return form;
}
// Bounded streaming before multipart parse. This is a codec, not authorization;
// the separate plan/storage executor must validate identity, bytes and policy.
export function encodePhotoPublicationWireV2(input,body=''){
 check(typeof body==='string'&&body.trim().length<=5000&&new TextEncoder().encode(body).length<=20000&&(input?.destination==='living'||body===''),'invalid-publication-body');
 const form=encodePhotoTransportWireV2(input);form.append('postBody',body.trim());return form;
}
export async function decodePhotoTransportWireV2(request,{publication=false}={}){
 const type=request.headers.get('content-type')||'',length=request.headers.get('content-length');
 check(/^multipart\/form-data;\s*boundary=/i.test(type),'wire-multipart-required');
 check(length===null||(/^\d+$/.test(length)&&Number(length)<=MAX_WIRE),'wire-byte-limit');
 check(request.body,'wire-body-required');
 const reader=request.body.getReader(),parts=[];let size=0;
 try{
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;check(size<=MAX_WIRE,'wire-byte-limit');parts.push(value);}
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 let f;try{f=await new Response(new Blob(parts),{headers:{'Content-Type':type}}).formData();}catch{check(false,'invalid-wire-multipart');}
 const raw=f.get('manifest');check(f.getAll('manifest').length===1&&typeof raw==='string'&&new TextEncoder().encode(raw).length<=MAX_HEADER,'invalid-wire-header');
 let parsed;try{parsed=JSON.parse(raw);}catch{check(false,'invalid-wire-header');}
 const h=header(parsed),allowed=new Set(['manifest']);let total=0;
 let body='';
 if(publication===true){
  allowed.add('postBody');body=f.get('postBody');
  check(f.getAll('postBody').length===1&&typeof body==='string'&&body.trim().length<=5000&&new TextEncoder().encode(body).length<=20000&&(h.destination==='living'||body===''),'invalid-publication-body');
  body=body.trim();
 }
 const photos=h.photos.map((p,i)=>{
  const item={caption:p.caption,supplement:null};
  for(const role of roles){
   const name=i+'.'+role;if(role==='supplement'&&!p.supplement)continue;
   allowed.add(name);check(f.getAll(name).length===1,'invalid-wire-part-count');
   const value=f.get(name);fileCheck(value,role);total+=value.size;check(total<=MAX_ASSETS,'wire-byte-limit');
   item[role]=value;
  }return item;
 });
 check([...f.keys()].every(k=>allowed.has(k)),'unexpected-wire-part');
 return publication===true?{input:{...h,photos},body}:{...h,photos};
}
