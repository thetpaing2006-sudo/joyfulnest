-- JN-V8-004C2A: LOCAL FIXTURE ONLY. Not a deployment migration.
-- Drive is the proposed durable store; D1 holds only bounded metadata.
-- No link to family_memory_albums or family_media.
PRAGMA foreign_keys=ON;
CREATE TABLE hub_device_batches (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 request_id TEXT NOT NULL,
 drive_account_id TEXT,
 state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','sealed','abandoned')),
 photo_count INTEGER NOT NULL CHECK(photo_count BETWEEN 1 AND 9),
 total_bytes INTEGER NOT NULL CHECK(total_bytes BETWEEN 1 AND 2250000),
 created_at TEXT NOT NULL,
 expires_at TEXT NOT NULL CHECK(expires_at>created_at),
 UNIQUE(family_id,user_id,request_id),
 UNIQUE(id,family_id)
);
CREATE TABLE hub_device_photos (
 id TEXT PRIMARY KEY,
 batch_id TEXT NOT NULL,
 family_id TEXT NOT NULL,
 position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),
 caption TEXT NOT NULL CHECK(length(caption)<=300),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 250000),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 1280),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 1280),
 drive_file_id TEXT UNIQUE,
 state TEXT NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','allocated','verified')),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id),
 UNIQUE(batch_id,position),
 CHECK((state='reserved' AND drive_file_id IS NULL) OR (state IN ('allocated','verified') AND drive_file_id IS NOT NULL))
);
-- Metadata cannot be silently rewritten after a photo has been reserved.
CREATE TRIGGER hub_device_photo_immutable BEFORE UPDATE ON hub_device_photos
WHEN NEW.id IS NOT OLD.id OR NEW.batch_id IS NOT OLD.batch_id OR NEW.family_id IS NOT OLD.family_id
 OR NEW.position IS NOT OLD.position OR NEW.caption IS NOT OLD.caption OR NEW.sha256 IS NOT OLD.sha256
 OR NEW.bytes IS NOT OLD.bytes OR NEW.width IS NOT OLD.width OR NEW.height IS NOT OLD.height
 OR (OLD.drive_file_id IS NOT NULL AND NEW.drive_file_id IS NOT OLD.drive_file_id)
 OR NOT ((OLD.state='reserved' AND NEW.state='allocated') OR (OLD.state='allocated' AND NEW.state='verified'))
BEGIN SELECT RAISE(ABORT,'invalid photo transition'); END;
CREATE TRIGGER hub_device_batch_transition BEFORE UPDATE ON hub_device_batches
WHEN NEW.id IS NOT OLD.id OR NEW.family_id IS NOT OLD.family_id OR NEW.user_id IS NOT OLD.user_id
 OR NEW.request_id IS NOT OLD.request_id OR NEW.drive_account_id IS NOT OLD.drive_account_id
 OR NEW.photo_count IS NOT OLD.photo_count OR NEW.total_bytes IS NOT OLD.total_bytes
 OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
 OR OLD.state<>'reserved' OR NEW.state NOT IN ('sealed','abandoned')
BEGIN SELECT RAISE(ABORT,'invalid batch transition'); END;
CREATE TRIGGER hub_device_seal_guard BEFORE UPDATE OF state ON hub_device_batches
WHEN NEW.state='sealed' AND (
 (SELECT count(*) FROM hub_device_photos WHERE batch_id=OLD.id AND family_id=OLD.family_id AND state='verified')<>OLD.photo_count
 OR (SELECT count(*) FROM hub_device_photos WHERE batch_id=OLD.id AND family_id=OLD.family_id)<>OLD.photo_count
 OR (SELECT coalesce(sum(bytes),0) FROM hub_device_photos WHERE batch_id=OLD.id AND family_id=OLD.family_id)<>OLD.total_bytes
 OR (SELECT coalesce(max(position),-1) FROM hub_device_photos WHERE batch_id=OLD.id AND family_id=OLD.family_id)<>OLD.photo_count-1
)
BEGIN SELECT RAISE(ABORT,'incomplete verified batch'); END;
CREATE INDEX hub_device_expiry ON hub_device_batches(state,expires_at,id);
CREATE TRIGGER hub_device_insert_guard BEFORE INSERT ON hub_device_photos
WHEN NOT EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND b.state='reserved' AND NEW.position<b.photo_count)
 OR NEW.state<>'reserved'
 OR (SELECT coalesce(sum(bytes),0) FROM hub_device_photos WHERE batch_id=NEW.batch_id AND family_id=NEW.family_id)+NEW.bytes>
 (SELECT total_bytes FROM hub_device_batches WHERE id=NEW.batch_id AND family_id=NEW.family_id)
BEGIN SELECT RAISE(ABORT,'invalid reservation row'); END;
-- JN-V8-004C2B. Fixture only. Not a D1 deployment migration.
CREATE TABLE hub_device_drive_targets (
 batch_id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 drive_account_id TEXT,
 root_folder_id TEXT NOT NULL,
 folder_id TEXT NOT NULL CHECK(folder_id<>root_folder_id),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id)
);
CREATE TRIGGER hub_device_target_no_change BEFORE UPDATE ON hub_device_drive_targets
BEGIN SELECT RAISE(ABORT,'immutable Drive target'); END;
CREATE TRIGGER hub_device_target_no_delete BEFORE DELETE ON hub_device_drive_targets
BEGIN SELECT RAISE(ABORT,'Drive target requires lifecycle cleanup'); END;
CREATE TRIGGER hub_device_target_insert_guard BEFORE INSERT ON hub_device_drive_targets
WHEN NOT EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND b.state='reserved' AND b.drive_account_id IS NEW.drive_account_id)
BEGIN SELECT RAISE(ABORT,'invalid Drive target'); END;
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
-- Deliberately guard a dedicated staging family from recovery switches until
-- published device objects are incorporated into the real recovery scheduler.
CREATE TRIGGER hub_device_stage_recovery_insert_guard BEFORE INSERT ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM hub_device_batches WHERE family_id IN(NEW.source_family_id,NEW.target_family_id))
BEGIN SELECT RAISE(ABORT,'Staging device photos require recovery reconciliation'); END;
CREATE TRIGGER hub_device_stage_recovery_update_guard BEFORE UPDATE ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM hub_device_batches WHERE family_id IN(NEW.source_family_id,NEW.target_family_id))
BEGIN SELECT RAISE(ABORT,'Staging device photos require recovery reconciliation'); END;
CREATE TRIGGER hub_device_stage_reserve_guard BEFORE INSERT ON hub_device_batches
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
BEGIN SELECT RAISE(ABORT,'Family recovery lock'); END;
CREATE TRIGGER hub_device_stage_batch_lock BEFORE UPDATE ON hub_device_batches
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
BEGIN SELECT RAISE(ABORT,'Family recovery lock'); END;
CREATE TRIGGER hub_device_stage_photo_lock BEFORE UPDATE ON hub_device_photos
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
BEGIN SELECT RAISE(ABORT,'Family recovery lock'); END;
CREATE TRIGGER hub_device_stage_publication_lock BEFORE INSERT ON hub_device_posts
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
BEGIN SELECT RAISE(ABORT,'Family recovery lock'); END;
-- Guard connected Drive identities with staged references. The ordinary
-- refresh-token replacement may proceed only within the same root/account.
CREATE TRIGGER hub_device_stage_primary_delete BEFORE DELETE ON family_drive_connections
WHEN EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.family_id=OLD.family_id AND b.drive_account_id IS NULL)
BEGIN SELECT RAISE(ABORT,'Living Room staging files reference this Drive'); END;
CREATE TRIGGER hub_device_stage_primary_change BEFORE UPDATE ON family_drive_connections
WHEN EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.family_id=OLD.family_id AND b.drive_account_id IS NULL)
AND (NEW.family_id IS NOT OLD.family_id OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.google_account_email IS NOT OLD.google_account_email OR NEW.refresh_token_encrypted IS NULL OR NEW.refresh_token_encrypted='')
BEGIN SELECT RAISE(ABORT,'Living Room staging files reference this Drive'); END;
CREATE TRIGGER hub_device_stage_account_delete BEFORE DELETE ON family_drive_accounts
WHEN EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.family_id=OLD.family_id AND b.drive_account_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'Living Room staging files reference this Drive'); END;
CREATE TRIGGER hub_device_stage_account_change BEFORE UPDATE ON family_drive_accounts
WHEN EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.family_id=OLD.family_id AND b.drive_account_id=OLD.id)
AND (NEW.id IS NOT OLD.id OR NEW.family_id IS NOT OLD.family_id OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.google_account_email IS NOT OLD.google_account_email OR NEW.refresh_token_encrypted IS NULL OR NEW.refresh_token_encrypted='')
BEGIN SELECT RAISE(ABORT,'Living Room staging files reference this Drive'); END;
CREATE TABLE hub_device_stage_folder (
 family_id TEXT PRIMARY KEY,
 drive_account_id TEXT,
 root_folder_id TEXT NOT NULL,
 folder_id TEXT NOT NULL UNIQUE CHECK(folder_id<>root_folder_id),
 state TEXT NOT NULL CHECK(state IN ('allocated','ready'))
);
CREATE TRIGGER hub_device_stage_folder_immutable BEFORE UPDATE ON hub_device_stage_folder
WHEN NEW.family_id IS NOT OLD.family_id OR NEW.drive_account_id IS NOT OLD.drive_account_id OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.folder_id IS NOT OLD.folder_id OR OLD.state<>'allocated' OR NEW.state<>'ready'
BEGIN SELECT RAISE(ABORT,'Immutable staged folder'); END;
