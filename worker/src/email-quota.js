// Conservative local attempt budgets; provider-side limits can be lower.
export const DEFAULT_EMAIL_LIMITS={brevo:{daily:300,monthly:9000,reserve:30},mailjet:{daily:200,monthly:6000,reserve:20},resend:{daily:100,monthly:3000,reserve:20}};
export const EMAIL_QUOTA_SCHEMA=[
"CREATE TABLE IF NOT EXISTS email_quota_attempts (id TEXT PRIMARY KEY, provider TEXT NOT NULL CHECK(provider IN ('brevo','mailjet','resend')), email_type TEXT NOT NULL CHECK(email_type IN ('invitation','security','notification')), reserved_at TEXT NOT NULL)",
"CREATE INDEX IF NOT EXISTS idx_email_quota_period ON email_quota_attempts(provider,reserved_at)"
];
export async function reserveEmailQuota(db,provider,type,limits=DEFAULT_EMAIL_LIMITS,clock=new Date(),attemptId=crypto.randomUUID()){
 const ceiling=DEFAULT_EMAIL_LIMITS[provider],cfg=limits[provider];
 if(!ceiling||!cfg||!['invitation','security','notification'].includes(type))throw new Error("Invalid quota configuration");
 const {daily,monthly,reserve}=cfg;
 if(![daily,monthly,reserve].every(Number.isSafeInteger)||daily<0||monthly<0||reserve<0||reserve>daily||daily>ceiling.daily||monthly>ceiling.monthly)throw new Error("Invalid quota limits");
 const now=clock.toISOString(),day=now.slice(0,10)+"T00:00:00.000Z",month=now.slice(0,7)+"-01T00:00:00.000Z";
 const dailyCap=type==="security"?daily:daily-reserve;
 const monthlyCap=type==="security"?monthly:Math.max(0,monthly-reserve);
 const result=await db.prepare("INSERT INTO email_quota_attempts(id,provider,email_type,reserved_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM email_quota_attempts WHERE provider=? AND reserved_at>=?)<? AND (SELECT COUNT(*) FROM email_quota_attempts WHERE provider=? AND reserved_at>=?)<?").bind(attemptId,provider,type,now,provider,day,dailyCap,provider,month,monthlyCap).run();
 return Number(result.meta?.changes||0)===1;
}
