// Exact receipt trigger eligibility; generated from reviewed SQL, verified in tests.
export const receiptEligibility = `EXISTS(
 SELECT 1 FROM family_recovery_jobs j
 JOIN family_members o ON o.family_id=j.target_family_id AND o.user_id=q.reviewed_by AND o.role='owner' AND o.status='active'
 JOIN users u ON u.id=o.user_id AND u.status='active'
 WHERE j.id=q.job_id AND j.target_family_id=q.target_family_id
 AND j.source_family_id<>j.target_family_id
 AND j.lease_token IS NULL AND j.lease_until IS NULL
 AND j.backup_completed_at IS NOT NULL AND j.readback_completed_at IS NOT NULL
 AND j.failed_count=0 AND j.verified_count=j.expected_count
 AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages p WHERE p.job_id=j.id AND p.readback_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id IN(j.source_family_id,j.target_family_id))
 AND NOT EXISTS(SELECT 1 FROM photo_v2_private_folders p WHERE p.family_id IN(j.source_family_id,j.target_family_id))
 AND NOT EXISTS(SELECT 1 FROM hub_device_folders p WHERE p.family_id IN(j.source_family_id,j.target_family_id))
 AND (
  (q.disposition='cancelled-before-switch' AND j.state='cancelled'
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
  (q.disposition='switched-access-closed' AND j.state='verified'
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
)`;
