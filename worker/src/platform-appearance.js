/* Platform appearance is public to read and narrowly authorized to publish.
   No ordinary family-admin role confers platform authority. */
const KEY="platform.appearance.darkPalette";
const PALETTES=new Set(["forest","midnight","cocoa","plum"]);
const DEFAULT="forest";
const FONT_KEY="platform.appearance.typography";
export const TYPOGRAPHY_DEFAULT={"myanmarHeading":"pauklay","myanmarBody":"pauklay","englishHeading":"playfair","englishBody":"dm-sans","headingScale":100,"bodyScale":100,"detailScale":100};
const MY_FONTS=new Set(["pauklay","masterpiece","sanspro","pyidaungsu","padauk","noto-myanmar"]);
const EN_HEAD=new Set(["playfair","dm-serif","georgia","dm-sans","inter"]);
const EN_BODY=new Set(["dm-sans","inter","system","georgia","playfair"]);
export function validateTypography(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const {myanmarHeading,myanmarBody,englishHeading,englishBody,headingScale,bodyScale,detailScale}=input;
 if(!MY_FONTS.has(myanmarHeading)||!MY_FONTS.has(myanmarBody)||!EN_HEAD.has(englishHeading)||!EN_BODY.has(englishBody))return null;
 if(![headingScale,bodyScale,detailScale].every(n=>Number.isInteger(n)&&n>=85&&n<=125))return null;
 return {myanmarHeading,myanmarBody,englishHeading,englishBody,headingScale,bodyScale,detailScale};
}
async function readTypography(env){
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL").bind(FONT_KEY).first();
 try{return validateTypography(JSON.parse(row?.value_json||"null"));}catch{return null}
}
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
  return response({darkPalette:await readPalette(env),typography:await readTypography(env)});
 }
 if(!session)return response({error:"Sign in to the platform owner account."},401);
 if(!await isAppearanceAdmin(env,session))return response({error:"Platform appearance is restricted to the Global Admin."},403);
 if(request.method==="GET")return response({darkPalette:await readPalette(env),typography:await readTypography(env),canPublish:true});
 if(request.method!=="POST")return response({error:"Method not allowed."},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return response({error:"Invalid request origin."},403);
 if(Number(request.headers.get("Content-Length")||0)>1024)return response({error:"Request too large."},400);
 let body;try{body=await request.json()}catch{return response({error:"Invalid JSON."},400)}
 if(!body||typeof body!=="object"||Array.isArray(body))return response({error:"Choose a supported appearance setting."},400);
 const hasPalette=Object.prototype.hasOwnProperty.call(body,"darkPalette"),hasType=Object.prototype.hasOwnProperty.call(body,"typography");
 if(!hasPalette&&!hasType)return response({error:"Choose an appearance setting."},400);
 if(hasPalette&&!PALETTES.has(body.darkPalette))return response({error:"Choose a supported dark palette."},400);
 const typography=hasType?validateTypography(body.typography):null;
 if(hasType&&!typography)return response({error:"Choose supported fonts and font sizes from 85 to 125 percent."},400);
 const now=new Date().toISOString(),statements=[];
 function queue(key,value,action){
  statements.push(env.DB.prepare("INSERT INTO app_settings (key,value_json,scope,family_id,updated_by,updated_at) VALUES (?,?,'platform',NULL,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,scope='platform',family_id=NULL,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(key,JSON.stringify(value),session.user_id,now));
  statements.push(env.DB.prepare("INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES (?,NULL,? ,?,'app_setting',?,?,?)").bind(crypto.randomUUID(),session.user_id,action,key,JSON.stringify({value}),now));
 }
 if(hasPalette)queue(KEY,body.darkPalette,"platform_dark_palette_updated");
 if(hasType)queue(FONT_KEY,typography,"platform_typography_updated");
 await env.DB.batch(statements);
 return response({darkPalette:await readPalette(env),typography:await readTypography(env),canPublish:true});
}
