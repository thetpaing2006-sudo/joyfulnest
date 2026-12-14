import {DEFAULT_EMAIL_LIMITS} from "./email-quota.js";
import {EMAIL_ROUTES} from "./email-gateway.js";
import {DEFAULT_BRAND} from "./email-templates.js";
export const EMAIL_SETTINGS_SCHEMA="CREATE TABLE IF NOT EXISTS email_settings (id INTEGER PRIMARY KEY CHECK(id=1), config_json TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)";
export function validateEmailSettings(input){
 const routes={};
 for(const type of Object.keys(EMAIL_ROUTES)){
  const r=input.routes?.[type]||EMAIL_ROUTES[type];
  if(!/^[a-z0-9._+-]+@joyfulnest\.life$/i.test(r.from)||!Array.isArray(r.providers)||r.providers.length!==3||new Set(r.providers).size!==3||r.providers.some(p=>!["brevo","mailjet","resend"].includes(p)))throw new Error("Invalid email route");
  routes[type]={from:r.from,providers:[...r.providers]};
 }
 const brand={...DEFAULT_BRAND,...input.brand};
 const logo=new URL(brand.logo);
 if(logo.origin!=="https://joyfulnest.life"||logo.username||logo.password||!/^#[0-9a-f]{6}$/i.test(brand.color)||typeof brand.name!=="string"||!brand.name.trim()||brand.name.length>80||/[\r\n<>]/.test(brand.name))throw new Error("Invalid branding");
 const templates={};
 for(const type of Object.keys(routes)){
  templates[type]={};
  for(const lang of ["en","my"]){
   const t=input.templates?.[type]?.[lang];if(!t)continue;
   const clean={};
   for(const [key,max] of Object.entries({subject:200,heading:200,body:5000,buttonText:100,footer:500})){
    if(typeof t[key]!=="string"||t[key].length>max||(key==="subject"&&/[\r\n]/.test(t[key])))throw new Error("Invalid template");
    clean[key]=t[key];
   }
   templates[type][lang]=clean;
  }
 }
 const limits={};
 for(const [provider,ceiling] of Object.entries(DEFAULT_EMAIL_LIMITS)){
  const {daily,monthly,reserve}=input.limits?.[provider]??ceiling;
  if(![daily,monthly,reserve].every(Number.isSafeInteger)||daily<0||monthly<0||reserve<0||daily>ceiling.daily||monthly>ceiling.monthly||reserve>daily||reserve>monthly)throw new Error("Invalid email quota");
  limits[provider]={daily,monthly,reserve};
 }
 return {routes,limits,brand:{name:brand.name,logo:logo.href,color:brand.color},templates};
}
export async function loadEmailSettings(db){
 const row=await db.prepare("SELECT config_json FROM email_settings WHERE id=1").first();
 return validateEmailSettings(row?JSON.parse(row.config_json):{});
}
export async function saveEmailSettings(db,input,actor){
 const config=validateEmailSettings(input);
 await db.prepare("INSERT INTO email_settings(id,config_json,updated_by,updated_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET config_json=excluded.config_json,updated_by=excluded.updated_by,updated_at=excluded.updated_at").bind(JSON.stringify(config),actor,new Date().toISOString()).run();
 return config;
}
