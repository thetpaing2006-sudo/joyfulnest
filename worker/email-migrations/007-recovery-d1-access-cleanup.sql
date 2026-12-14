-- Non-destructive D1 cleanup stage. Retain media, manifests and cache inventory.
ALTER TABLE family_recovery_jobs ADD COLUMN d1_access_cleaned_at TEXT;
CREATE TRIGGER recovery_d1_access_cleanup BEFORE UPDATE OF d1_access_cleaned_at ON family_recovery_jobs
WHEN NEW.d1_access_cleaned_at IS NOT NULL
BEGIN
 SELECT CASE WHEN OLD.d1_access_cleaned_at IS NOT NULL OR OLD.switched_at IS NULL OR OLD.backup_completed_at IS NULL OR OLD.state<>'verified' OR OLD.source_family_id=OLD.target_family_id
 OR EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND status<>'removed')
 OR NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.target_family_id AND user_id=OLD.user_id AND status='active' AND role<>'guest')
 OR EXISTS(SELECT 1 FROM memory_upload_sessions WHERE family_id=OLD.source_family_id AND status='pending')
 OR EXISTS(SELECT 1 FROM memory_delete_jobs WHERE family_id=OLD.source_family_id)
 THEN RAISE(ABORT,'Recovery cleanup not ready') END;
 DELETE FROM sessions WHERE family_id=OLD.source_family_id;
 UPDATE invitations SET revoked_at=NEW.d1_access_cleaned_at WHERE family_id=OLD.source_family_id AND accepted_at IS NULL AND revoked_at IS NULL;
 INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at)
 VALUES('auth.family.hidden.'||OLD.source_family_id,'true','platform',NULL,OLD.user_id,NEW.d1_access_cleaned_at)
 ON CONFLICT(key) DO UPDATE SET value_json='true',updated_at=excluded.updated_at;
 INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at)
 VALUES(lower(hex(randomblob(16))),OLD.source_family_id,OLD.user_id,'recovery_access_cleanup','recovery',OLD.id,NEW.d1_access_cleaned_at);
END;
-- Prevent new destructive Drive jobs after a recovery snapshot is locked.
CREATE TRIGGER recovery_no_new_drive_delete BEFORE INSERT ON memory_delete_jobs
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id AND state IN ('pending','verifying','verified'))
BEGIN SELECT RAISE(ABORT,'Recovery snapshot locked'); END;
