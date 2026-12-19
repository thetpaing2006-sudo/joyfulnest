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
