-- Joyfulnest Family Safe Mode: only approved media may be listed in the family gallery.
CREATE TABLE IF NOT EXISTS family_media (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  drive_file_id TEXT NOT NULL,
  album_id TEXT,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  moderation_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (moderation_status IN ('pending_review', 'manual_review', 'approved', 'rejected', 'blocked')),
  moderation_reason TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (family_id, drive_file_id),
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (uploaded_by) REFERENCES users(id),
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_family_media_gallery
  ON family_media (family_id, moderation_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_family_media_review_queue
  ON family_media (family_id, moderation_status, created_at ASC);

-- Per-family Google Drive OAuth connection. Tokens are encrypted by the Worker before storage.
CREATE TABLE IF NOT EXISTS family_drive_connections (
  family_id TEXT PRIMARY KEY,
  google_account_email TEXT,
  refresh_token_encrypted TEXT NOT NULL,
  root_folder_id TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS google_oauth_states (
  state_hash TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS family_memory_albums (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  name TEXT NOT NULL,
  drive_folder_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (family_id, name),
  UNIQUE (family_id, drive_folder_id),
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
);
