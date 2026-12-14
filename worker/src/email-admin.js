import {renderEmail} from "./email-templates.js";
import {enqueueEmail} from "./email-queue.js";
import {isAppearanceAdmin} from "./platform-appearance.js";
import {loadEmailSettings,saveEmailSettings,validateEmailSettings} from "./email-settings.js";
import {emailAcceptanceKpi} from "./email-kpi.js";
import {providerConfigured} from "./email-gateway.js";
import {DEFAULT_EMAIL_LIMITS} from "./email-quota.js";
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export async function handleEmailAdmin(request,env,session,{encrypt}={}){
 if(!session)return reply({error:"Sign in required."},401);
 if(!await isAppearanceAdmin(env,session))return reply({error:"Global Admin only."},403);
 if(request.method==="GET"){
  const now=new Date(),day=now.toISOString().slice(0,10)+"T00:00:00.000Z",month=day.slice(0,7)+"-01T00:00:00.000Z";
  const period=new URL(request.url).searchParams.get("period")||"today";
  const from={today:day,month,week:new Date(now.getTime()-7*86400000).toISOString(),all:"1970-01-01T00:00:00.000Z"}[period];
  if(!from)return reply({error:"Invalid period."},400);
  const [settings,kpi,queue,usage]=await Promise.all([
   loadEmailSettings(env.DB),emailAcceptanceKpi(env.DB,{from,to:now.toISOString()}),
   env.DB.prepare("SELECT state,COUNT(*) AS count FROM email_queue GROUP BY state").all(),
   env.DB.prepare("SELECT provider,COUNT(*) AS monthly,SUM(CASE WHEN reserved_at>=? THEN 1 ELSE 0 END) AS daily FROM email_quota_attempts WHERE reserved_at>=? GROUP BY provider").bind(day,month).all()
  ]);
  let diagnostics=[];try{diagnostics=(await env.DB.prepare("SELECT provider,reserved_at,outcome,http_status FROM email_quota_attempts WHERE provider IN ('brevo','mailjet','resend') AND id IN (SELECT id FROM (SELECT id FROM email_quota_attempts WHERE provider='brevo' ORDER BY reserved_at DESC,id DESC LIMIT 1) UNION ALL SELECT id FROM (SELECT id FROM email_quota_attempts WHERE provider='mailjet' ORDER BY reserved_at DESC,id DESC LIMIT 1) UNION ALL SELECT id FROM (SELECT id FROM email_quota_attempts WHERE provider='resend' ORDER BY reserved_at DESC,id DESC LIMIT 1))").all()).results||[];}catch{/* Migration not yet applied. */}
  return reply({diagnostics,settings,kpi,queue:queue.results,usage:usage.results,limits:settings.limits,quotaCeilings:DEFAULT_EMAIL_LIMITS,enabled:env.EMAIL_GATEWAY_ENABLED==="true",providers:Object.fromEntries(["brevo","mailjet","resend"].map(p=>[p,{configured:providerConfigured(env,p)}]))});
 }
 if(request.method!=="POST")return reply({error:"Method not allowed."},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 let input;try{const raw=await request.text();if(raw.length>50000)return reply({error:"Request too large."},413);input=JSON.parse(raw);if(!input||typeof input!=="object"||Array.isArray(input))throw Error();}catch{return reply({error:"Invalid configuration."},400);}
 if(input.action==="preview"||input.action==="test"){
  try{
   const type=input.type,lang=input.lang;
   if(!["invitation","security","notification"].includes(type)||!["en","my"].includes(lang))return reply({error:"Invalid template selection."},400);
   const settings=input.action==="preview"?validateEmailSettings(input.settings||{}):await loadEmailSettings(env.DB);
   const t=settings.templates[type][lang]||{subject:"Joyfulnest email test",heading:lang==="my"?"စမ်းသပ်အီးမေးလ်":"Email preview",body:lang==="my"?"ဤစာသည် စမ်းသပ်စာသာ ဖြစ်ပါသည်။":"This is a sample email. No account action is required.",buttonText:lang==="my"?"ကြည့်ရန်":"Visit Joyfulnest",footer:settings.brand.name};
   const rendered=renderEmail({...t,brand:settings.brand,lang,actionUrl:"https://joyfulnest.life/"});
   if(input.action==="preview")return reply({subject:t.subject,...rendered});
   if(env.EMAIL_GATEWAY_ENABLED!=="true"||!encrypt)return reply({error:"Email gateway disabled."},503);
   const user=await env.DB.prepare("SELECT email FROM users WHERE id=?").bind(session.user_id).first();
   if(!user?.email)return reply({error:"Admin account email unavailable."},400);
   // One test per admin per UTC minute; tests use notification quota, not security reserve.
   const id="test:"+session.user_id+":"+Math.floor(Date.now()/60000);
   const encryptedPayload=await encrypt(JSON.stringify({to:user.email,subject:"[TEST] "+t.subject,...rendered,testType:type}));
   const result=await enqueueEmail(env.DB,{id,type:"notification",encryptedPayload});
   return reply({queued:Number(result.meta?.changes||0)===1,id,recipient:user.email},202);
  }catch{return reply({error:"Unable to prepare email."},400);}
 }
 try{return reply({settings:await saveEmailSettings(env.DB,input,session.user_id)});}catch{return reply({error:"Unable to save email configuration."},400);}
}
