CREATE TABLE IF NOT EXISTS photo_r2_pilot_objects (object_key TEXT PRIMARY KEY,family_id TEXT NOT NULL,media_id TEXT NOT NULL,kind TEXT NOT NULL,bytes INTEGER NOT NULL CHECK(bytes>0),drive_file_id TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',expires_at INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS photo_r2_pilot_family_idx ON photo_r2_pilot_objects(family_id);
CREATE TABLE IF NOT EXISTS photo_r2_pilot_archives (family_id TEXT PRIMARY KEY,created_at TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS photo_r2_expiry_idx ON photo_r2_pilot_objects(state,expires_at);
