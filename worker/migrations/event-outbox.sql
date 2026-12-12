CREATE TABLE IF NOT EXISTS event_outbox (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 actor_user_id TEXT NOT NULL,
 event_type TEXT NOT NULL,
 resource_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','delivered','failed')),
 attempts INTEGER NOT NULL DEFAULT 0,
 available_at TEXT NOT NULL,
 lease_until TEXT,
 lease_token TEXT,
 last_error TEXT,
 UNIQUE(family_id,event_type,resource_id)
);
CREATE INDEX IF NOT EXISTS idx_event_outbox_pending ON event_outbox(status,available_at,id);
CREATE INDEX IF NOT EXISTS idx_event_outbox_lease ON event_outbox(status,lease_until);
