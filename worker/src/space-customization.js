import {validCrop,cropFragment} from "./photo-crop.js";
import {isAppearanceAdmin} from "./platform-appearance.js";
export const COPY_CATALOG=[{"key":"headline","label":"Landing · headline","en":"A little world for your family.","my":"သင့်မိသားစုအတွက် ကိုယ်ပိုင်နေရာလေး။","max":160},{"key":"intro","label":"Landing · introduction","en":"Bring everyday family life closer together and create more memories, side by side.","my":"မိသားစုနဲ့အတူ နေ့စဉ်ဘဝကို မျှဝေပြီး အမှတ်တရကောင်းတွေ ဖန်တီးလိုက်ပါ။","max":400},{"key":"spacesKicker","label":"Landing · spaces label","en":"MADE FOR EVERYDAY TOGETHERNESS","my":"မိသားစုနဲ့ နေ့တိုင်း ပိုမိုနီးကပ်ဖို့","max":100},{"key":"spacesTitle","label":"Landing · spaces heading","en":"Everything your family needs, in one lovely place.","my":"မိသားစုအတွက် လိုအပ်သမျှ တစ်နေရာတည်းမှာ စုစည်းပါ။","max":160},{"key":"spacesIntro","label":"Landing · spaces introduction","en":"Bring family life, plans and memories together in one place.","my":"နေ့စဉ်အစီအစဉ်များနဲ့ မိသားစုအမှတ်တရများကို အတူတကွ စုစည်းထားပါ။","max":400},{"key":"aboutKicker","label":"Landing · about label","en":"A LITTLE MORE CONNECTED","my":"ပိုမိုနီးကပ်စွာ အတူရှိဖို့","max":100},{"key":"aboutTitle","label":"Landing · about heading","en":"Closer in the little things. Together in the big ones.","my":"နေ့စဉ်အခိုက်အတန့်တိုင်းမှာ နီးကပ်စွာ။ အရေးကြီးတဲ့အချိန်တိုင်းမှာ အတူတကွ။","max":160},{"key":"aboutText1","label":"Landing · about paragraph 1","en":"From everyday conversations to memories worth keeping, Joyfulnest is a digital home made for your family.","my":"နေ့တိုင်းပြောဖြစ်တဲ့ စကားလေးတွေကနေ အချိန်ကြာကြာ သိမ်းထားချင်တဲ့ အမှတ်တရတွေအထိ — Joyfulnest က မိသားစုအတွက် ကိုယ်ပိုင်ဒစ်ဂျစ်တယ်အိမ်လေးတစ်ခုပါ။","max":500},{"key":"aboutText2","label":"Landing · about paragraph 2","en":"Sign in with your own account to join an existing family or create a new one.","my":"ကိုယ်ပိုင် Account ဖြင့် ဝင်ရောက်ပြီး မိမိမိသားစုအဖွဲ့သို့ Join လုပ်နိုင်သလို Family အသစ်တစ်ခုကိုလည်း ဖန်တီးနိုင်ပါတယ်။","max":500},{"key":"loginTitle","label":"Login · heading","en":"Sign in to Joyfulnest","my":"Joyfulnest သို့ ဝင်ပါ","max":120},{"key":"loginIntro","label":"Login · introduction","en":"Sign in with your own account, then join a family or create a new one.","my":"ကိုယ်ပိုင် Account ဖြင့် ဝင်ရောက်ပြီး မိမိ Family အဖွဲ့ကို Join လုပ်ပါ၊ သို့မဟုတ် Family အသစ်တစ်ခု ဖန်တီးပါ။","max":400},{"key":"loginSubtitle","label":"Login · subtitle","en":"Sign in with your Joyfulnest account.","my":"သင့် Joyfulnest Account ဖြင့် ဝင်ရောက်ပါ။","max":240},{"key":"dashboardSubtitle","label":"Family Space · welcome message","en":"Welcome to your Joyfulnest family space.","my":"Joyfulnest မိသားစုအိမ်မှ ကြိုဆိုပါတယ်။","max":240},{"key":"homeTitle","label":"Family Space · heading","en":"Your family space","my":"သင့်မိသားစုအိမ်","max":120},{"key":"homeIntro","label":"Family Space · introduction","en":"Everything your family needs, gathered in one place.","my":"မိသားစုအတွက် လိုအပ်သမျှ တစ်နေရာတည်းမှာ။","max":300},{"key":"roomsTitle","label":"Family Space · room section heading","en":"Everything in its place.","my":"မိသားစုအိမ်ကဏ္ဍများ","max":120},{"key":"memoriesHeroKicker","label":"Memories · hero label","en":"OUR SHARED ARCHIVE","my":"မိသားစုအမှတ်တရမှတ်တမ်း","max":100},{"key":"memoriesHeroTitle","label":"Memories · hero heading","en":"The moments we keep coming back to.","my":"ပြန်လည်သတိရနေမည့် မိသားစုအမှတ်တရများ။","max":160},{"key":"memoriesHeroIntro","label":"Memories · hero introduction","en":"A quiet corner for the photographs, stories, and small details that belong to all of you.","my":"မိသားစုအားလုံးရဲ့ ဓာတ်ပုံတွေ၊ ပုံပြင်တွေနဲ့ အမှတ်တရလေးတွေကို စုစည်းထားတဲ့နေရာ။","max":400},{"key":"memoriesCollectionTitle","label":"Memories · collection heading","en":"Open a memory","my":"အမှတ်တရတစ်ခုကို ဖွင့်ကြည့်ပါ","max":120}];
const DARK=new Set(["forest","midnight","cocoa","plum","charcoal","teal","navy","burgundy","olive","obsidian"]),LIGHT=new Set(["warm-premium","sage-linen","coastal","rose","lavender","sand","minimal","buttercream"]);
const roomFields=Array.from({length:7},(_,i)=>"roomPhoto"+i);
const sharedFields=["familyPhoto","coverPhoto","lightPalette","darkPalette","surfaceStyle",...roomFields],memberFields=["profilePhoto","lightPalette","darkPalette","biography","surfaceStyle","bioDetails"];
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const owns=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function canManage(s){return ["owner","family_admin","admin"].includes(s.role)}
const SETTING_CACHE_TTL_MS=60000;
const settingCache=new Map();
const inWorkersRuntime=()=>typeof globalThis.caches?.default==="object"||typeof globalThis.WebSocketPair==="function";
async function readSetting(env,key,familyId=null){
 const useCache=inWorkersRuntime(),ck=(familyId===null?"platform":familyId)+":"+key,now=Date.now();
 if(useCache){
  const hit=settingCache.get(ck);
  if(hit&&hit.until>now)return hit.value;
 }
 const row=await env.DB.prepare(familyId===null?"SELECT value_json FROM app_settings WHERE key=? AND scope='platform' AND family_id IS NULL":"SELECT value_json FROM app_settings WHERE key=? AND scope='family' AND family_id=?").bind(...(familyId===null?[key]:[key,familyId])).first();
 let val={};
 try{val=JSON.parse(row?.value_json||"{}")||{}}catch{val={}}
 if(useCache){
  if(settingCache.size>1000){for(const [k,v] of settingCache){if(v.until<=now)settingCache.delete(k);}}
  settingCache.set(ck,{value:val,until:now+SETTING_CACHE_TTL_MS});
 }
 return val;
}
async function saveSetting(env,key,value,s,familyId=null){
 const scope=familyId===null?"platform":"family";
 await env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,scope=excluded.scope,family_id=excluded.family_id,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(key,JSON.stringify(value),scope,familyId,s.user_id,new Date().toISOString()).run();
 settingCache.delete((familyId===null?"platform":familyId)+":"+key);
}
const familyKey=f=>"family.appearance."+f;
const memberKey=(f,u)=>"family.member.appearance."+f+"."+u;
const COPY_KEY="platform.appearance.copy";
function normalizeCopy(value){
 const out={};if(!value||typeof value!=="object"||Array.isArray(value))return out;
 for(const field of COPY_CATALOG){const entry=value[field.key];if(!entry||typeof entry!=="object")continue;const item={};for(const lang of ["en","my"]){if(typeof entry[lang]==="string"&&entry[lang].trim()&&entry[lang].length<=field.max)item[lang]=entry[lang].trim()}if(Object.keys(item).length)out[field.key]=item;}
 return out;
}
async function parse(request,limit){
 if(request.headers.get("Origin")!==new URL(request.url).origin)return {error:response({error:"Invalid request origin."},403)};
 const raw=await request.text();if(raw.length>limit)return {error:response({error:"Request too large."},413)};
 try{const value=JSON.parse(raw);if(!value||typeof value!=="object"||Array.isArray(value))throw Error();return {value}}catch{return {error:response({error:"Invalid JSON."},400)}}
}
export async function handlePortalCopy(request,env,s=null){
 const admin=new URL(request.url).pathname==="/api/admin/content";
 if(admin&&(!s||!await isAppearanceAdmin(env,s)))return response({error:"Global Admin access required."},s?403:401);
 if(request.method==="GET")return response({copy:normalizeCopy(await readSetting(env,COPY_KEY)),...(admin?{canPublish:true}:{})});
 if(!admin||request.method!=="POST")return response({error:"Method not allowed."},405);
 const {value,error}=await parse(request,18000);if(error)return error;
 if(!owns(value,"copy")||!value.copy||typeof value.copy!=="object"||Array.isArray(value.copy))return response({error:"Provide content."},400);
 for(const [key,item] of Object.entries(value.copy)){
  const field=COPY_CATALOG.find(f=>f.key===key);if(!field||!item||typeof item!=="object"||Array.isArray(item)||Object.entries(item).some(([lang,v])=>!["en","my"].includes(lang)||typeof v!=="string"||v.length>field.max))return response({error:"Invalid content field or length."},400);
 }
 const copy=normalizeCopy(value.copy);await saveSetting(env,COPY_KEY,copy,s);
 return response({copy,canPublish:true});
}
const profileAssetKey=(familyId,id)=>"family.profile.asset."+familyId+"."+id;
export async function readProfileAsset(env,familyId,id){return readSetting(env,profileAssetKey(familyId,id),familyId)}
export async function saveUploadedProfile(env,s,asset,crop){
 const key=memberKey(s.family_id,s.user_id),current=await readSetting(env,key,s.family_id),now=new Date().toISOString();
 const statement=(k,v)=>env.DB.prepare("INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(k,JSON.stringify(v),"family",s.family_id,s.user_id,now);
 await env.DB.batch([statement(profileAssetKey(s.family_id,asset.id),asset),statement(key,{...current,profilePhoto:{id:asset.id,crop}})]);
 return getSpace(env,s);
}
async function approvedPhoto(env,familyId,reference){
 const id=typeof reference==="string"?reference:reference?.id;
 const crop=reference?.crop;
 if(typeof reference==="object"&&reference!==null&&!validCrop(crop))return null;
 if(typeof id!=="string"||!id||id.length>100)return null;
 const asset=await readProfileAsset(env,familyId,id);
 if(asset.driveFileId){const url="/api/family/appearance/photo/"+encodeURIComponent(id)+cropFragment(crop);return {id,url,coverUrl:url};}
 const row=await env.DB.prepare("SELECT id, thumbnail_drive_file_id AS thumbnail, viewer_drive_file_id AS viewer FROM family_media WHERE id=? AND family_id=? AND moderation_status='approved' AND media_type='image' AND mime_type IN ('image/jpeg','image/png','image/webp','image/gif','image/avif')").bind(id,familyId).first();
 return row?{id:row.id,url:"/api/memories/"+encodeURIComponent(row.id)+"/"+(crop?"viewer":"thumbnail")+cropFragment(crop),coverUrl:"/api/memories/"+encodeURIComponent(row.id)+"/viewer"+cropFragment(crop)}:null;
}
function palettes(value){return {surfaceStyle:["standard","crystal"].includes(value.surfaceStyle)?value.surfaceStyle:null,lightPalette:LIGHT.has(value.lightPalette)?value.lightPalette:null,darkPalette:DARK.has(value.darkPalette)?value.darkPalette:null}}
const cleanText=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
function cleanBio(value){
 const v=value&&typeof value==="object"&&!Array.isArray(value)?value:{};
 const arr=(a,n,max)=>Array.isArray(a)?a.slice(0,n).map(x=>cleanText(x,max)).filter(Boolean):[];
 return {title:cleanText(v.title,100),quote:cleanText(v.quote,300),birthday:/^\d{4}-\d{2}-\d{2}$/.test(v.birthday||"")?v.birthday:"",focus:cleanText(v.focus,200),favorites:arr(v.favorites,20,60),traits:arr(v.traits,6,160),milestones:Array.isArray(v.milestones)?v.milestones.slice(0,20).map(x=>({date:cleanText(x?.date,40),title:cleanText(x?.title,120),description:cleanText(x?.description,500)})).filter(x=>x.title):[],coverPhoto:v.coverPhoto??null};
}
async function bioFor(env,s,value){const details=cleanBio(value.bioDetails);const cover=await approvedPhoto(env,s.family_id,details.coverPhoto);return {...details,coverPhoto:cover?details.coverPhoto:null,coverUrl:cover?.coverUrl||null}}
async function familyNotes(env,s,value){
 const target=typeof value.memberId==="string"?value.memberId:"";
 if(!target||target.length>100)return response({error:"Choose a family member."},400);
 const member=await env.DB.prepare("SELECT user_id FROM family_members WHERE family_id=? AND user_id=? AND status='active' AND role<>'guest'").bind(s.family_id,target).first();
 if(!member)return response({error:"Member not found."},404);
 const prefix="family.bio.note."+s.family_id+"."+target+".";
 if(value.action==="addBioNote"){if(target===s.user_id)return response({error:"Write a note for another family member."},400);const body=typeof value.text==="string"?value.text.trim():"";if(!body||body.length>1000)return response({error:"Write a note of up to 1,000 characters."},400);const id=crypto.randomUUID(),createdAt=new Date().toISOString();await saveSetting(env,prefix+id,{id,authorId:s.user_id,text:body,createdAt},s,s.family_id);}
 const rows=await env.DB.prepare("SELECT value_json FROM app_settings WHERE scope='family' AND family_id=? AND key>=? AND key<? ORDER BY updated_at DESC LIMIT 100").bind(s.family_id,prefix,prefix.slice(0,-1)+"/").all();
 return response({notes:(rows.results||[]).flatMap(row=>{try{return [JSON.parse(row.value_json)]}catch{return []}})});
}
async function getSpace(env,s){
 const [family,member]=await Promise.all([readSetting(env,familyKey(s.family_id),s.family_id),readSetting(env,memberKey(s.family_id,s.user_id),s.family_id)]);
 const [familyPhoto,coverPhoto,profilePhoto]=await Promise.all([approvedPhoto(env,s.family_id,family.familyPhoto),approvedPhoto(env,s.family_id,family.coverPhoto),approvedPhoto(env,s.family_id,member.profilePhoto)]);
 const roomPhotos=await Promise.all(roomFields.map(field=>approvedPhoto(env,s.family_id,family[field])));
 return {canManage:canManage(s),family:{...palettes(family),familyPhoto,coverPhoto,roomPhotos},member:{...palettes(member),profilePhoto,biography:member.biography||"",bioDetails:await bioFor(env,s,member)}};
}
export async function handleSpaceCustomization(request,env,s){
 if(!s)return response({error:"Unauthorized."},401);
 if(s.role==="guest")return response({error:"Guest accounts cannot access private appearance settings."},403);
 if(request.method==="GET")return response(await getSpace(env,s));
 if(request.method==="POST"){const {value,error}=await parse(request,5000);if(error)return error;if(["bioNotes","addBioNote"].includes(value.action))return familyNotes(env,s,value);if(value.action!=="presence")return response({error:"Invalid action."},400);const prefix="family.presence."+s.family_id+".";const now=new Date().toISOString();await saveSetting(env,prefix+s.user_id,{lastActive:now},s,s.family_id);const rows=await env.DB.prepare("SELECT a.key,a.value_json FROM app_settings a JOIN family_members fm ON fm.family_id=a.family_id AND fm.user_id=substr(a.key,?) AND fm.status='active' AND fm.role<>'guest' WHERE a.scope='family' AND a.family_id=? AND a.key>=? AND a.key<?").bind(prefix.length+1,s.family_id,prefix,prefix.slice(0,-1)+"/").all();return response({presence:(rows.results||[]).map(row=>({id:row.key.slice(prefix.length),lastActive:JSON.parse(row.value_json).lastActive})),serverTime:now});}
 if(request.method!=="PATCH")return response({error:"Method not allowed."},405);
 const {value,error}=await parse(request,50000);if(error)return error;
 const scope=value.scope;if(!["family","member"].includes(scope))return response({error:"Choose a settings scope."},400);
 if(scope==="family"&&!canManage(s))return response({error:"Only the family owner or admin can change shared appearance."},403);
 const fields=scope==="family"?sharedFields:memberFields,patch=value.patch;
 if(!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!fields.includes(k)))return response({error:"Invalid appearance field."},400);
 for(const [key,val] of Object.entries(patch)){
  if(val===null)continue;
  if(key==="surfaceStyle"){if(!["standard","crystal"].includes(val))return response({error:"Unsupported surface style."},400)}
  else if(key==="biography"){if(typeof val!=="string"||val.length>12000)return response({error:"Biography must be 12,000 characters or fewer."},400)}
  else if(key==="bioDetails"){if(typeof val!=="object"||Array.isArray(val))return response({error:"Invalid biography details."},400);const details=cleanBio(val);if(details.coverPhoto&&!await approvedPhoto(env,s.family_id,details.coverPhoto))return response({error:"Choose an approved family cover photo."},404);patch[key]=details;}
  else if(key.endsWith("Palette")){if(!(key==="lightPalette"?LIGHT:DARK).has(val))return response({error:"Unsupported palette."},400)}
  else if(!await approvedPhoto(env,s.family_id,val))return response({error:"Choose an approved photo from your own family."},404);
 }
 let target=s.user_id;
 if(value.memberId&&value.memberId!==s.user_id){if(scope!=="member"||!canManage(s)||Object.keys(patch).some(k=>!["biography","bioDetails","profilePhoto"].includes(k)))return response({error:"Not allowed."},403);const member=await env.DB.prepare("SELECT user_id FROM family_members WHERE family_id=? AND user_id=? AND status='active'").bind(s.family_id,value.memberId).first();if(!member)return response({error:"Member not found."},404);target=member.user_id;}
 const key=scope==="family"?familyKey(s.family_id):memberKey(s.family_id,target);
 const current=await readSetting(env,key,s.family_id);await saveSetting(env,key,{...current,...patch},s,s.family_id);
 return response(await getSpace(env,s));
}
export async function memberProfilePhotos(env,s,members){
 if(s.role==="guest")return members;
 const prefix="family.member.appearance."+s.family_id+".";
 const rows=await env.DB.prepare("SELECT key,value_json FROM app_settings WHERE scope='family' AND family_id=? AND key>=? AND key<?").bind(s.family_id,prefix,prefix.slice(0,-1)+"/").all();
 const settings=new Map((rows.results||[]).map(row=>[row.key.slice(prefix.length),row.value_json]));
 return Promise.all(members.map(async member=>{let value={};try{value=JSON.parse(settings.get(member.id)||"{}")||{}}catch{};const photo=await approvedPhoto(env,s.family_id,value.profilePhoto);return {...member,profilePhoto:photo?.url||null,profilePhotoRef:photo?value.profilePhoto:null,biography:typeof value.biography==="string"?value.biography:"",bioDetails:await bioFor(env,s,value)}}));
}
