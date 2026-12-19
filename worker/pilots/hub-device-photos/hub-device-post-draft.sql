-- Local fixture only. Production DB and worker route remain unchanged.
CREATE TABLE hub_device_posts (
 post_id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 batch_id TEXT NOT NULL UNIQUE,
 payload_hash TEXT NOT NULL CHECK(length(payload_hash)=64 AND payload_hash NOT GLOB '*[^0-9a-f]*'),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id)
);
CREATE TRIGGER hub_device_post_insert_guard BEFORE INSERT ON hub_device_posts
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_batches b JOIN family_hub_posts p ON p.id=NEW.post_id AND p.family_id=b.family_id AND p.author_user_id=b.user_id
 JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 JOIN family_members m ON m.family_id=b.family_id AND m.user_id=b.user_id AND m.status='active' AND m.role<>'guest'
 JOIN users u ON u.id=m.user_id AND u.status='active'
 WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND b.state='sealed' AND p.deleted_at IS NULL AND p.visibility='family'
)
BEGIN SELECT RAISE(ABORT,'invalid device post link'); END;
CREATE TRIGGER hub_device_post_immutable BEFORE UPDATE ON hub_device_posts
BEGIN SELECT RAISE(ABORT,'immutable device post reference'); END;
CREATE TRIGGER hub_device_post_no_delete BEFORE DELETE ON hub_device_posts
BEGIN SELECT RAISE(ABORT,'device post requires lifecycle reconciliation'); END;
