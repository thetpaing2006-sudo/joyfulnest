-- Keep the source snapshot locked until a separately validated cleanup phase.
ALTER TABLE family_recovery_jobs ADD COLUMN switched_at TEXT;
CREATE TRIGGER recovery_switch_atomic BEFORE UPDATE OF switched_at ON family_recovery_jobs
WHEN NEW.switched_at IS NOT NULL
BEGIN
 SELECT CASE WHEN OLD.switched_at IS NOT NULL OR OLD.state<>'verified' OR OLD.backup_completed_at IS NULL OR OLD.verified_count<>OLD.expected_count OR OLD.lease_token IS NOT NULL OR OLD.source_family_id=OLD.target_family_id
 THEN RAISE(ABORT,'Recovery not ready') END;
 SELECT CASE WHEN NOT EXISTS(
 SELECT 1 FROM invitations i JOIN users u ON u.email=i.email
 WHERE i.id=OLD.invitation_id AND u.id=OLD.user_id AND i.family_id=OLD.target_family_id AND i.role<>'guest' AND i.role<>'owner' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>NEW.switched_at
 ) OR EXISTS(SELECT 1 FROM family_profile_claims WHERE invitation_id=OLD.invitation_id)
 THEN RAISE(ABORT,'Invitation unavailable') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND user_id=OLD.user_id AND role='owner' AND status='active')
 OR EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND user_id<>OLD.user_id AND status<>'removed')
 OR EXISTS(SELECT 1 FROM family_members WHERE user_id=OLD.user_id AND family_id<>OLD.source_family_id AND role<>'guest' AND status<>'removed')
 OR EXISTS(SELECT 1 FROM family_members WHERE user_id=OLD.user_id AND family_id=OLD.target_family_id AND status<>'removed')
 OR NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.target_family_id AND role='owner' AND status='active')
 OR EXISTS(SELECT 1 FROM memory_upload_sessions WHERE family_id=OLD.source_family_id AND status='pending')
 OR (SELECT COUNT(*) FROM family_media WHERE family_id=OLD.source_family_id)<>OLD.expected_count
 THEN RAISE(ABORT,'Membership or snapshot changed') END;
 UPDATE family_members SET status='removed' WHERE family_id=OLD.source_family_id AND user_id=OLD.user_id AND role='owner' AND status='active';
 INSERT INTO family_members(id,family_id,user_id,role,status,created_at)
 SELECT lower(hex(randomblob(16))),OLD.target_family_id,OLD.user_id,role,'active',NEW.switched_at FROM invitations WHERE id=OLD.invitation_id
 ON CONFLICT(family_id,user_id) DO UPDATE SET role=excluded.role,status='active' WHERE family_members.status='removed';
 UPDATE invitations SET accepted_at=NEW.switched_at WHERE id=OLD.invitation_id;
END;
CREATE TRIGGER recovery_switch_no_cancel BEFORE UPDATE OF state ON family_recovery_jobs
WHEN OLD.switched_at IS NOT NULL AND NEW.state IN ('cancelled','blocked','pending','verifying')
BEGIN SELECT RAISE(ABORT,'Membership already switched'); END;
