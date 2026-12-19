// Standalone HTTP router for local fixtures. Unwired from the real Worker.
import {prepareDeviceBatch,publishDevicePost,readDevicePostPhoto} from './hub-device-posts.mjs';
import {HUB_PHOTO_LIMITS as L} from './hub-device-photo-policy.mjs';
const base='/api/family/hub/device',maxUpload=L.totalBytes+65536;
const bad=(status,msg)=>{throw Object.assign(Error(msg),{status});};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
async function bounded(request,max){
 const length=request.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))bad(413,'Request too large');
 if(!request.body)bad(400,'Missing body');
 const reader=request.body.getReader();let n=0;const parts=[];
 try{for(;;){const {value,done}=await reader.read();if(done)break;n+=value.byteLength;if(n>max)bad(413,'Request too large');parts.push(value);}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 const arr=new Uint8Array(n);let i=0;for(const v of parts){arr.set(v,i);i+=v.length;}return arr;
}
async function uploadInput(request){
 const type=request.headers.get('content-type')||'';
 if(!/^multipart\/form-data;\s*boundary=/i.test(type))bad(415,'Multipart upload required');
 const bytes=await bounded(request,maxUpload);let form;
 try{form=await new Response(bytes,{headers:{'Content-Type':type}}).formData();}catch{bad(400,'Invalid upload form');}
 const keys=[...form.keys()];if(keys.some(k=>!['requestId','captions','photos'].includes(k))||form.getAll('requestId').length!==1||form.getAll('captions').length!==1)bad(400,'Invalid upload fields');
 const requestId=form.get('requestId'),files=form.getAll('photos');let captions;
 try{captions=JSON.parse(form.get('captions'));}catch{bad(400,'Invalid captions');}
 if(typeof requestId!=='string'||!Array.isArray(captions)||files.length<1||files.length>L.count||captions.length!==files.length)bad(400,'Invalid photo count');
 let total=0;const photos=[];
 for(let i=0;i<files.length;i++){
  const f=files[i],caption=captions[i];
  if(!(f instanceof Blob)||f.type!=='image/webp'||!f.size||f.size>L.maxBytes||typeof caption!=='string'||caption.length>L.captionLength)bad(400,'Invalid compressed photo');
  total+=f.size;if(total>L.totalBytes)bad(413,'Photo batch too large');
  photos.push({mime:'image/webp',bytes:new Uint8Array(await f.arrayBuffer()),caption});
 }
 return {requestId,photos};
}
async function jsonInput(request){
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))bad(415,'JSON required');
 const bytes=await bounded(request,40960);
 try{const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));if(!value||typeof value!=='object'||Array.isArray(value))bad(400,'Invalid JSON');return value;}catch{bad(400,'Invalid JSON');}
}
export function createDeviceHubRouter({db,getSession,runtime,enabled=false}){
 if(!db||typeof getSession!=='function'||!runtime||![runtime.canPost,runtime.selectDriveAccount,runtime.checkWriteAllowed,runtime.clock,runtime.drive?.upload,runtime.drive?.readVerifiedPhoto].every(x=>typeof x==='function'))throw Error('Missing local pilot dependencies');
 return async request=>{
  const url=new URL(request.url);
  if(!url.pathname.startsWith(base+'/'))return null;
  if(!enabled)return json({error:'Device photo pilot unavailable'},404);
  try{
   const session=await getSession(request);if(!session)bad(401,'Unauthorized');
   if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)bad(403,'Invalid request origin');
   if(url.pathname===base+'/prepare'&&request.method==='POST'){
    if(session.role==='guest')bad(403,'Device upload requires family membership');
    return json(await prepareDeviceBatch(db,session,await uploadInput(request),runtime),200);
   }
   if(url.pathname===base+'/publish'&&request.method==='POST'){
    const input=await jsonInput(request);
    if(Object.keys(input).some(k=>!['batchId','body','audience'].includes(k)))bad(400,'Invalid post fields');
    const result=await publishDevicePost(db,session,input,runtime);return json(result,result.reused?200:201);
   }
   if(url.pathname===base+'/media'&&request.method==='GET')return await readDevicePostPhoto(db,session,{postId:url.searchParams.get('postId'),photoId:url.searchParams.get('photoId')},runtime);
   return json({error:'Not found'},404);
  }catch(e){const status=Number.isInteger(e?.status)&&e.status>=400&&e.status<=599?e.status:503;return json({error:status===503?'Device photo service unavailable. Retry safely.':e.message},status);}
 };
}
