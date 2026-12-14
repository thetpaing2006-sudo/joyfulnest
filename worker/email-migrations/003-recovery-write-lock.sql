-- Protect recovery snapshots at the database boundary.
CREATE TRIGGER IF NOT EXISTS recovery_lock_family_media_insert BEFORE INSERT ON family_media
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_family_media_update BEFORE UPDATE ON family_media
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id OR source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_family_media_delete BEFORE DELETE ON family_media
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_family_memory_albums_insert BEFORE INSERT ON family_memory_albums
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_family_memory_albums_update BEFORE UPDATE ON family_memory_albums
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id OR source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_family_memory_albums_delete BEFORE DELETE ON family_memory_albums
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_memory_upload_sessions_insert BEFORE INSERT ON memory_upload_sessions
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_memory_upload_sessions_update BEFORE UPDATE ON memory_upload_sessions
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id OR source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER IF NOT EXISTS recovery_lock_memory_upload_sessions_delete BEFORE DELETE ON memory_upload_sessions
WHEN EXISTS (SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
