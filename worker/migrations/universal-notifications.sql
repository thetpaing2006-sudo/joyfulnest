CREATE TABLE IF NOT EXISTS notifications (
 id TEXT PRIMARY KEY,
 recipient_user_id TEXT NOT NULL,
 family_id TEXT NOT NULL,
 actor_user_id TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('family_post')),
 resource_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 read_at TEXT,
 UNIQUE(recipient_user_id,event_type,resource_id)
);
CREATE INDEX IF NOT EXISTS idx_notifications_inbox ON notifications(recipient_user_id,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(recipient_user_id,read_at,created_at DESC);
