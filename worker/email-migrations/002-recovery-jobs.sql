CREATE TABLE IF NOT EXISTS family_recovery_jobs (
 id TEXT PRIMARY KEY,
 invitation_id TEXT NOT NULL UNIQUE,
 user_id TEXT NOT NULL,
 source_family_id TEXT NOT NULL,
 target_family_id TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','verifying','blocked','verified','cancelled')),
 cursor TEXT NOT NULL DEFAULT '',
 verified_count INTEGER NOT NULL DEFAULT 0 CHECK(verified_count>=0),
 failed_count INTEGER NOT NULL DEFAULT 0 CHECK(failed_count>=0),
 expected_count INTEGER NOT NULL CHECK(expected_count>=0),
 lease_token TEXT,
 lease_until TEXT,
 available_at TEXT NOT NULL,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_recovery_jobs_pending ON family_recovery_jobs(state,available_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_family_recovery_active ON family_recovery_jobs(source_family_id) WHERE state IN ('pending','verifying','verified');
