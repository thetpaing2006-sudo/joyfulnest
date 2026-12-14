// Apply schema through a reviewed D1 migration before enabling the gateway.
export const EMAIL_KPI_SCHEMA = [
 "CREATE TABLE IF NOT EXISTS email_acceptance_ledger (email_id TEXT PRIMARY KEY, email_type TEXT NOT NULL CHECK(email_type IN ('invitation','security','notification')), provider TEXT NOT NULL CHECK(provider IN ('brevo','mailjet','resend')), primary_provider TEXT NOT NULL CHECK(primary_provider IN ('brevo','mailjet','resend')), provider_message_id TEXT NOT NULL, accepted_at TEXT NOT NULL, delivered_at TEXT, UNIQUE(provider,provider_message_id))",
 "CREATE INDEX IF NOT EXISTS idx_email_acceptance_period ON email_acceptance_ledger(accepted_at,provider,email_type)"
];
export async function recordEmailAcceptance(db,{emailId,type,provider,primaryProvider,providerMessageId}){
 if(!emailId||!providerMessageId)throw new Error("Missing email identity");
 return db.prepare("INSERT INTO email_acceptance_ledger(email_id,email_type,provider,primary_provider,provider_message_id,accepted_at) VALUES(?,?,?,?,?,?) ON CONFLICT(email_id) DO NOTHING").bind(emailId,type,provider,primaryProvider,providerMessageId,new Date().toISOString()).run();
}
export async function emailAcceptanceKpi(db,{from,to}){
 if(!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to))||Date.parse(from)>=Date.parse(to))throw new Error("Invalid KPI period");
 const result=await db.prepare("SELECT provider,email_type,COUNT(*) AS accepted,SUM(CASE WHEN delivered_at IS NOT NULL THEN 1 ELSE 0 END) AS delivered,SUM(CASE WHEN provider<>primary_provider THEN 1 ELSE 0 END) AS failover_success FROM email_acceptance_ledger WHERE accepted_at>=? AND accepted_at<? GROUP BY provider,email_type").bind(new Date(from).toISOString(),new Date(to).toISOString()).all();
 const rows=result.results||[];
 const via={brevo:0,mailjet:0,resend:0};
 let accepted=0,delivered=0,failoverSuccess=0;
 for(const row of rows){via[row.provider]+=Number(row.accepted);accepted+=Number(row.accepted);delivered+=Number(row.delivered);failoverSuccess+=Number(row.failover_success);}
 return {accepted,delivered,failoverSuccess,via,byProviderAndType:rows};
}
