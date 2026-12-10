CREATE TABLE IF NOT EXISTS family_media_references (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  drive_file_id TEXT NOT NULL,
  album_id TEXT,
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(family_id, reference_type, reference_id)
);
CREATE INDEX IF NOT EXISTS idx_family_media_references_file
  ON family_media_references(family_id, drive_file_id);
CREATE INDEX IF NOT EXISTS idx_family_media_references_album
  ON family_media_references(family_id, album_id);
