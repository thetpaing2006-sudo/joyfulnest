ALTER TABLE family_recovery_jobs ADD COLUMN metadata_purged_at TEXT;
-- The checkpoint and all deletes share one SQLite statement transaction.
CREATE TRIGGER recovery_metadata_purge_guard BEFORE UPDATE OF metadata_purged_at ON family_recovery_jobs
WHEN NEW.metadata_purged_at IS NOT NULL
BEGIN
 SELECT CASE WHEN OLD.metadata_purged_at IS NOT NULL OR OLD.state<>'verified' OR OLD.source_family_id=OLD.target_family_id OR OLD.readback_completed_at IS NULL OR OLD.switched_at IS NULL OR OLD.d1_access_cleaned_at IS NULL OR OLD.r2_cleaned_at IS NULL OR OLD.live_cleaned_at IS NULL OR OLD.lease_token IS NOT NULL
 OR EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND status<>'removed')
 OR NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.target_family_id AND user_id=OLD.user_id AND status='active' AND role<>'guest')
 OR EXISTS(SELECT 1 FROM memory_upload_sessions WHERE family_id=OLD.source_family_id AND status='pending')
 OR EXISTS(SELECT 1 FROM memory_delete_jobs WHERE family_id=OLD.source_family_id)
 OR EXISTS(SELECT 1 FROM photo_r2_pilot_objects WHERE family_id=OLD.source_family_id)
 THEN RAISE(ABORT,'Recovery purge not ready') END;
END;
DROP TRIGGER recovery_lock_family_media_delete;
DROP TRIGGER recovery_lock_family_memory_albums_delete;
DROP TRIGGER recovery_lock_memory_upload_sessions_delete;
CREATE TRIGGER recovery_lock_family_media_delete BEFORE DELETE ON family_media
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND source_family_id=OLD.family_id AND metadata_purged_at IS NULL)
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_family_memory_albums_delete BEFORE DELETE ON family_memory_albums
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND source_family_id=OLD.family_id AND metadata_purged_at IS NULL)
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_memory_upload_sessions_delete BEFORE DELETE ON memory_upload_sessions
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND source_family_id=OLD.family_id AND metadata_purged_at IS NULL)
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_metadata_purge_apply AFTER UPDATE OF metadata_purged_at ON family_recovery_jobs
WHEN NEW.metadata_purged_at IS NOT NULL
BEGIN
 DELETE FROM memory_comments WHERE family_id=NEW.source_family_id;
 DELETE FROM memory_reactions WHERE family_id=NEW.source_family_id;
 DELETE FROM family_media_references WHERE family_id=NEW.source_family_id;
 DELETE FROM memory_upload_sessions WHERE family_id=NEW.source_family_id;
 DELETE FROM family_media WHERE family_id=NEW.source_family_id;
 DELETE FROM family_memory_albums WHERE family_id=NEW.source_family_id;
 INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at)
 VALUES(lower(hex(randomblob(16))),NEW.source_family_id,NEW.user_id,'recovery_metadata_purge','recovery',NEW.id,NEW.metadata_purged_at);
END;
