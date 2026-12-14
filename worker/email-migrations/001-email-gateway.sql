-- Apply to the primary D1 database before enabling email processing.
CREATE TABLE IF NOT EXISTS email_acceptance_ledger (email_id TEXT PRIMARY KEY, email_type TEXT NOT NULL CHECK(email_type IN ('invitation','security','notification')), provider TEXT NOT NULL CHECK(provider IN ('brevo','mailjet','resend')), primary_provider TEXT NOT NULL CHECK(primary_provider IN ('brevo','mailjet','resend')), provider_message_id TEXT NOT NULL, accepted_at TEXT NOT NULL, delivered_at TEXT, UNIQUE(provider,provider_message_id));

CREATE INDEX IF NOT EXISTS idx_email_acceptance_period ON email_acceptance_ledger(accepted_at,provider,email_type);

CREATE TABLE IF NOT EXISTS email_queue (id TEXT PRIMARY KEY, email_type TEXT NOT NULL CHECK(email_type IN ('invitation','security','notification')), payload_encrypted TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','accepted','unknown','failed')), available_at TEXT NOT NULL, lease_token TEXT, lease_until TEXT, attempts INTEGER NOT NULL DEFAULT 0, provider TEXT, provider_message_id TEXT, created_at TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS idx_email_queue_pending ON email_queue(state,available_at);

CREATE TABLE IF NOT EXISTS email_quota_attempts (id TEXT PRIMARY KEY, provider TEXT NOT NULL CHECK(provider IN ('brevo','mailjet','resend')), email_type TEXT NOT NULL CHECK(email_type IN ('invitation','security','notification')), reserved_at TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS idx_email_quota_period ON email_quota_attempts(provider,reserved_at);

CREATE TABLE IF NOT EXISTS email_settings (id INTEGER PRIMARY KEY CHECK(id=1), config_json TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL);
