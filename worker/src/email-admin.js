import {isAppearanceAdmin} from "./platform-appearance.js";
import {loadEmailSettings,saveEmailSettings} from "./email-settings.js";
import {emailAcceptanceKpi} from "./email-kpi.js";
import {providerConfigured} from "./email-gateway.js";
import {DEFAULT_EMAIL_LIMITS} from "./email-quota.js";
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export async function handleEmailAdmin(request,env,session){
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
  return reply({settings,kpi,queue:queue.results,usage:usage.results,limits:DEFAULT_EMAIL_LIMITS,enabled:env.EMAIL_GATEWAY_ENABLED==="true",providers:Object.fromEntries(["brevo","mailjet","resend"].map(p=>[p,{configured:providerConfigured(env,p)}]))});
 }
 if(request.method!=="POST")return reply({error:"Method not allowed."},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return reply({error:"Invalid origin."},403);
 let input;try{const raw=await request.text();if(raw.length>50000)return reply({error:"Request too large."},413);input=JSON.parse(raw);if(!input||typeof input!=="object"||Array.isArray(input))throw Error();}catch{return reply({error:"Invalid configuration."},400);}
 try{return reply({settings:await saveEmailSettings(env.DB,input,session.user_id)});}catch{return reply({error:"Unable to save email configuration."},400);}
}
