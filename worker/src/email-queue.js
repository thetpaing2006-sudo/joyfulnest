import {loadEmailSettings} from "./email-settings.js";
import {reserveEmailQuota} from "./email-quota.js";
import {EMAIL_ROUTES,submitEmail,providerConfigured} from "./email-gateway.js";
export const EMAIL_QUEUE_SCHEMA=[
"CREATE TABLE IF NOT EXISTS email_queue (id TEXT PRIMARY KEY, email_type TEXT NOT NULL CHECK(email_type IN ('invitation','security','notification')), payload_encrypted TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','accepted','unknown','failed')), available_at TEXT NOT NULL, lease_token TEXT, lease_until TEXT, attempts INTEGER NOT NULL DEFAULT 0, provider TEXT, provider_message_id TEXT, created_at TEXT NOT NULL)",
"CREATE INDEX IF NOT EXISTS idx_email_queue_pending ON email_queue(state,available_at)"
];
export async function enqueueEmail(db,{id,type,encryptedPayload}){
 if(!id||!EMAIL_ROUTES[type]||!encryptedPayload)throw new Error("Invalid queue item");
 const now=new Date().toISOString();
 return db.prepare("INSERT INTO email_queue(id,email_type,payload_encrypted,available_at,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(id,type,encryptedPayload,now,now).run();
}
export async function processEmailQueue(env,{decrypt,fetcher=fetch,limit=10,limits}){
 const settings=await loadEmailSettings(env.DB);
 const db=env.DB, now=new Date().toISOString();
 // An interrupted send might have been accepted remotely. Never blindly resend it.
 await db.prepare("UPDATE email_queue SET state='unknown',lease_token=NULL,lease_until=NULL WHERE state='sending' AND lease_until<=?").bind(now).run();
 const rows=(await db.prepare("SELECT id FROM email_queue WHERE state='pending' AND available_at<=? ORDER BY CASE email_type WHEN 'security' THEN 0 ELSE 1 END,created_at LIMIT ?").bind(now,Math.max(1,Math.min(20,Number(limit)||10))).all()).results||[];
 for(const row of rows){
  const token=crypto.randomUUID(),lease=new Date(Date.now()+120000).toISOString();
  const job=await db.prepare("UPDATE email_queue SET state='sending',lease_token=?,lease_until=?,attempts=attempts+1 WHERE id=? AND state='pending' RETURNING *").bind(token,lease,row.id).first();
  if(!job)continue;
  let outcome={state:"unavailable"},route=settings.routes[job.email_type];
  try{
   const message=await decrypt(job.payload_encrypted);
   for(const provider of route.providers){
    const attemptId=crypto.randomUUID();
    if(!providerConfigured(env,provider)||!await reserveEmailQuota(db,provider,job.email_type,limits??settings.limits,new Date(),attemptId))continue;
    outcome=await submitEmail(env,provider,{...message,id:job.id,type:job.email_type},fetcher,settings);
    // Diagnostics must never change the send outcome or trigger a resend.
    try{await db.prepare("UPDATE email_quota_attempts SET outcome=?,http_status=? WHERE id=?").bind(outcome.state,Number.isInteger(outcome.status)?outcome.status:null,attemptId).run();}catch{console.warn('Email diagnostics unavailable');}
    if(outcome.state!=="unavailable")break;
   }
  }catch{outcome={state:"unknown"};}
  if(outcome.state==="accepted"){
   const acceptedAt=new Date().toISOString();
   await db.batch([
    db.prepare("INSERT INTO email_acceptance_ledger(email_id,email_type,provider,primary_provider,provider_message_id,accepted_at) SELECT id,email_type,?,?,?,? FROM email_queue WHERE id=? AND state='sending' AND lease_token=? ON CONFLICT(email_id) DO NOTHING").bind(outcome.provider,route.providers[0],outcome.id,acceptedAt,job.id,token),
    db.prepare("UPDATE email_queue SET state='accepted',provider=?,provider_message_id=?,payload_encrypted='',lease_token=NULL,lease_until=NULL WHERE id=? AND state='sending' AND lease_token=?").bind(outcome.provider,outcome.id,job.id,token)
   ]);
  }else{
   const state=outcome.state==="unknown"?"unknown":outcome.state==="unavailable"&&job.attempts<5?"pending":"failed";
   const next=new Date(Date.now()+Math.min(3600000,60000*2**job.attempts)).toISOString();
   await db.prepare("UPDATE email_queue SET state=?,available_at=?,provider=?,lease_token=NULL,lease_until=NULL WHERE id=? AND state='sending' AND lease_token=?").bind(state,next,outcome.provider||null,job.id,token).run();
  }
 }
}
