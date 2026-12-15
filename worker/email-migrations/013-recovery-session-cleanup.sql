-- Independent session revocation for future recovery switches.
ALTER TABLE family_recovery_jobs ADD COLUMN session_cleanup_required INTEGER NOT NULL DEFAULT 0 CHECK(session_cleanup_required IN (0,1));
ALTER TABLE family_recovery_jobs ADD COLUMN session_cleaned_at TEXT;
ALTER TABLE family_recovery_jobs ADD COLUMN session_retry_at TEXT;

CREATE TRIGGER recovery_mark_session_cleanup
AFTER UPDATE OF switched_at ON family_recovery_jobs
WHEN OLD.switched_at IS NULL AND NEW.switched_at IS NOT NULL
BEGIN
 UPDATE family_recovery_jobs
 SET session_cleanup_required=1
 WHERE id=NEW.id;
END;
