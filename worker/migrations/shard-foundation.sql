-- Apply once to existing database before enabling routing.
CREATE TABLE IF NOT EXISTS shard_registry (
 id TEXT PRIMARY KEY,
 binding_name TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('active','draining','offline')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO shard_registry(id,binding_name,status) VALUES('shard_001','DB','active');
ALTER TABLE families ADD COLUMN shard_id TEXT NOT NULL DEFAULT 'shard_001';
CREATE INDEX IF NOT EXISTS idx_families_shard ON families(shard_id);
-- SQLite cannot add a REFERENCES column with a non-null default.
CREATE TRIGGER IF NOT EXISTS family_shard_insert BEFORE INSERT ON families
WHEN NOT EXISTS(SELECT 1 FROM shard_registry WHERE id=NEW.shard_id)
BEGIN SELECT RAISE(ABORT,'Unknown shard'); END;
CREATE TRIGGER IF NOT EXISTS family_shard_update BEFORE UPDATE OF shard_id ON families
WHEN NOT EXISTS(SELECT 1 FROM shard_registry WHERE id=NEW.shard_id)
BEGIN SELECT RAISE(ABORT,'Unknown shard'); END;
