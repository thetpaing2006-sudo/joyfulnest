-- Apply once to production D1 before deploying the memory upload event producer.
-- The D1 migration executor should execute this file atomically.
CREATE TABLE notifications_next (
 id TEXT PRIMARY KEY,
 recipient_user_id TEXT NOT NULL,
 family_id TEXT NOT NULL,
 actor_user_id TEXT NOT NULL,
 event_type TEXT NOT NULL CHECK(event_type IN ('family_post','memory_upload')),
 resource_id TEXT NOT NULL,
 created_at TEXT NOT NULL,
 read_at TEXT,
 UNIQUE(recipient_user_id,event_type,resource_id)
);
INSERT INTO notifications_next(id,recipient_user_id,family_id,actor_user_id,event_type,resource_id,created_at,read_at)
 SELECT id,recipient_user_id,family_id,actor_user_id,event_type,resource_id,created_at,read_at FROM notifications;
DROP TABLE notifications;
ALTER TABLE notifications_next RENAME TO notifications;
CREATE INDEX idx_notifications_inbox ON notifications(recipient_user_id,created_at DESC,id DESC);
CREATE INDEX idx_notifications_unread ON notifications(recipient_user_id,read_at,created_at DESC);
