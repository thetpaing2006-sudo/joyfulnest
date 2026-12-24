PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'disabled')),
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS family_members (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'family_admin', 'parent', 'child', 'guest')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended', 'removed')),
  created_at TEXT NOT NULL,
  UNIQUE (family_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_family_members_user ON family_members(user_id, status);
CREATE INDEX IF NOT EXISTS idx_family_members_family ON family_members(family_id, status);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  email TEXT NOT NULL COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('family_admin', 'parent', 'child', 'guest')),
  token_hash TEXT NOT NULL UNIQUE,
  invited_by TEXT NOT NULL REFERENCES users(id),
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invitations_family ON invitations(family_id, created_at);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'platform' CHECK (scope IN ('platform', 'family')),
  family_id TEXT REFERENCES families(id) ON DELETE CASCADE,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_settings_family ON app_settings(family_id, key);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  family_id TEXT REFERENCES families(id) ON DELETE SET NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_family_created ON audit_logs(family_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_actor_created ON audit_logs(actor_user_id, created_at DESC);

-- Secure Owner Review is separate from family_media and contains no provider
-- paths or raw media. Migration 0025 adds its immutable-transition guards.
CREATE TABLE IF NOT EXISTS owner_review_requests (
  request_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  requester_user_id TEXT NOT NULL REFERENCES users(id),
  destination TEXT NOT NULL CHECK(destination IN ('photo-v2','living-room')),
  staged_batch_id TEXT NOT NULL,
  staged_photo_id TEXT,
  position INTEGER CHECK(position IS NULL OR position BETWEEN 0 AND 9999),
  archive_sha256 TEXT NOT NULL CHECK(length(archive_sha256)=64 AND archive_sha256 NOT GLOB '*[^0-9a-f]*'),
  archive_bytes INTEGER NOT NULL CHECK(archive_bytes>0 AND archive_bytes<=8454286),
  mime_type TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  moderation_reason TEXT NOT NULL,
  route_hash TEXT NOT NULL,
  manifest_hash TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','expired','cleaned')),
  decision_id TEXT,
  decision_hash TEXT,
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  cleaned_at TEXT,
  cleanup_receipt_hash TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  CHECK((decision_id IS NULL)=(decision_hash IS NULL)),
  CHECK((decided_by IS NULL)=(decided_at IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_owner_review_family_status ON owner_review_requests(family_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_owner_review_expiry ON owner_review_requests(status,expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_review_active_identity ON owner_review_requests(family_id,destination,staged_batch_id,COALESCE(staged_photo_id,''),archive_sha256) WHERE status IN ('pending','approved');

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


-- Family Hub posts. Kept private to the owning family.
CREATE TABLE IF NOT EXISTS family_hub_posts (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  visibility TEXT NOT NULL DEFAULT 'family' CHECK (visibility = 'family'),
  created_at TEXT NOT NULL,
  updated_at TEXT,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_family_hub_posts_feed
  ON family_hub_posts(family_id, deleted_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_family_hub_posts_author
  ON family_hub_posts(family_id, author_user_id, created_at DESC);
