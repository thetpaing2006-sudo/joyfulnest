// R2 photo delivery pilot. Drive remains the canonical backup until primary migration is verified.
const MAX=2*1024*1024;
export function photoKey(family,id,kind){return "families/"+encodeURIComponent(family)+"/"+encodeURIComponent(id)+"/"+kind;}
export function enabled(env){return !!env.PHOTOS && env.PHOTO_R2_PILOT==="true";}
export async function readPhoto(env,family,id,kind){
 if(!enabled(env)||!["thumbnail","viewer"].includes(kind))return null;
 const obj=await env.PHOTOS.get(photoKey(family,id,kind));
 if(!obj)return null;
 return new Response(obj.body,{headers:{"Content-Type":obj.httpMetadata?.contentType||"image/jpeg","Cache-Control":"private, max-age=300","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"}});
}
export async function savePhoto(env,family,id,kind,file,driveId){
 if(!enabled(env)||!driveId||!file||!["image/jpeg","image/webp"].includes(file.type)||file.size>MAX||!file.size)return false;
 // Explicit opt-in pilot budget: reserve bytes atomically before writing.
 const key=photoKey(family,id,kind);
 const reserve=await env.DB.prepare("INSERT INTO photo_r2_pilot_objects(object_key,family_id,media_id,kind,bytes,drive_file_id) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM photo_r2_pilot_archives WHERE family_id=?) AND (SELECT COALESCE(SUM(bytes),0) FROM photo_r2_pilot_objects)+?<=8000000000 AND (SELECT COALESCE(SUM(bytes),0) FROM photo_r2_pilot_objects WHERE family_id=?)+?<=500000000 ON CONFLICT(object_key) DO NOTHING").bind(key,family,id,kind,file.size,driveId,family,file.size,family,file.size).run();
 if(!reserve.meta?.changes)return false;
 try{await env.PHOTOS.put(key,file.stream(),{httpMetadata:{contentType:file.type}});return true;}
 catch(e){await env.DB.prepare("DELETE FROM photo_r2_pilot_objects WHERE object_key=?").bind(key).run();throw e;}
}
export async function archivePilot(env,session,getToken,googleApi){
 if(session.role!=="owner")throw Error("Owner access required.");
 if(!enabled(env))throw Error("R2 photo pilot is not enabled.");
 const family=session.family_id,token=await getToken(env,family);
 await env.DB.prepare("INSERT OR IGNORE INTO photo_r2_pilot_archives(family_id,created_at) VALUES(?,?)").bind(family,new Date().toISOString()).run();
 const rows=await env.DB.prepare("SELECT object_key,drive_file_id,bytes FROM photo_r2_pilot_objects WHERE family_id=? LIMIT 20").bind(family).all();
 let released=0;
 for(const row of rows.results||[]){
  const result=await googleApi(token,"/files/"+encodeURIComponent(row.drive_file_id)+"?fields=id,size,trashed");
  const meta=await result.json().catch(()=>({}));
  if(!result.ok||meta.trashed||Number(meta.size)!==row.bytes)continue;
  const obj=await env.PHOTOS.get(row.object_key);
  if(obj){
   const source=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(row.drive_file_id)+"?alt=media",{headers:{Authorization:"Bearer "+token}});
   if(!source.ok)continue;
   const [x,y]=await Promise.all([obj.arrayBuffer(),source.arrayBuffer()]);
   const [hx,hy]=await Promise.all([crypto.subtle.digest("SHA-256",x),crypto.subtle.digest("SHA-256",y)]);
   if(new Uint8Array(hx).some((v,i)=>v!==new Uint8Array(hy)[i]))continue;
   await env.PHOTOS.delete(row.object_key);
  }
  await env.DB.prepare("DELETE FROM photo_r2_pilot_objects WHERE object_key=? AND family_id=?").bind(row.object_key,family).run();released++;
 }
 const pending=await env.DB.prepare("SELECT COUNT(*) AS n FROM photo_r2_pilot_objects WHERE family_id=?").bind(family).first();
 return {released,remaining:Number(pending?.n||0),archived:Number(pending?.n||0)===0};
}
