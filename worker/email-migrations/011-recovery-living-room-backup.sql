-- Apply only with recovery disabled and no active or historical recovery jobs.
ALTER TABLE family_recovery_jobs ADD COLUMN backup_stage TEXT CHECK(backup_stage IN ('albums','media','posts','comments','reactions'));
CREATE TABLE family_recovery_manifest_pages_v2 (
 job_id TEXT NOT NULL REFERENCES family_recovery_jobs(id),
 kind TEXT NOT NULL CHECK(kind IN ('albums','media','posts','comments','reactions')),
 cursor TEXT NOT NULL,next_cursor TEXT,drive_file_id TEXT NOT NULL,drive_folder_id TEXT NOT NULL,
 item_count INTEGER NOT NULL CHECK(item_count>=0),created_at TEXT NOT NULL,readback_at TEXT,
 PRIMARY KEY(job_id,kind,cursor)
);
INSERT INTO family_recovery_manifest_pages_v2 SELECT job_id,kind,cursor,next_cursor,drive_file_id,drive_folder_id,item_count,created_at,readback_at FROM family_recovery_manifest_pages;
DROP TABLE family_recovery_manifest_pages;
ALTER TABLE family_recovery_manifest_pages_v2 RENAME TO family_recovery_manifest_pages;
CREATE INDEX idx_recovery_manifest_job ON family_recovery_manifest_pages(job_id,kind);
CREATE TRIGGER recovery_lock_family_hub_posts_insert BEFORE INSERT ON family_hub_posts
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_family_hub_posts_update BEFORE UPDATE ON family_hub_posts
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id OR source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_family_hub_posts_delete BEFORE DELETE ON family_hub_posts
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_comments_insert BEFORE INSERT ON hub_post_comments
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_comments_update BEFORE UPDATE ON hub_post_comments
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id OR source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_comments_delete BEFORE DELETE ON hub_post_comments
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_reactions_insert BEFORE INSERT ON hub_post_reactions
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_reactions_update BEFORE UPDATE ON hub_post_reactions
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id OR source_family_id=NEW.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_reactions_delete BEFORE DELETE ON hub_post_reactions
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE state IN ('pending','verifying','verified') AND (source_family_id=OLD.family_id))
BEGIN SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TABLE family_recovery_drive_reservations (
 job_id TEXT NOT NULL REFERENCES family_recovery_jobs(id),
 kind TEXT NOT NULL CHECK(kind IN ('albums','media','posts','comments','reactions')),
 cursor TEXT NOT NULL, drive_file_id TEXT NOT NULL UNIQUE, drive_folder_id TEXT NOT NULL,
 PRIMARY KEY(job_id,kind,cursor)
);
