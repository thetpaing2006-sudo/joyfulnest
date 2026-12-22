-- 05C LOCAL SQLITE FIXTURE / PROPOSED SCHEMA ONLY. Not a D1 migration.
-- Reserve a single new album ID, exact name, account and Drive folder ID per batch.
CREATE TABLE hub_device_new_albums (
 batch_id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 album_id TEXT NOT NULL UNIQUE,
 album_name TEXT NOT NULL CHECK(length(album_name) BETWEEN 1 AND 80),
 drive_account_id TEXT,
 root_folder_id TEXT NOT NULL,
 folder_id TEXT NOT NULL UNIQUE CHECK(folder_id<>root_folder_id),
 state TEXT NOT NULL CHECK(state IN ('allocated','ready','committed')),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id)
);
CREATE UNIQUE INDEX hub_device_new_album_pending_name ON hub_device_new_albums(family_id,album_name) WHERE state IN ('allocated','ready');
CREATE TRIGGER hub_device_new_album_insert_guard BEFORE INSERT ON hub_device_new_albums
WHEN NEW.state<>'allocated'
 OR EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.family_id=NEW.family_id AND (a.name=NEW.album_name OR a.id=NEW.album_id OR a.drive_folder_id=NEW.folder_id))
 OR EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=NEW.family_id OR j.target_family_id=NEW.family_id)
 OR NOT EXISTS(
 SELECT 1 FROM hub_device_batches b JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id
 JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 JOIN family_members m ON m.family_id=b.family_id AND m.user_id=b.user_id AND m.status='active' AND m.role<>'guest'
 JOIN users u ON u.id=m.user_id AND u.status='active'
 WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND b.state='sealed' AND i.mode='new'
 AND i.album_name=NEW.album_name AND i.drive_account_id IS NEW.drive_account_id AND b.drive_account_id IS NEW.drive_account_id
 AND t.root_folder_id=NEW.root_folder_id AND t.folder_id<>NEW.folder_id
 )
BEGIN SELECT RAISE(ABORT,'Invalid new album reservation'); END;
CREATE TRIGGER hub_device_new_album_transition BEFORE UPDATE ON hub_device_new_albums
WHEN NEW.batch_id IS NOT OLD.batch_id OR NEW.family_id IS NOT OLD.family_id OR NEW.album_id IS NOT OLD.album_id
 OR NEW.album_name IS NOT OLD.album_name OR NEW.drive_account_id IS NOT OLD.drive_account_id
 OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.folder_id IS NOT OLD.folder_id
 OR NOT ((OLD.state='allocated' AND NEW.state='ready') OR (OLD.state='ready' AND NEW.state='committed' AND EXISTS(
 SELECT 1 FROM hub_device_posts l JOIN family_memory_albums a ON a.id=OLD.album_id AND a.family_id=OLD.family_id
 WHERE l.batch_id=OLD.batch_id AND l.family_id=OLD.family_id AND a.name=OLD.album_name AND a.drive_folder_id=OLD.folder_id AND a.drive_account_id IS OLD.drive_account_id
 )))
 OR EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=OLD.family_id OR j.target_family_id=OLD.family_id)
BEGIN SELECT RAISE(ABORT,'Invalid new album transition'); END;
CREATE TRIGGER hub_device_new_album_no_delete BEFORE DELETE ON hub_device_new_albums
BEGIN SELECT RAISE(ABORT,'New album reservation requires lifecycle reconciliation'); END;

-- Prevent a competing legacy album insert/rename from taking a reserved name.
-- A published reservation is historical, not a permanent name lock.
CREATE TRIGGER hub_device_new_album_name_insert BEFORE INSERT ON family_memory_albums
WHEN EXISTS(SELECT 1 FROM hub_device_new_albums n WHERE n.state IN ('allocated','ready') AND ((n.family_id=NEW.family_id AND n.album_name=NEW.name) OR n.album_id=NEW.id OR n.folder_id=NEW.drive_folder_id)
 AND NOT (n.family_id=NEW.family_id AND n.album_name=NEW.name AND n.album_id=NEW.id AND n.folder_id=NEW.drive_folder_id AND n.drive_account_id IS NEW.drive_account_id AND n.state='ready' AND NEW.deletion_state='active' AND EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=n.batch_id AND b.family_id=n.family_id AND b.user_id=NEW.created_by) AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=n.family_id OR j.target_family_id=n.family_id)))
BEGIN SELECT RAISE(ABORT,'Album name is reserved'); END;
CREATE TRIGGER hub_device_new_album_name_update BEFORE UPDATE OF name,family_id ON family_memory_albums
WHEN EXISTS(SELECT 1 FROM hub_device_new_albums n WHERE n.family_id=NEW.family_id AND n.album_name=NEW.name
 AND n.state IN ('allocated','ready') AND n.album_id<>NEW.id)
BEGIN SELECT RAISE(ABORT,'Album name is reserved'); END;

-- Include new album refs only after its exact ready mapping is inserted.
DROP TRIGGER hub_device_album_ref_guard;
CREATE TRIGGER hub_device_album_ref_guard BEFORE INSERT ON hub_device_album_refs
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_media_claims c
 JOIN hub_device_photos p ON p.id=c.photo_id AND p.batch_id=c.batch_id AND p.family_id=c.family_id
 JOIN hub_device_batches b ON b.id=c.batch_id AND b.family_id=c.family_id
 JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id
 JOIN hub_device_drive_targets t ON t.batch_id=b.id AND t.family_id=b.family_id AND t.drive_account_id IS b.drive_account_id
 JOIN family_memory_albums a ON a.id=NEW.album_id AND a.family_id=i.family_id
 WHERE c.photo_id=NEW.photo_id AND c.batch_id=NEW.batch_id AND c.family_id=NEW.family_id
 AND c.sha256=p.sha256 AND p.state='verified' AND p.drive_file_id IS NOT NULL AND b.state='sealed'
 AND a.deletion_state='active' AND a.drive_account_id IS b.drive_account_id
 AND i.drive_account_id IS b.drive_account_id AND c.drive_account_id IS b.drive_account_id
 AND (
 (i.mode='existing' AND i.album_id=a.id AND a.drive_folder_id=i.album_folder_id)
 OR (i.mode='new' AND EXISTS(SELECT 1 FROM hub_device_new_albums n
 WHERE n.batch_id=b.id AND n.family_id=b.family_id AND n.album_id=a.id AND n.album_name=i.album_name AND a.name=n.album_name
 AND n.folder_id=a.drive_folder_id AND n.root_folder_id=t.root_folder_id
 AND n.drive_account_id IS b.drive_account_id AND n.state='ready'))
 )
)
BEGIN SELECT RAISE(ABORT,'Invalid shared album reference'); END;
DROP TRIGGER hub_device_memory_publication_pending;
CREATE TRIGGER hub_device_memory_publication_pending BEFORE INSERT ON hub_device_posts
WHEN EXISTS(
 SELECT 1 FROM hub_device_memory_intents i JOIN hub_device_batches b ON b.id=i.batch_id AND b.family_id=i.family_id
 WHERE i.batch_id=NEW.batch_id AND i.family_id=NEW.family_id AND i.mode<>'off' AND (
 NOT EXISTS(
  SELECT 1 FROM family_memory_albums a WHERE a.family_id=i.family_id AND a.deletion_state='active' AND a.drive_account_id IS i.drive_account_id
  AND ((i.mode='existing' AND a.id=i.album_id AND a.drive_folder_id=i.album_folder_id)
   OR (i.mode='new' AND EXISTS(SELECT 1 FROM hub_device_new_albums n WHERE n.batch_id=b.id AND n.family_id=b.family_id AND n.album_id=a.id AND n.album_name=i.album_name AND a.name=n.album_name AND n.folder_id=a.drive_folder_id AND n.drive_account_id IS b.drive_account_id AND n.state='ready')))
  AND (SELECT count(*) FROM hub_device_album_refs r WHERE r.batch_id=b.id AND r.family_id=b.family_id AND r.album_id=a.id)=b.photo_count
 )
 ))
BEGIN SELECT RAISE(ABORT,'Memories publication not ready'); END;
