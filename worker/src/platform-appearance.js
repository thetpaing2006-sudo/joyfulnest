/* Platform appearance is public to read and narrowly authorized to publish.
   No ordinary family-admin role confers platform authority. */
const KEY="platform.appearance.darkPalette";
const PALETTES=new Set(["forest","midnight","cocoa","plum"]);
const DEFAULT="forest";
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export async function isAppearanceAdmin(env,session){
 if(!session||session.role!=="owner")return false;
 const designated=String(env.GLOBAL_ADMIN_USER_ID||"").trim();
 if(designated)return session.user_id===designated;
 // The platform's one-time authenticated initial owner, not subsequent family owners.
 const initial=await env.DB.prepare("SELECT actor_user_id FROM audit_logs WHERE action = 'initial_owner_created' AND target_type = 'user' AND actor_user_id = target_id ORDER BY created_at ASC LIMIT 1").first();
 return Boolean(initial?.actor_user_id&&session.user_id===initial.actor_user_id);
}
async function readPalette(env){
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key = ? AND scope = 'platform' AND family_id IS NULL").bind(KEY).first();
 try{const id=JSON.parse(row?.value_json||"null");return PALETTES.has(id)?id:DEFAULT;}catch{return DEFAULT;}
}
export async function handlePlatformAppearance(request,env,session=null){
 const path=new URL(request.url).pathname;
 if(path==="/api/platform/appearance"){
  if(request.method!=="GET")return response({error:"Method not allowed."},405);
  return response({darkPalette:await readPalette(env)});
 }
 if(!session)return response({error:"Sign in to the platform owner account."},401);
 if(!await isAppearanceAdmin(env,session))return response({error:"Platform appearance is restricted to the Global Admin."},403);
 if(request.method==="GET")return response({darkPalette:await readPalette(env),canPublish:true});
 if(request.method!=="POST")return response({error:"Method not allowed."},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return response({error:"Invalid request origin."},403);
 if(Number(request.headers.get("Content-Length")||0)>1024)return response({error:"Request too large."},400);
 let body;try{body=await request.json()}catch{return response({error:"Invalid JSON."},400)}
 if(!body||!PALETTES.has(body.darkPalette))return response({error:"Choose a supported dark palette."},400);
 const id=body.darkPalette,now=new Date().toISOString();
 await env.DB.batch([
  env.DB.prepare("INSERT INTO app_settings (key,value_json,scope,family_id,updated_by,updated_at) VALUES (?,?,'platform',NULL,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,scope='platform',family_id=NULL,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(KEY,JSON.stringify(id),session.user_id,now),
  env.DB.prepare("INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES (?,NULL,?,'platform_dark_palette_updated','app_setting',?,?,?)").bind(crypto.randomUUID(),session.user_id,KEY,JSON.stringify({darkPalette:id}),now)
 ]);
 return response({darkPalette:id,canPublish:true});
}
