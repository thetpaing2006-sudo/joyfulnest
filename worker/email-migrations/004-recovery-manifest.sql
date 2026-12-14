CREATE TABLE IF NOT EXISTS family_recovery_manifest_pages (
 job_id TEXT NOT NULL REFERENCES family_recovery_jobs(id),
 kind TEXT NOT NULL CHECK(kind IN ('albums','media')),
 cursor TEXT NOT NULL,
 next_cursor TEXT,
 drive_file_id TEXT NOT NULL,
 drive_folder_id TEXT NOT NULL,
 item_count INTEGER NOT NULL CHECK(item_count>=0),
 created_at TEXT NOT NULL,
 PRIMARY KEY(job_id,kind,cursor)
);
CREATE INDEX IF NOT EXISTS idx_recovery_manifest_job ON family_recovery_manifest_pages(job_id,kind);
