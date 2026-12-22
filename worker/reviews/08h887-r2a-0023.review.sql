-- JN-08H887.7B R2A LOCAL REVIEW ONLY. NOT an approved migration.
-- Exact superseded predecessors require an already sealed switched successor.
-- No rows are inserted. No legacy rows, Drive/R2 objects, or metadata removed.
-- Requires separate approval, full Worker integration and exact schema review.
CREATE TABLE photo_v2_recovery_history_receipts (
 job_id TEXT PRIMARY KEY REFERENCES family_recovery_jobs(id),
 target_family_id TEXT NOT NULL REFERENCES families(id),
 disposition TEXT NOT NULL CHECK(disposition IN ('cancelled-before-switch','switched-access-closed')),
 reviewed_at TEXT NOT NULL CHECK(length(reviewed_at)>0),
 reviewed_by TEXT NOT NULL REFERENCES users(id)
);
CREATE VIEW photo_v2_recovery_locks AS
 SELECT source_family_id AS family_id FROM family_recovery_jobs
 UNION
 SELECT j.target_family_id FROM family_recovery_jobs j
 WHERE NOT EXISTS (
  SELECT 1 FROM photo_v2_recovery_history_receipts r
  WHERE r.job_id=j.id AND r.target_family_id=j.target_family_id
 );
CREATE TRIGGER photo_v2_recovery_history_receipt_insert
BEFORE INSERT ON photo_v2_recovery_history_receipts
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=NEW.job_id) OR NOT EXISTS (
 SELECT 1 FROM family_recovery_jobs j
 JOIN family_members o ON o.family_id=j.target_family_id AND o.user_id=NEW.reviewed_by AND o.role='owner' AND o.status='active'
 JOIN users u ON u.id=o.user_id AND u.status='active'
 WHERE j.id=NEW.job_id AND j.target_family_id=NEW.target_family_id
 AND j.source_family_id<>j.target_family_id
 AND j.lease_token IS NULL AND j.lease_until IS NULL
 AND j.backup_completed_at IS NOT NULL AND j.readback_completed_at IS NOT NULL
 AND j.failed_count=0 AND j.verified_count=j.expected_count
 AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages p WHERE p.job_id=j.id AND p.readback_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id IN(j.source_family_id,j.target_family_id))
 AND NOT EXISTS(SELECT 1 FROM photo_v2_private_folders p WHERE p.family_id IN(j.source_family_id,j.target_family_id))
 AND NOT EXISTS(SELECT 1 FROM hub_device_folders p WHERE p.family_id IN(j.source_family_id,j.target_family_id))
 AND (
  (NEW.disposition='cancelled-before-switch' AND j.state='cancelled'
   AND j.switched_at IS NULL AND j.d1_access_cleaned_at IS NULL AND j.r2_cleaned_at IS NULL
   AND j.live_cleaned_at IS NULL AND j.drive_isolated_at IS NULL AND j.metadata_purged_at IS NULL
   AND (j.session_cleanup_required=0 OR j.session_cleaned_at IS NOT NULL)
   AND (
    EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id
      AND i.family_id=j.target_family_id AND i.accepted_at IS NULL
      AND (i.revoked_at IS NOT NULL OR i.expires_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now')))
    OR (j.session_cleanup_required=0
      AND NOT EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id)
      AND EXISTS(
       SELECT 1 FROM family_recovery_jobs k
       JOIN photo_v2_recovery_history_receipts r ON r.job_id=k.id AND r.target_family_id=k.target_family_id
         AND r.disposition='switched-access-closed'
       JOIN invitations i ON i.id=k.invitation_id AND i.family_id=k.target_family_id AND i.accepted_at IS NOT NULL
       WHERE k.id<>j.id AND k.state='verified' AND k.switched_at IS NOT NULL
         AND k.source_family_id=j.source_family_id AND k.target_family_id=j.target_family_id AND k.user_id=j.user_id
         AND j.invitation_id='cancelled:'||k.id||':'||j.id||':'||k.invitation_id
      ))
   ))
  OR
  (NEW.disposition='switched-access-closed' AND j.state='verified'
   AND j.switched_at IS NOT NULL AND j.d1_access_cleaned_at IS NOT NULL
   AND j.r2_cleaned_at IS NOT NULL AND j.live_cleaned_at IS NOT NULL AND j.drive_isolated_at IS NOT NULL
   AND (j.session_cleanup_required=0 OR j.session_cleaned_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM invitations i WHERE i.id=j.invitation_id AND i.family_id=j.target_family_id AND i.accepted_at IS NOT NULL)
   AND EXISTS(SELECT 1 FROM family_members m JOIN users a ON a.id=m.user_id AND a.status='active'
      WHERE m.family_id=j.target_family_id AND m.user_id=j.user_id AND m.status='active' AND m.role<>'guest')
   AND NOT EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=j.source_family_id AND m.status<>'removed')
   AND NOT EXISTS(SELECT 1 FROM sessions s WHERE s.family_id=j.source_family_id)
   AND NOT EXISTS(SELECT 1 FROM invitations i WHERE i.family_id=j.source_family_id AND i.accepted_at IS NULL AND i.revoked_at IS NULL)
   AND NOT EXISTS(SELECT 1 FROM memory_upload_sessions s WHERE s.family_id=j.source_family_id AND s.status='pending')
   AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs d WHERE d.family_id=j.source_family_id)
   AND EXISTS(SELECT 1 FROM photo_r2_pilot_archives a WHERE a.family_id=j.source_family_id)
   AND NOT EXISTS(SELECT 1 FROM photo_r2_pilot_objects p WHERE p.family_id=j.source_family_id)
   AND NOT EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=j.source_family_id AND c.refresh_token_encrypted<>'')
   AND NOT EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=j.source_family_id AND (c.refresh_token_encrypted<>'' OR c.is_active<>0))
   AND NOT EXISTS(SELECT 1 FROM google_oauth_states s WHERE s.family_id=j.source_family_id)
   AND EXISTS(SELECT 1 FROM app_settings a WHERE a.key='auth.family.hidden.'||j.source_family_id AND a.scope='platform' AND a.value_json='true'))
 )
)
BEGIN SELECT RAISE(ABORT,'Recovery history not eligible'); END;
-- Fixed historical evidence: cannot reactivate or modify the recovery job.
-- Deferred optional metadata purge must skip sealed jobs in future Worker code.
CREATE TRIGGER photo_v2_recovery_history_receipt_no_update BEFORE UPDATE ON photo_v2_recovery_history_receipts
BEGIN SELECT RAISE(ABORT,'Recovery history receipt immutable'); END;
CREATE TRIGGER photo_v2_recovery_history_receipt_no_delete BEFORE DELETE ON photo_v2_recovery_history_receipts
BEGIN SELECT RAISE(ABORT,'Recovery history receipt immutable'); END;
CREATE TRIGGER photo_v2_recovery_history_job_no_replace BEFORE INSERT ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r JOIN family_recovery_jobs j ON j.id=r.job_id
 WHERE j.id=NEW.id OR j.invitation_id=NEW.invitation_id)
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_job_no_update BEFORE UPDATE ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r JOIN family_recovery_jobs j ON j.id=r.job_id
 WHERE j.id IN(OLD.id,NEW.id) OR j.invitation_id=NEW.invitation_id)
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_job_no_delete BEFORE DELETE ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=OLD.id)
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_manifest_insert BEFORE INSERT ON family_recovery_manifest_pages
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=NEW.job_id)
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_manifest_update BEFORE UPDATE ON family_recovery_manifest_pages
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE (r.job_id=OLD.job_id OR r.job_id=NEW.job_id))
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_manifest_delete BEFORE DELETE ON family_recovery_manifest_pages
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=OLD.job_id)
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_reservation_insert BEFORE INSERT ON family_recovery_drive_reservations
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE ( r.job_id=NEW.job_id OR EXISTS(SELECT 1 FROM family_recovery_drive_reservations d WHERE d.job_id=r.job_id AND d.drive_file_id=NEW.drive_file_id) ))
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_reservation_update BEFORE UPDATE ON family_recovery_drive_reservations
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE ( (r.job_id=OLD.job_id OR r.job_id=NEW.job_id) OR EXISTS(SELECT 1 FROM family_recovery_drive_reservations d WHERE d.job_id=r.job_id AND d.drive_file_id=NEW.drive_file_id) ))
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;
CREATE TRIGGER photo_v2_recovery_history_reservation_delete BEFORE DELETE ON family_recovery_drive_reservations
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_history_receipts r WHERE r.job_id=OLD.job_id)
BEGIN SELECT RAISE(ABORT,'Recovery history sealed'); END;

DROP TRIGGER hub_device_folders_insert_guard;
CREATE TRIGGER hub_device_folders_insert_guard BEFORE INSERT ON hub_device_folders
WHEN NEW.state<>'allocated'
 OR EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=NEW.family_id)
 OR NOT (
  (NEW.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections d
   WHERE d.family_id=NEW.family_id AND d.root_folder_id=NEW.root_folder_id AND d.refresh_token_encrypted<>''))
  OR (NEW.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts d
   WHERE d.family_id=NEW.family_id AND d.id=NEW.drive_account_id AND d.root_folder_id=NEW.root_folder_id AND d.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid folder reservation'); END;
DROP TRIGGER hub_device_folders_transition;
CREATE TRIGGER hub_device_folders_transition BEFORE UPDATE ON hub_device_folders
WHEN NEW.family_id IS NOT OLD.family_id OR NEW.drive_account_id IS NOT OLD.drive_account_id
 OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.folder_id IS NOT OLD.folder_id
 OR OLD.state<>'allocated' OR NEW.state<>'ready'
 OR EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=OLD.family_id)
 OR NOT (
  (OLD.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections d
   WHERE d.family_id=OLD.family_id AND d.root_folder_id=OLD.root_folder_id AND d.refresh_token_encrypted<>''))
  OR (OLD.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts d
   WHERE d.family_id=OLD.family_id AND d.id=OLD.drive_account_id AND d.root_folder_id=OLD.root_folder_id AND d.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid folder transition'); END;
DROP TRIGGER photo_v2_batch_insert_guard;
CREATE TRIGGER photo_v2_batch_insert_guard BEFORE INSERT ON photo_v2_batches
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=NEW.family_id)
 OR NOT EXISTS(SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id
 WHERE m.family_id=NEW.family_id AND m.user_id=NEW.user_id AND m.status='active'
 AND m.role IN ('owner','family_admin','parent','child') AND u.status='active'
 AND (SELECT count(*) FROM family_members p WHERE p.user_id=m.user_id AND p.role<>'guest' AND p.status IN ('active','suspended'))=1)
 OR NOT EXISTS(SELECT 1 FROM photo_v2_private_folders p WHERE p.family_id=NEW.family_id AND p.drive_account_id IS NEW.drive_account_id AND p.folder_id=NEW.private_folder_id AND p.state='ready'
 AND ((p.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=p.family_id AND c.root_folder_id=p.root_folder_id AND c.refresh_token_encrypted<>'')) OR (p.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=p.family_id AND c.id=p.drive_account_id AND c.root_folder_id=p.root_folder_id AND c.refresh_token_encrypted<>''))))
 OR NOT (
 (NEW.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections d WHERE d.family_id=NEW.family_id AND d.refresh_token_encrypted<>''))
 OR (NEW.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts d WHERE d.id=NEW.drive_account_id AND d.family_id=NEW.family_id AND d.refresh_token_encrypted<>''))
 )
 OR (NEW.destination='memory' AND NOT EXISTS(SELECT 1 FROM family_memory_albums a WHERE a.id=NEW.album_id AND a.family_id=NEW.family_id AND a.drive_account_id IS NEW.drive_account_id AND a.drive_folder_id=NEW.archive_folder_id AND a.deletion_state='active'))
 OR (NEW.destination='living' AND NOT EXISTS(SELECT 1 FROM hub_device_folders f WHERE f.family_id=NEW.family_id AND f.drive_account_id IS NEW.drive_account_id AND f.folder_id=NEW.archive_folder_id AND f.state='ready'
 AND ((f.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=f.family_id AND c.root_folder_id=f.root_folder_id AND c.refresh_token_encrypted<>'')) OR (f.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=f.family_id AND c.id=f.drive_account_id AND c.root_folder_id=f.root_folder_id AND c.refresh_token_encrypted<>'')))))
BEGIN SELECT RAISE(ABORT,'v2 invalid batch scope or recovery'); END;
DROP TRIGGER photo_v2_photo_insert_guard;
CREATE TRIGGER photo_v2_photo_insert_guard BEFORE INSERT ON photo_v2_photos
WHEN NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND NEW.position<b.photo_count
 AND NOT EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=b.family_id))
 OR EXISTS(SELECT 1 FROM family_hub_posts h WHERE h.photo_batch_id=NEW.batch_id)
 OR NEW.archive_ref IS NEW.private_ref
 OR EXISTS(SELECT 1 FROM photo_v2_photos p WHERE p.archive_ref=NEW.private_ref OR p.private_ref=NEW.archive_ref)
 OR EXISTS(SELECT 1 FROM family_media m WHERE m.family_id=NEW.family_id AND (m.drive_file_id IN (NEW.archive_ref,NEW.private_ref) OR m.thumbnail_drive_file_id IN (NEW.archive_ref,NEW.private_ref) OR m.viewer_drive_file_id IN (NEW.archive_ref,NEW.private_ref)))
 OR length(NEW.archive_sha256)<>64 OR NEW.archive_sha256 GLOB '*[^0-9a-f]*'
 OR (NEW.private_sha256 IS NOT NULL AND (length(NEW.private_sha256)<>64 OR NEW.private_sha256 GLOB '*[^0-9a-f]*'))
 OR length(NEW.viewer_sha256)<>64 OR NEW.viewer_sha256 GLOB '*[^0-9a-f]*'
 OR length(NEW.thumbnail_sha256)<>64 OR NEW.thumbnail_sha256 GLOB '*[^0-9a-f]*'
 OR NEW.viewer_mime NOT IN ('image/webp','image/jpeg') OR NEW.thumbnail_mime NOT IN ('image/webp','image/jpeg')
BEGIN SELECT RAISE(ABORT,'v2 invalid canonical photo'); END;
DROP TRIGGER photo_v2_post_recovery;
CREATE TRIGGER photo_v2_post_recovery BEFORE UPDATE ON family_hub_posts WHEN OLD.photo_batch_id IS NOT NULL AND EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=OLD.family_id)
BEGIN SELECT RAISE(ABORT,'v2 recovery locked'); END;
DROP TRIGGER photo_v2_private_insert;
CREATE TRIGGER photo_v2_private_insert BEFORE INSERT ON photo_v2_private_folders
WHEN NEW.state<>'allocated'
 OR EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=NEW.family_id)
 OR NOT (
  (NEW.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=NEW.family_id AND c.root_folder_id=NEW.root_folder_id AND c.refresh_token_encrypted<>''))
  OR (NEW.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=NEW.family_id AND c.id=NEW.drive_account_id AND c.root_folder_id=NEW.root_folder_id AND c.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid private folder reservation'); END;
DROP TRIGGER photo_v2_private_ready;
CREATE TRIGGER photo_v2_private_ready BEFORE UPDATE ON photo_v2_private_folders
WHEN NEW.family_id IS NOT OLD.family_id OR NEW.drive_account_id IS NOT OLD.drive_account_id OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.folder_id IS NOT OLD.folder_id OR OLD.state<>'allocated' OR NEW.state<>'ready'
 OR EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=OLD.family_id)
 OR NOT (
  (OLD.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=OLD.family_id AND c.root_folder_id=OLD.root_folder_id AND c.refresh_token_encrypted<>''))
  OR (OLD.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=OLD.family_id AND c.id=OLD.drive_account_id AND c.root_folder_id=OLD.root_folder_id AND c.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid private folder transition'); END;
DROP TRIGGER photo_v2_ref_recovery_guard;
CREATE TRIGGER photo_v2_ref_recovery_guard BEFORE INSERT ON photo_v2_album_refs
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=NEW.family_id)
 OR NOT EXISTS(SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=NEW.family_id AND m.user_id=NEW.added_by AND m.status='active' AND m.role<>'guest' AND u.status='active')
BEGIN SELECT RAISE(ABORT,'v2 reference scope or recovery'); END;
