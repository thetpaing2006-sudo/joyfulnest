-- Allow moderation_status = 'deleting'.
-- The delete flow marks media as 'deleting' before the cron job removes the Drive
-- files, but the CHECK constraint from 0002 did not permit that value.
-- SQLite cannot alter a CHECK constraint, so the table is rebuilt.
-- Column order matches the live table after ALTERs in 0003 (caption) and 0004 (thumbnail_drive_file_id).
CREATE TABLE family_media_new (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  drive_file_id TEXT NOT NULL,
  album_id TEXT,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  moderation_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (moderation_status IN ('pending_review', 'manual_review', 'approved', 'rejected', 'blocked', 'deleting')),
  moderation_reason TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  caption TEXT,
  thumbnail_drive_file_id TEXT,
  UNIQUE (family_id, drive_file_id),
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

INSERT INTO family_media_new
  (id, family_id, uploaded_by, drive_file_id, album_id, file_name, mime_type, media_type,
   moderation_status, moderation_reason, reviewed_by, reviewed_at, created_at, updated_at,
   caption, thumbnail_drive_file_id)
SELECT id, family_id, uploaded_by, drive_file_id, album_id, file_name, mime_type, media_type,
   moderation_status, moderation_reason, reviewed_by, reviewed_at, created_at, updated_at,
   caption, thumbnail_drive_file_id
FROM family_media;

DROP TABLE family_media;
ALTER TABLE family_media_new RENAME TO family_media;

CREATE INDEX IF NOT EXISTS idx_family_media_gallery
  ON family_media (family_id, moderation_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_family_media_review_queue
  ON family_media (family_id, moderation_status, created_at ASC);
