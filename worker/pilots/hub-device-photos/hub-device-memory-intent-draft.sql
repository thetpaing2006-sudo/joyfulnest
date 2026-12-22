-- 05A LOCAL SQLITE FIXTURE / SCHEMA DRAFT ONLY. Not a D1 migration.
CREATE TABLE hub_device_memory_intents (
 batch_id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('off','existing','new')),
 album_id TEXT,
 album_name TEXT,
 album_folder_id TEXT,
 drive_account_id TEXT,
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id),
 CHECK(
  (mode='off' AND album_id IS NULL AND album_name IS NULL AND album_folder_id IS NULL)
  OR (mode='existing' AND album_id IS NOT NULL AND album_name IS NULL AND album_folder_id IS NOT NULL)
  OR (mode='new' AND album_id IS NULL AND album_name IS NOT NULL AND length(album_name) BETWEEN 1 AND 80 AND album_folder_id IS NULL)
 )
);
CREATE TRIGGER hub_device_memory_intent_guard BEFORE INSERT ON hub_device_memory_intents
WHEN NOT EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND b.state='reserved' AND b.drive_account_id IS NEW.drive_account_id)
 OR (NEW.mode='existing' AND NOT EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.family_id=NEW.family_id AND a.id=NEW.album_id AND a.drive_account_id IS NEW.drive_account_id AND a.drive_folder_id=NEW.album_folder_id AND a.deletion_state='active'))
 OR (NEW.mode='new' AND EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.family_id=NEW.family_id AND a.name=NEW.album_name))
BEGIN SELECT RAISE(ABORT,'Invalid device album intent'); END;
CREATE TRIGGER hub_device_memory_intent_immutable BEFORE UPDATE ON hub_device_memory_intents
BEGIN SELECT RAISE(ABORT,'Immutable device album intent'); END;
CREATE TRIGGER hub_device_memory_intent_no_delete BEFORE DELETE ON hub_device_memory_intents
BEGIN SELECT RAISE(ABORT,'Device album intent requires lifecycle reconciliation'); END;
-- Until atomic shared media/album publication is implemented, an ON intent
-- must not silently publish as post-only, even if a caller bypasses the service.
CREATE TRIGGER hub_device_memory_publication_pending BEFORE INSERT ON hub_device_posts
WHEN EXISTS(SELECT 1 FROM hub_device_memory_intents i WHERE i.batch_id=NEW.batch_id AND i.family_id=NEW.family_id AND i.mode<>'off')
BEGIN SELECT RAISE(ABORT,'Memories publication not ready'); END;
