-- Additive: current albums use the original connection (NULL).
CREATE TABLE IF NOT EXISTS family_drive_accounts (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL REFERENCES families(id),
 google_account_email TEXT NOT NULL COLLATE NOCASE,
 refresh_token_encrypted TEXT NOT NULL,
 root_folder_id TEXT NOT NULL,
 connected_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0,1)),
 UNIQUE (family_id, google_account_email)
);
CREATE UNIQUE INDEX IF NOT EXISTS family_drive_accounts_one_active ON family_drive_accounts(family_id) WHERE is_active=1;
ALTER TABLE family_memory_albums ADD COLUMN drive_account_id TEXT REFERENCES family_drive_accounts(id);
CREATE INDEX IF NOT EXISTS family_memory_albums_drive_account ON family_memory_albums(family_id,drive_account_id);
ALTER TABLE google_oauth_states ADD COLUMN drive_mode TEXT NOT NULL DEFAULT 'reconnect';
ALTER TABLE google_oauth_states ADD COLUMN drive_account_id TEXT;
