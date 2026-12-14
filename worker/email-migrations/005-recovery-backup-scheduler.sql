-- Apply after 004. Scheduler progress is separate from original verification cursor.
ALTER TABLE family_recovery_jobs ADD COLUMN backup_kind TEXT NOT NULL DEFAULT 'albums' CHECK(backup_kind IN ('albums','media'));
ALTER TABLE family_recovery_jobs ADD COLUMN backup_cursor TEXT NOT NULL DEFAULT '';
ALTER TABLE family_recovery_jobs ADD COLUMN backup_completed_at TEXT;
