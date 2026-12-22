-- 05B LOCAL SQLITE FIXTURE / PROPOSED SCHEMA ONLY. Not a D1 migration.
-- The canonical physical file remains hub_device_photos + hub_device_drive_targets.
-- A family owns at most one claim for an exact compressed-byte checksum.
CREATE TABLE hub_device_media_claims (
 photo_id TEXT PRIMARY KEY REFERENCES hub_device_photos(id),
 batch_id TEXT NOT NULL,
 family_id TEXT NOT NULL,
 drive_account_id TEXT,
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
 UNIQUE(family_id,sha256),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id)
);
CREATE INDEX hub_device_media_claims_batch ON hub_device_media_claims(batch_id,family_id);
CREATE TRIGGER hub_device_media_claim_guard BEFORE INSERT ON hub_device_media_claims
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_photos p JOIN hub_device_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
 JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id
 WHERE p.id=NEW.photo_id AND p.batch_id=NEW.batch_id AND p.family_id=NEW.family_id
 AND p.sha256=NEW.sha256 AND p.state='reserved' AND b.state='reserved'
 AND b.drive_account_id IS NEW.drive_account_id AND i.drive_account_id IS NEW.drive_account_id
)
BEGIN SELECT RAISE(ABORT,'Invalid shared media claim'); END;
CREATE TRIGGER hub_device_media_claim_no_change BEFORE UPDATE ON hub_device_media_claims
BEGIN SELECT RAISE(ABORT,'Immutable shared media claim'); END;
CREATE TRIGGER hub_device_media_claim_no_delete BEFORE DELETE ON hub_device_media_claims
BEGIN SELECT RAISE(ABORT,'Shared media claim requires lifecycle reconciliation'); END;
CREATE TRIGGER hub_device_shared_photo_no_delete BEFORE DELETE ON hub_device_photos
WHEN EXISTS(SELECT 1 FROM hub_device_media_claims c WHERE c.photo_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'Shared physical media requires lifecycle reconciliation'); END;

-- Logical album reference: never carries another Drive file ID or duplicates bytes.
CREATE TABLE hub_device_album_refs (
 family_id TEXT NOT NULL,
 album_id TEXT NOT NULL,
 photo_id TEXT NOT NULL REFERENCES hub_device_media_claims(photo_id),
 batch_id TEXT NOT NULL,
 PRIMARY KEY(family_id,album_id,photo_id),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id)
);
CREATE INDEX hub_device_album_refs_batch ON hub_device_album_refs(batch_id,family_id);
CREATE TRIGGER hub_device_album_ref_guard BEFORE INSERT ON hub_device_album_refs
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_media_claims c
 JOIN hub_device_photos p ON p.id=c.photo_id AND p.batch_id=c.batch_id AND p.family_id=c.family_id
 JOIN hub_device_batches b ON b.id=c.batch_id AND b.family_id=c.family_id
 JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id
 JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 JOIN family_memory_albums a ON a.id=i.album_id AND a.family_id=i.family_id
 WHERE c.photo_id=NEW.photo_id AND c.batch_id=NEW.batch_id AND c.family_id=NEW.family_id
 AND c.sha256=p.sha256 AND p.state='verified' AND p.drive_file_id IS NOT NULL AND b.state='sealed'
 AND i.mode='existing' AND i.album_id=NEW.album_id AND a.deletion_state='active'
 AND a.drive_folder_id=i.album_folder_id AND a.drive_account_id IS b.drive_account_id
 AND i.drive_account_id IS b.drive_account_id AND c.drive_account_id IS b.drive_account_id
)
BEGIN SELECT RAISE(ABORT,'Invalid shared album reference'); END;
CREATE TRIGGER hub_device_album_ref_no_change BEFORE UPDATE ON hub_device_album_refs
BEGIN SELECT RAISE(ABORT,'Immutable shared album reference'); END;
CREATE TRIGGER hub_device_album_ref_no_delete BEFORE DELETE ON hub_device_album_refs
BEGIN SELECT RAISE(ABORT,'Shared album reference requires lifecycle reconciliation'); END;
-- Temporary fail-closed protection until independent album removal is wired.
CREATE TRIGGER hub_device_shared_album_no_delete BEFORE DELETE ON family_memory_albums
WHEN EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=OLD.family_id AND r.album_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'Album has shared media references'); END;
CREATE TRIGGER hub_device_shared_album_no_remap BEFORE UPDATE ON family_memory_albums
WHEN EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=OLD.family_id AND r.album_id=OLD.id)
 AND (NEW.family_id IS NOT OLD.family_id OR NEW.id IS NOT OLD.id OR NEW.drive_folder_id IS NOT OLD.drive_folder_id
 OR NEW.drive_account_id IS NOT OLD.drive_account_id OR NEW.deletion_state IS NOT OLD.deletion_state)
BEGIN SELECT RAISE(ABORT,'Album has shared media references'); END;

-- Replace only the local fixture's 05A publication guard. New albums remain
-- blocked; existing-album ON requires the complete reference set in this batch.
DROP TRIGGER hub_device_memory_publication_pending;
CREATE TRIGGER hub_device_memory_publication_pending BEFORE INSERT ON hub_device_posts
WHEN EXISTS(
 SELECT 1 FROM hub_device_memory_intents i JOIN hub_device_batches b ON b.id=i.batch_id AND b.family_id=i.family_id
 WHERE i.batch_id=NEW.batch_id AND i.family_id=NEW.family_id AND (
  i.mode='new'
  OR (i.mode='existing' AND (
   NOT EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.family_id=i.family_id AND a.id=i.album_id AND a.deletion_state='active' AND a.drive_folder_id=i.album_folder_id AND a.drive_account_id IS i.drive_account_id)
   OR (SELECT count(*) FROM hub_device_album_refs r WHERE r.batch_id=b.id AND r.family_id=b.family_id AND r.album_id=i.album_id)<>b.photo_count
  ))
 )
)
BEGIN SELECT RAISE(ABORT,'Memories publication not ready'); END;

-- 06A read compatibility: empty tombstone ledger in the earlier fixture.
-- Its writes remain blocked until the independent-deletion draft is loaded.
CREATE TABLE hub_device_album_ref_removals (
 family_id TEXT NOT NULL,
 album_id TEXT NOT NULL,
 photo_id TEXT NOT NULL,
 removed_by TEXT NOT NULL,
 removed_at TEXT NOT NULL,
 PRIMARY KEY(family_id,album_id,photo_id),
 FOREIGN KEY(family_id,album_id,photo_id) REFERENCES hub_device_album_refs(family_id,album_id,photo_id)
);
CREATE TRIGGER hub_device_album_ref_removal_pending BEFORE INSERT ON hub_device_album_ref_removals
BEGIN SELECT RAISE(ABORT,'Shared album removal not ready'); END;
CREATE TRIGGER hub_device_album_ref_removal_immutable BEFORE UPDATE ON hub_device_album_ref_removals
BEGIN SELECT RAISE(ABORT,'Immutable album photo removal'); END;
CREATE TRIGGER hub_device_album_ref_removal_no_delete BEFORE DELETE ON hub_device_album_ref_removals
BEGIN SELECT RAISE(ABORT,'Album photo removal requires lifecycle reconciliation'); END;
