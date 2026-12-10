CREATE TABLE IF NOT EXISTS memory_delete_jobs (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  job_type TEXT NOT NULL CHECK (job_type IN ('media','album')),
  media_id TEXT,
  album_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','retry')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_memory_delete_jobs_due
  ON memory_delete_jobs(status, next_attempt_at, created_at);
