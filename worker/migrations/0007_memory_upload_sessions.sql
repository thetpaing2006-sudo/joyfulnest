CREATE TABLE IF NOT EXISTS memory_upload_sessions (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  album_id TEXT NOT NULL REFERENCES family_memory_albums(id) ON DELETE CASCADE,
  drive_folder_id TEXT NOT NULL,
  upload_url_encrypted TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL CHECK (file_size > 0),
  caption TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'complete', 'failed')),
  media_id TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_memory_upload_sessions_owner_expiry
  ON memory_upload_sessions(family_id, user_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_memory_upload_sessions_status_expiry
  ON memory_upload_sessions(status, expires_at);
