ALTER TABLE family_recovery_jobs ADD COLUMN readback_completed_at TEXT;
ALTER TABLE family_recovery_jobs ADD COLUMN r2_cleaned_at TEXT;
ALTER TABLE family_recovery_jobs ADD COLUMN live_cleaned_at TEXT;
ALTER TABLE family_recovery_manifest_pages ADD COLUMN readback_at TEXT;
CREATE TRIGGER recovery_switch_readback_guard BEFORE UPDATE OF switched_at ON family_recovery_jobs
WHEN NEW.switched_at IS NOT NULL AND OLD.readback_completed_at IS NULL
BEGIN SELECT RAISE(ABORT,'Drive readback required'); END;
CREATE TRIGGER recovery_cache_archive AFTER UPDATE OF d1_access_cleaned_at ON family_recovery_jobs
WHEN NEW.d1_access_cleaned_at IS NOT NULL
BEGIN INSERT INTO photo_r2_pilot_archives(family_id,created_at) VALUES(NEW.source_family_id,NEW.d1_access_cleaned_at) ON CONFLICT DO NOTHING; END;
CREATE TRIGGER recovery_r2_completion_guard BEFORE UPDATE OF r2_cleaned_at ON family_recovery_jobs
WHEN NEW.r2_cleaned_at IS NOT NULL AND (OLD.d1_access_cleaned_at IS NULL OR EXISTS(SELECT 1 FROM photo_r2_pilot_objects WHERE family_id=OLD.source_family_id))
BEGIN SELECT RAISE(ABORT,'Cache cleanup incomplete'); END;
