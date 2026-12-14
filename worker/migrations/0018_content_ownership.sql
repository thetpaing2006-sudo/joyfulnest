-- Fresh databases: apply once. Existing manually amended databases must
-- reconcile the two ALTER statements before applying this migration.
ALTER TABLE family_memory_albums ADD COLUMN created_by TEXT DEFAULT NULL;
ALTER TABLE family_memory_albums ADD COLUMN deletion_state TEXT NOT NULL DEFAULT 'active' CHECK (deletion_state IN ('active','deleting'));
CREATE INDEX IF NOT EXISTS idx_media_album_ownership ON family_media(family_id,album_id,uploaded_by);

CREATE TRIGGER IF NOT EXISTS jn_album_media_insert_guard
BEFORE INSERT ON family_media
WHEN NEW.album_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM family_memory_albums a WHERE a.id=NEW.album_id AND a.family_id=NEW.family_id AND a.deletion_state='active'
)
BEGIN SELECT RAISE(ABORT,'Album unavailable'); END;

CREATE TRIGGER IF NOT EXISTS jn_album_media_move_guard
BEFORE UPDATE OF album_id,family_id ON family_media
WHEN NEW.album_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM family_memory_albums a WHERE a.id=NEW.album_id AND a.family_id=NEW.family_id AND a.deletion_state='active'
)
BEGIN SELECT RAISE(ABORT,'Album unavailable'); END;

CREATE TRIGGER IF NOT EXISTS jn_album_upload_insert_guard
BEFORE INSERT ON memory_upload_sessions
WHEN NEW.status='pending' AND NOT EXISTS (
 SELECT 1 FROM family_memory_albums a WHERE a.id=NEW.album_id AND a.family_id=NEW.family_id AND a.deletion_state='active'
)
BEGIN SELECT RAISE(ABORT,'Album unavailable'); END;

CREATE TRIGGER IF NOT EXISTS jn_album_upload_update_guard
BEFORE UPDATE OF album_id,family_id,status ON memory_upload_sessions
WHEN NEW.status='pending' AND NOT EXISTS (
 SELECT 1 FROM family_memory_albums a WHERE a.id=NEW.album_id AND a.family_id=NEW.family_id AND a.deletion_state='active'
)
BEGIN SELECT RAISE(ABORT,'Album unavailable'); END;
