-- Optimize family presence lookups.
CREATE INDEX IF NOT EXISTS idx_sessions_presence
ON sessions(family_id,last_seen_at,expires_at,user_id);
