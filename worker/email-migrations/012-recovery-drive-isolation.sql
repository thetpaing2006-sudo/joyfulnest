-- Block credential restoration after a completed family switch.
ALTER TABLE family_recovery_jobs
ADD COLUMN drive_isolated_at TEXT;

CREATE TRIGGER recovery_guard_family_drive_connections_insert
BEFORE INSERT ON family_drive_connections
WHEN NEW.refresh_token_encrypted<>''
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family Drive access closed');
END;

CREATE TRIGGER recovery_guard_family_drive_connections_update
BEFORE UPDATE ON family_drive_connections
WHEN NEW.refresh_token_encrypted<>''
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family Drive access closed');
END;

CREATE TRIGGER recovery_guard_family_drive_accounts_insert
BEFORE INSERT ON family_drive_accounts
WHEN (NEW.refresh_token_encrypted<>'' OR NEW.is_active<>0)
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family Drive access closed');
END;

CREATE TRIGGER recovery_guard_family_drive_accounts_update
BEFORE UPDATE ON family_drive_accounts
WHEN (NEW.refresh_token_encrypted<>'' OR NEW.is_active<>0)
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family Drive access closed');
END;

CREATE TRIGGER recovery_guard_oauth_state
BEFORE INSERT ON google_oauth_states
WHEN EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family OAuth access closed');
END;

-- Metadata purge requires completed Drive credential isolation.
CREATE TRIGGER recovery_purge_drive_isolation_guard
BEFORE UPDATE OF metadata_purged_at ON family_recovery_jobs
WHEN NEW.metadata_purged_at IS NOT NULL
AND (
 OLD.drive_isolated_at IS NULL
 OR EXISTS(
  SELECT 1 FROM family_drive_connections
  WHERE family_id=OLD.source_family_id
  AND refresh_token_encrypted<>''
 )
 OR EXISTS(
  SELECT 1 FROM family_drive_accounts
  WHERE family_id=OLD.source_family_id
  AND (refresh_token_encrypted<>'' OR is_active<>0)
 )
 OR EXISTS(
  SELECT 1 FROM google_oauth_states
  WHERE family_id=OLD.source_family_id
 )
)
BEGIN
 SELECT RAISE(ABORT,'Drive isolation incomplete');
END;

-- Prevent membership restoration in a recovered family.
CREATE TRIGGER recovery_guard_membership_insert
BEFORE INSERT ON family_members
WHEN NEW.status<>'removed'
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family membership closed');
END;

CREATE TRIGGER recovery_guard_membership_update
BEFORE UPDATE ON family_members
WHEN NEW.status<>'removed'
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,'Recovered family membership closed');
END;

-- Revoke outstanding source invitations atomically.
CREATE TRIGGER recovery_revoke_source_invitations
AFTER UPDATE OF switched_at ON family_recovery_jobs
WHEN OLD.switched_at IS NULL
AND NEW.switched_at IS NOT NULL
AND NEW.source_family_id<>NEW.target_family_id
BEGIN
 UPDATE invitations
 SET revoked_at=NEW.switched_at
 WHERE family_id=NEW.source_family_id
 AND accepted_at IS NULL
 AND revoked_at IS NULL;
END;

-- Independent retry scheduling.
ALTER TABLE family_recovery_jobs
ADD COLUMN live_retry_at TEXT;

ALTER TABLE family_recovery_jobs
ADD COLUMN drive_retry_at TEXT;
