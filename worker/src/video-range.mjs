// Single-range streaming for approved Drive video. No caching, buffering,
// redirect to provider URL, multi-range, raw Drive error body or credentials.
const integer=s=>/^\d{1,16}$/.test(s)&&Number.isSafeInteger(Number(s));
const safeMime=m=>typeof m==='string'&&/^video\/[a-z0-9.+-]{1,64}$/i.test(m);
export function parseVideoRange(value){
 if(value===null||value===undefined)return null;
 const m=typeof value==='string'&&/^bytes=(\d{0,16})-(\d{0,16})$/.exec(value);
 if(!m||!m[1]&&!m[2]||m[1]&&!integer(m[1])||m[2]&&!integer(m[2]))return false;
 const start=m[1]?Number(m[1]):null,end=m[2]?Number(m[2]):null;
 if(start===null&&end===0||start!==null&&end!==null&&end<start)return false;
 return {start,end,header:'bytes='+(start??'')+'-'+(end??'')};
}
const error=(message,status,more={})=>Response.json({error:message},{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...more}});
const drop=async response=>{try{await response?.body?.cancel();}catch{}};
function contentRange(value){
 const m=/^bytes (\d{1,16})-(\d{1,16})\/(\d{1,16})$/.exec(value||'');
 if(!m||!m.slice(1).every(integer))return null;
 const [start,end,total]=m.slice(1).map(Number);
 return start<=end&&end<total?{start,end,total}:null;
}
function matchRange(req,actual){
 if(!actual)return false;
 const {start,end,total}=actual;
 if(req.start===null)return end===total-1&&start===Math.max(0,total-req.end);
 return start===req.start&&end===Math.min(total-1,req.end??total-1);
}
export async function serveDriveVideo({request,media,fetchDrive,revalidate}={}){
 if(!safeMime(media?.mime_type)||typeof fetchDrive!=='function'||typeof revalidate!=='function')return error('Video unavailable.',404);
 const range=parseVideoRange(request.headers.get('Range'));
 if(range===false)return error('Invalid video byte range.',416);
 let upstream;try{upstream=await fetchDrive(range?.header??null);}catch{return error('Video temporarily unavailable.',502);}
 if(!(upstream instanceof Response))return error('Video temporarily unavailable.',502);
 let allowed=false;try{allowed=await revalidate()===true;}catch{}
 if(!allowed){await drop(upstream);return error('Video not available.',404);}
 if(upstream.status===416){
  const value=upstream.headers.get('Content-Range'),m=/^bytes \*\/(\d{1,16})$/.exec(value||'');await drop(upstream);
  return error('Video byte range unavailable.',416,m&&integer(m[1])?{'Content-Range':value,'Accept-Ranges':'bytes'}:{});
 }
 if(upstream.status===429){const retry=upstream.headers.get('Retry-After');await drop(upstream);return error('Video temporarily unavailable.',429,{'Retry-After':/^\d{1,5}$/.test(retry||'')?retry:'60'});}
 const mime=(upstream.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
 const actual=contentRange(upstream.headers.get('Content-Range')),length=upstream.headers.get('Content-Length');
 const correctLength=length===null||integer(length)&&Number(length)>0;
 const encoding=upstream.headers.get('Content-Encoding');
 const valid=upstream.body&&(!encoding||encoding.toLowerCase()==='identity')&&correctLength&&(mime===media.mime_type.toLowerCase()||mime==='application/octet-stream')&&(range?upstream.status===206&&matchRange(range,actual)&&(length===null||Number(length)===actual.end-actual.start+1):upstream.status===200&&!upstream.headers.has('Content-Range'));
 if(!valid){await drop(upstream);return error('Video byte stream unavailable.',502);}
 const headers=new Headers({'Content-Type':media.mime_type,'Content-Disposition':"inline; filename*=UTF-8''"+encodeURIComponent(media.file_name||'video'),'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'});
 if(length!==null)headers.set('Content-Length',length);
 if(range)headers.set('Content-Range',upstream.headers.get('Content-Range'));
 return new Response(upstream.body,{status:upstream.status,headers});
}
