-- 06A LOCAL SQLITE FIXTURE / PROPOSED SCHEMA ONLY. Not a deployment migration.
-- Logical removals retain physical photo IDs, target rows, claims and history.
CREATE TABLE hub_device_post_removals (
 family_id TEXT NOT NULL,
 post_id TEXT NOT NULL,
 removed_by TEXT NOT NULL,
 removed_at TEXT NOT NULL,
 PRIMARY KEY(family_id,post_id)
);
CREATE TABLE hub_device_album_removals (
 family_id TEXT NOT NULL,
 album_id TEXT NOT NULL,
 removed_by TEXT NOT NULL,
 removed_at TEXT NOT NULL,
 PRIMARY KEY(family_id,album_id)
);
CREATE TRIGGER hub_device_post_removal_guard BEFORE INSERT ON hub_device_post_removals
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=NEW.family_id OR j.target_family_id=NEW.family_id)
 OR NOT EXISTS(
 SELECT 1 FROM hub_device_posts l JOIN family_hub_posts p ON p.id=l.post_id AND p.family_id=l.family_id
 JOIN family_members m ON m.family_id=l.family_id AND m.user_id=NEW.removed_by AND m.status='active' AND m.role<>'guest'
 JOIN users u ON u.id=m.user_id AND u.status='active'
 WHERE l.family_id=NEW.family_id AND l.post_id=NEW.post_id AND p.deleted_at IS NULL
 AND (p.author_user_id=NEW.removed_by OR m.role IN ('owner','admin'))
 )
BEGIN SELECT RAISE(ABORT,'Invalid device post removal'); END;
CREATE TRIGGER hub_device_post_removal_apply AFTER INSERT ON hub_device_post_removals
BEGIN
 UPDATE family_hub_posts SET deleted_at=NEW.removed_at,updated_at=NEW.removed_at
 WHERE family_id=NEW.family_id AND id=NEW.post_id AND deleted_at IS NULL;
END;
CREATE TRIGGER hub_device_post_removal_immutable BEFORE UPDATE ON hub_device_post_removals
BEGIN SELECT RAISE(ABORT,'Immutable post removal'); END;
CREATE TRIGGER hub_device_post_removal_no_delete BEFORE DELETE ON hub_device_post_removals
BEGIN SELECT RAISE(ABORT,'Post removal requires lifecycle reconciliation'); END;
-- Existing Worker soft deletion remains compatible. It cannot hard-delete or
-- resurrect device posts while the new ledger requires historical identity.
CREATE TRIGGER hub_device_shared_post_no_delete BEFORE DELETE ON family_hub_posts
WHEN EXISTS(SELECT 1 FROM hub_device_posts l WHERE l.family_id=OLD.family_id AND l.post_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'Device post requires lifecycle reconciliation'); END;
CREATE TRIGGER hub_device_shared_post_immutable BEFORE UPDATE ON family_hub_posts
WHEN EXISTS(SELECT 1 FROM hub_device_posts l WHERE l.family_id=OLD.family_id AND l.post_id=OLD.id)
 AND (NEW.id IS NOT OLD.id OR NEW.family_id IS NOT OLD.family_id OR NEW.author_user_id IS NOT OLD.author_user_id
 OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NOT OLD.deleted_at))
BEGIN SELECT RAISE(ABORT,'Immutable device post identity or removal'); END;

DROP TRIGGER hub_device_album_ref_removal_pending;
CREATE TRIGGER hub_device_album_ref_removal_guard BEFORE INSERT ON hub_device_album_ref_removals
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=NEW.family_id OR j.target_family_id=NEW.family_id)
 OR NOT EXISTS(
 SELECT 1 FROM hub_device_album_refs r
 JOIN family_memory_albums a ON a.id=r.album_id AND a.family_id=r.family_id AND a.deletion_state='active'
 JOIN hub_device_batches b ON b.id=r.batch_id AND b.family_id=r.family_id AND b.state='sealed'
 JOIN hub_device_posts l ON l.batch_id=b.id AND l.family_id=b.family_id
 JOIN family_members m ON m.family_id=r.family_id AND m.user_id=NEW.removed_by AND m.status='active' AND m.role<>'guest'
 JOIN users u ON u.id=m.user_id AND u.status='active'
 WHERE r.family_id=NEW.family_id AND r.album_id=NEW.album_id AND r.photo_id=NEW.photo_id
 AND (b.user_id=NEW.removed_by OR m.role IN ('owner','admin'))
 )
BEGIN SELECT RAISE(ABORT,'Invalid album photo removal'); END;

-- Full album removal in this phase is device-reference-only. A mixed legacy
-- album, any old reference/job or pending native upload requires later review.
CREATE TRIGGER hub_device_album_removal_guard BEFORE INSERT ON hub_device_album_removals
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=NEW.family_id OR j.target_family_id=NEW.family_id)
 OR EXISTS(SELECT 1 FROM family_media m WHERE m.family_id=NEW.family_id AND m.album_id=NEW.album_id)
 OR EXISTS(SELECT 1 FROM family_media_references r WHERE r.family_id=NEW.family_id AND r.album_id=NEW.album_id)
 OR EXISTS(SELECT 1 FROM memory_upload_sessions s WHERE s.family_id=NEW.family_id AND s.album_id=NEW.album_id AND s.status='pending')
 OR EXISTS(SELECT 1 FROM memory_delete_jobs j WHERE j.family_id=NEW.family_id AND j.album_id=NEW.album_id)
 OR NOT EXISTS(
  SELECT 1 FROM family_memory_albums a
  JOIN family_members m ON m.family_id=a.family_id AND m.user_id=NEW.removed_by AND m.status='active' AND m.role<>'guest'
  JOIN users u ON u.id=m.user_id AND u.status='active'
  WHERE a.family_id=NEW.family_id AND a.id=NEW.album_id AND a.deletion_state='active'
  AND EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=a.family_id AND r.album_id=a.id)
  AND (m.role IN ('owner','admin') OR (a.created_by=NEW.removed_by AND NOT EXISTS(
   SELECT 1 FROM hub_device_album_refs r JOIN hub_device_batches b ON b.id=r.batch_id AND b.family_id=r.family_id
   WHERE r.family_id=a.family_id AND r.album_id=a.id AND b.user_id IS NOT NEW.removed_by
   AND NOT EXISTS(SELECT 1 FROM hub_device_album_ref_removals d WHERE d.family_id=r.family_id AND d.album_id=r.album_id AND d.photo_id=r.photo_id)
  )))
 )
BEGIN SELECT RAISE(ABORT,'Invalid device album removal'); END;
DROP TRIGGER hub_device_shared_album_no_remap;
CREATE TRIGGER hub_device_shared_album_no_remap BEFORE UPDATE ON family_memory_albums
WHEN EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=OLD.family_id AND r.album_id=OLD.id)
 AND (NEW.family_id IS NOT OLD.family_id OR NEW.id IS NOT OLD.id OR NEW.drive_folder_id IS NOT OLD.drive_folder_id
 OR NEW.drive_account_id IS NOT OLD.drive_account_id OR (
  NEW.deletion_state IS NOT OLD.deletion_state AND NOT (
   OLD.deletion_state='active' AND NEW.deletion_state='deleting'
   AND EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=OLD.family_id AND d.album_id=OLD.id)
  )
 ))
BEGIN SELECT RAISE(ABORT,'Album has shared media references'); END;
CREATE TRIGGER hub_device_album_removal_apply AFTER INSERT ON hub_device_album_removals
BEGIN
 UPDATE family_memory_albums SET deletion_state='deleting' WHERE family_id=NEW.family_id AND id=NEW.album_id AND deletion_state='active';
END;
CREATE TRIGGER hub_device_album_removal_immutable BEFORE UPDATE ON hub_device_album_removals
BEGIN SELECT RAISE(ABORT,'Immutable album removal'); END;
CREATE TRIGGER hub_device_album_removal_no_delete BEFORE DELETE ON hub_device_album_removals
BEGIN SELECT RAISE(ABORT,'Album removal requires lifecycle reconciliation'); END;
-- Historical tombstones must not be bypassed by legacy inserts/moves.
CREATE TRIGGER hub_device_removed_album_no_media_insert BEFORE INSERT ON family_media
WHEN EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=NEW.family_id AND d.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Album has been removed'); END;
CREATE TRIGGER hub_device_removed_album_no_media_move BEFORE UPDATE OF family_id,album_id ON family_media
WHEN EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=NEW.family_id AND d.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Album has been removed'); END;
CREATE TRIGGER hub_device_removed_album_no_upload_insert BEFORE INSERT ON memory_upload_sessions
WHEN EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=NEW.family_id AND d.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Album has been removed'); END;
CREATE TRIGGER hub_device_removed_album_no_upload_move BEFORE UPDATE OF family_id,album_id,status ON memory_upload_sessions
WHEN NEW.status='pending' AND EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=NEW.family_id AND d.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Album has been removed'); END;
CREATE TRIGGER hub_device_removed_album_no_legacy_ref BEFORE INSERT ON family_media_references
WHEN EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=NEW.family_id AND d.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Album has been removed'); END;
CREATE TRIGGER hub_device_removed_album_no_legacy_ref_move BEFORE UPDATE OF family_id,album_id ON family_media_references
WHEN EXISTS(SELECT 1 FROM hub_device_album_removals d WHERE d.family_id=NEW.family_id AND d.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Album has been removed'); END;
-- No legacy destructive job on an album with these new references until
-- both schedulers are integrated. Protect canonical originals from becoming
-- legacy aliases (the new gallery will use logical refs, not family_media).
CREATE TRIGGER hub_device_shared_album_no_legacy_job BEFORE INSERT ON memory_delete_jobs
WHEN NEW.job_type='album' AND EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=NEW.family_id AND r.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Shared album requires lifecycle reconciliation'); END;
CREATE TRIGGER hub_device_shared_no_legacy_alias_insert BEFORE INSERT ON family_media
WHEN EXISTS(SELECT 1 FROM hub_device_photos p JOIN hub_device_media_claims c ON c.photo_id=p.id
 WHERE p.drive_file_id IN (NEW.drive_file_id,NEW.thumbnail_drive_file_id,NEW.viewer_drive_file_id))
BEGIN SELECT RAISE(ABORT,'Device physical media requires a shared reference'); END;
CREATE TRIGGER hub_device_shared_no_legacy_alias_update BEFORE UPDATE OF drive_file_id,thumbnail_drive_file_id,viewer_drive_file_id ON family_media
WHEN EXISTS(SELECT 1 FROM hub_device_photos p JOIN hub_device_media_claims c ON c.photo_id=p.id
 WHERE p.drive_file_id IN (NEW.drive_file_id,NEW.thumbnail_drive_file_id,NEW.viewer_drive_file_id))
BEGIN SELECT RAISE(ABORT,'Device physical media requires a shared reference'); END;
-- The existing soft-delete endpoint must also respect the recovery lock.
CREATE TRIGGER hub_device_shared_post_recovery_lock BEFORE UPDATE OF deleted_at ON family_hub_posts
WHEN OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL
 AND EXISTS(SELECT 1 FROM hub_device_posts l WHERE l.family_id=OLD.family_id AND l.post_id=OLD.id)
 AND EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=OLD.family_id OR j.target_family_id=OLD.family_id)
BEGIN SELECT RAISE(ABORT,'Family recovery lock'); END;
CREATE TRIGGER hub_device_shared_album_no_legacy_job_change BEFORE UPDATE OF job_type,album_id,family_id ON memory_delete_jobs
WHEN NEW.job_type='album' AND EXISTS(SELECT 1 FROM hub_device_album_refs r WHERE r.family_id=NEW.family_id AND r.album_id=NEW.album_id)
BEGIN SELECT RAISE(ABORT,'Shared album requires lifecycle reconciliation'); END;
