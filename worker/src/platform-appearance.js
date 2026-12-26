/* Platform appearance is public to read and narrowly authorized to publish.
   No ordinary family-admin role confers platform authority. */
const KEY="platform.appearance.darkPalette";
const PALETTES=new Set(["forest","midnight","cocoa","plum","charcoal","teal","navy","burgundy","olive","obsidian"]);
const LIGHT_KEY="platform.appearance.lightPalette";
const LIGHT_PALETTES=new Set(["warm-premium","sage-linen","coastal","rose","lavender","sand","minimal","buttercream"]);
const LIGHT_DEFAULT="warm-premium";
const DEFAULT="forest";
const FONT_KEY="platform.appearance.typography";
export const TYPOGRAPHY_DEFAULT={"myanmarHeading":"pauklay","myanmarBody":"pauklay","englishHeading":"playfair","englishBody":"dm-sans","headingScale":100,"bodyScale":100,"detailScale":100};
const MY_FONTS=new Set(["masterpiece","pauklay","sanspro","noto-myanmar","padauk","pyidaungsu","my-cherryunicode--cherry-unicode","my-gantgaw--gantgaw-regular","my-jasmineunicode--jasmine-unicode","my-kt-unicode--kt-02","my-kt-unicode--kt-03","my-mon3-anonta--mon3anonta1","my-myanmarangoun--myanmarangoun","my-myanmarblack--myanmarblack","my-myanmarcensus--myanmarcensus","my-myanmargantgaw--myanmargantgaw","my-myanmarkhway--myanmarkhway","my-myanmarkuttar--myanmarkuttar","my-myanmarnayone--myanmarnayone","my-myanmarnjaun--myanmarnjaun","my-myanmarpaohone--myanmarpaohone","my-myanmarpaohrosemary--miui-unicode","my-myanmarphetsot--myanmarphetsot","my-myanmarpixel--myanmarpixel","my-myanmarpixel--myanmarpixelsmooth","my-myanmarponenyet--myanmarponenyet","my-myanmarpunk--myanmar-punk","my-myanmarrosemarry--myanmar-rosemarry","my-myanmarsabae--myanmarsabae","my-myanmarsagar--myanmarsagar","my-myanmarsquare--myanmarsquare","my-myanmarsquare--myanmarsquarelight","my-myanmartagu--myanmartagu","my-myanmartaungyi--myanmartaungyi","my-myanmartext--mmrtext","my-myanmartext--mmrtextb","my-myanmartextmelano--myanmartextmelano","my-myanmarthuriya--myanmarthuriya","my-myanmarthuriya--myanmarthuriya-volt","my-myanmaryinmar--myanmaryinmar","my-myanmar3--mm3-05-jan-2011","my-myanmar3--mm3-multi-os","my-myanmar3--mm3h","my-myanmar3--mm3sh","my-myanmar3-paoh--mm3-paoh","my-namkhon--namkhoneunicode","my-namkhon--namkhon-web-pro","my-namkhon--nk-grand","my-namkhon--nk-ssmart2","my-namkhon--nk-ssmart3","my-namkhon--nk-ssmart4","my-notosansmyanmar--notosansmyanmarui-bold","my-notosansmyanmar--notosansmyanmarui-regular","my-notosansmyanmar--notosansmyanmar-bold","my-notosansmyanmar--notosan-myanmar-ui-bold","my-padauk--padauk-bold","my-padauk--padauk-book","my-padauk--padauk-bookbold","my-padaukghost--padaukghost---","my-padaukgrandpro--padaukgrandpro-v2","my-padaukkyaungchikote--padauk-kyaungchikote","my-padauksagar--padauksagar","my-padauksgaw--padauksgaw","my-padauksgaw--padauksgaw-bold","my-padauksgaw--padauksgaw-book","my-padauksgaw--padauksgaw-bookbold","my-panglong--panglong-2011feb7","my-paohdragonapp--paohdragonapp","my-parabaik--parabaik-utn11-3","my-parabaik--parabaik20080421","my-pyidaungsu--pyidaungsu-1-2","my-pyidaungsu--pyidaungsu-1-3","my-samsungmyanmar--samsung-myanmar","my-shanunicode--shan-unicode","my-thanlwin--thanlwin","my-tharlon--tharlon","my-winuniinnwa--winuniinnwa","my-yoeyarone--yoeyar-one-bold","my-yoeyarone--yoeyar-one-light","my-yoeyarone--yoeyar-one-regular","my-yunghkio--yunghkio"]);
const EN_HEAD=new Set(["playfair","dm-serif","cormorant-garamond","bodoni-moda","libre-baskerville","lora","merriweather","eb-garamond","crimson-pro","source-serif-4","fraunces","literata","spectral","bitter","vollkorn","cardo","cinzel","georgia","dm-sans","inter","manrope","plus-jakarta-sans","outfit","urbanist","montserrat","poppins","nunito-sans","lato","open-sans","roboto","work-sans","source-sans-3","raleway","quicksand","rubik","figtree","jost","sora","josefin-sans","system","abril-fatface","bebas-neue","marcellus","prata","italiana","yeseva-one","caveat","dancing-script","great-vibes","sacramento"]);
const EN_BODY=EN_HEAD;
export function validateTypography(input){
 if(!input||typeof input!=="object"||Array.isArray(input))return null;
 const {myanmarHeading,myanmarBody,englishHeading,englishBody,headingScale,bodyScale,detailScale}=input;
 if(!MY_FONTS.has(myanmarHeading)||!MY_FONTS.has(myanmarBody)||!EN_HEAD.has(englishHeading)||!EN_BODY.has(englishBody))return null;
 if(![[headingScale,45,140],[bodyScale,80,135],[detailScale,80,135]].every(([n,min,max])=>Number.isInteger(n)&&n>=min&&n<=max))return null;
 return {myanmarHeading,myanmarBody,englishHeading,englishBody,headingScale,bodyScale,detailScale};
}
async function readTypography(env){
 const row=await env.DB.prepare("SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL").bind(FONT_KEY).first();
 try{return validateTypography(JSON.parse(row?.value_json||"null"));}catch{return null}
}
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
let cachedInitialOwnerUserId=null;
let initialOwnerInFlight=null;
async function getInitialOwnerUserId(db){
 const useCache=inWorkersRuntime();
 if(useCache&&cachedInitialOwnerUserId)return cachedInitialOwnerUserId;
 if(useCache&&initialOwnerInFlight)return initialOwnerInFlight;
 const work=(async()=>{
  const row=await db.prepare("SELECT actor_user_id FROM audit_logs WHERE action = 'initial_owner_created' AND target_type = 'user' AND actor_user_id = target_id ORDER BY created_at ASC LIMIT 1").first();
  const uid=row?.actor_user_id||null;
  if(useCache&&uid)cachedInitialOwnerUserId=uid;
  return uid;
 })().finally(()=>{if(useCache)initialOwnerInFlight=null;});
 if(useCache)initialOwnerInFlight=work;
 return work;
}
export async function isAppearanceAdmin(env,session){
 if(!session||session.role!=="owner")return false;
 const designated=String(env.GLOBAL_ADMIN_USER_ID||"").trim();
 if(designated)return session.user_id===designated;
 // The platform's one-time authenticated initial owner, not subsequent family owners.
 const ownerId=await getInitialOwnerUserId(env.DB);
 return Boolean(ownerId&&session.user_id===ownerId);
}
const APPEARANCE_CACHE_TTL_MS=60000;
let cachedAppearance=null;
async function readAllAppearance(env,force=false){
 const useCache=inWorkersRuntime()&&!force,now=Date.now();
 if(useCache&&cachedAppearance&&cachedAppearance.until>now)return cachedAppearance.value;
 const res=await env.DB.prepare("SELECT key,value_json FROM app_settings WHERE scope='platform' AND family_id IS NULL AND key IN (?,?,?)").bind(KEY,LIGHT_KEY,FONT_KEY).all();
 const map=new Map((res?.results||[]).map(r=>[r.key,r.value_json]));
 let darkPalette=DEFAULT,lightPalette=LIGHT_DEFAULT,typography=null;
 try{const id=JSON.parse(map.get(KEY)||"null");if(PALETTES.has(id))darkPalette=id;}catch{}
 try{const id=JSON.parse(map.get(LIGHT_KEY)||"null");if(LIGHT_PALETTES.has(id))lightPalette=id;}catch{}
 try{typography=validateTypography(JSON.parse(map.get(FONT_KEY)||"null"));}catch{}
 const value={darkPalette,lightPalette,typography};
 if(inWorkersRuntime())cachedAppearance={value,until:now+APPEARANCE_CACHE_TTL_MS};
 return value;
}
export async function handlePlatformAppearance(request,env,session=null){
 const path=new URL(request.url).pathname;
 if(path==="/api/platform/appearance"){
  if(request.method!=="GET")return response({error:"Method not allowed."},405);
  return response(await readAllAppearance(env));
 }
 if(!session)return response({error:"Sign in to the platform owner account."},401);
 if(!await isAppearanceAdmin(env,session))return response({error:"Platform appearance is restricted to the Global Admin."},403);
 if(request.method==="GET")return response({...(await readAllAppearance(env)),canPublish:true});
 if(request.method!=="POST")return response({error:"Method not allowed."},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return response({error:"Invalid request origin."},403);
 if(Number(request.headers.get("Content-Length")||0)>1024)return response({error:"Request too large."},400);
 let body;try{body=await request.json()}catch{return response({error:"Invalid JSON."},400)}
 if(!body||typeof body!=="object"||Array.isArray(body))return response({error:"Choose a supported appearance setting."},400);
 const hasPalette=Object.prototype.hasOwnProperty.call(body,"darkPalette"),hasType=Object.prototype.hasOwnProperty.call(body,"typography"),hasLight=Object.prototype.hasOwnProperty.call(body,"lightPalette");
 if(!hasPalette&&!hasType&&!hasLight)return response({error:"Choose an appearance setting."},400);
 if(hasPalette&&!PALETTES.has(body.darkPalette))return response({error:"Choose a supported dark palette."},400);
 if(hasLight&&!LIGHT_PALETTES.has(body.lightPalette))return response({error:"Choose a supported light palette."},400);
 const typography=hasType?validateTypography(body.typography):null;
 if(hasType&&!typography)return response({error:"Choose supported fonts and valid heading (45–140%), body and detail (80–135%) sizes."},400);
 const now=new Date().toISOString(),statements=[];
 function queue(key,value,action){
  statements.push(env.DB.prepare("INSERT INTO app_settings (key,value_json,scope,family_id,updated_by,updated_at) VALUES (?,?,'platform',NULL,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,scope='platform',family_id=NULL,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(key,JSON.stringify(value),session.user_id,now));
  statements.push(env.DB.prepare("INSERT INTO audit_logs (id,family_id,actor_user_id,action,target_type,target_id,metadata_json,created_at) VALUES (?,NULL,? ,?,'app_setting',?,?,?)").bind(crypto.randomUUID(),session.user_id,action,key,JSON.stringify({value}),now));
 }
 if(hasPalette)queue(KEY,body.darkPalette,"platform_dark_palette_updated");
 if(hasLight)queue(LIGHT_KEY,body.lightPalette,"platform_light_palette_updated");
 if(hasType)queue(FONT_KEY,typography,"platform_typography_updated");
 await env.DB.batch(statements);
 cachedAppearance=null;
 return response({...(await readAllAppearance(env,true)),canPublish:true});
}
