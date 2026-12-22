-- JN-V8-008C.2 08G-R2 REVIEW CANDIDATE ONLY.
-- DO NOT execute against remote D1. Requires explicit approval and staging.
-- Entire script must execute in ONE atomic migration transaction with FK ON.
-- Do not split statements or use PRAGMA foreign_keys=OFF/defer_foreign_keys=OFF.
CREATE TABLE jn08g_guard(phase TEXT PRIMARY KEY, ok INTEGER NOT NULL CHECK(ok=1));
INSERT INTO jn08g_guard(phase,ok) SELECT 'baseline',CASE WHEN (EXISTS(SELECT 1 FROM sqlite_schema WHERE type='index' AND name='idx_family_hub_posts_author' AND tbl_name='family_hub_posts' AND sql='CREATE INDEX idx_family_hub_posts_author ON family_hub_posts(     family_id, author_user_id, created_at DESC )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='index' AND name='idx_family_hub_posts_feed' AND tbl_name='family_hub_posts' AND sql='CREATE INDEX idx_family_hub_posts_feed ON family_hub_posts(     family_id, deleted_at, created_at DESC )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='index' AND name='idx_hub_post_comments' AND tbl_name='hub_post_comments' AND sql='CREATE INDEX idx_hub_post_comments ON hub_post_comments(family_id,post_id,created_at,id)') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_hub_posts' AND tbl_name='family_hub_posts' AND sql='CREATE TABLE family_hub_posts (     id TEXT PRIMARY KEY,     family_id TEXT NOT NULL         REFERENCES families(id) ON DELETE CASCADE,     author_user_id TEXT NOT NULL         REFERENCES users(id) ON DELETE CASCADE,     body TEXT NOT NULL         CHECK (length(body) BETWEEN 1 AND 5000),     visibility TEXT NOT NULL DEFAULT ''family''         CHECK (visibility = ''family''),     created_at TEXT NOT NULL,     updated_at TEXT,     deleted_at TEXT )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='hub_post_comments' AND tbl_name='hub_post_comments' AND sql='CREATE TABLE hub_post_comments (  id TEXT PRIMARY KEY,  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,  post_id TEXT NOT NULL REFERENCES family_hub_posts(id) ON DELETE CASCADE,  author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),  created_at TEXT NOT NULL )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='hub_post_reactions' AND tbl_name='hub_post_reactions' AND sql='CREATE TABLE hub_post_reactions (  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,  post_id TEXT NOT NULL REFERENCES family_hub_posts(id) ON DELETE CASCADE,  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  created_at TEXT NOT NULL,  PRIMARY KEY(family_id,post_id,user_id) )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_family_hub_posts_delete' AND tbl_name='family_hub_posts' AND sql='CREATE TRIGGER recovery_lock_family_hub_posts_delete BEFORE DELETE ON family_hub_posts WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND source_family_id = OLD.family_id ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_family_hub_posts_insert' AND tbl_name='family_hub_posts' AND sql='CREATE TRIGGER recovery_lock_family_hub_posts_insert BEFORE INSERT ON family_hub_posts WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND source_family_id = NEW.family_id ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_family_hub_posts_update' AND tbl_name='family_hub_posts' AND sql='CREATE TRIGGER recovery_lock_family_hub_posts_update BEFORE UPDATE ON family_hub_posts WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND (         source_family_id = OLD.family_id         OR source_family_id = NEW.family_id     ) ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_hub_post_comments_delete' AND tbl_name='hub_post_comments' AND sql='CREATE TRIGGER recovery_lock_hub_post_comments_delete BEFORE DELETE ON hub_post_comments WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND source_family_id = OLD.family_id ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_hub_post_comments_insert' AND tbl_name='hub_post_comments' AND sql='CREATE TRIGGER recovery_lock_hub_post_comments_insert BEFORE INSERT ON hub_post_comments WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND source_family_id = NEW.family_id ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_hub_post_comments_update' AND tbl_name='hub_post_comments' AND sql='CREATE TRIGGER recovery_lock_hub_post_comments_update BEFORE UPDATE ON hub_post_comments WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND (         source_family_id = OLD.family_id         OR source_family_id = NEW.family_id     ) ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_hub_post_reactions_delete' AND tbl_name='hub_post_reactions' AND sql='CREATE TRIGGER recovery_lock_hub_post_reactions_delete BEFORE DELETE ON hub_post_reactions WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND source_family_id = OLD.family_id ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_hub_post_reactions_insert' AND tbl_name='hub_post_reactions' AND sql='CREATE TRIGGER recovery_lock_hub_post_reactions_insert BEFORE INSERT ON hub_post_reactions WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND source_family_id = NEW.family_id ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_lock_hub_post_reactions_update' AND tbl_name='hub_post_reactions' AND sql='CREATE TRIGGER recovery_lock_hub_post_reactions_update BEFORE UPDATE ON hub_post_reactions WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN (''pending'',''verifying'',''verified'')     AND (         source_family_id = OLD.family_id         OR source_family_id = NEW.family_id     ) ) BEGIN     SELECT RAISE(ABORT,''Family recovery is in progress''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='families' AND tbl_name='families' AND sql='CREATE TABLE families (   id TEXT PRIMARY KEY,   name TEXT NOT NULL,   created_at TEXT NOT NULL , shard_id TEXT NOT NULL DEFAULT ''shard_001'')') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='users' AND tbl_name='users' AND sql='CREATE TABLE users (   id TEXT PRIMARY KEY,   email TEXT NOT NULL COLLATE NOCASE UNIQUE,   display_name TEXT NOT NULL,   password_hash TEXT NOT NULL,   password_salt TEXT NOT NULL,   status TEXT NOT NULL DEFAULT ''active'' CHECK (status IN (''active'', ''suspended'', ''disabled'')),   created_at TEXT NOT NULL,   updated_at TEXT )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_members' AND tbl_name='family_members' AND sql='CREATE TABLE family_members (   id TEXT PRIMARY KEY,   family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,   user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,   role TEXT NOT NULL CHECK (role IN (''owner'', ''family_admin'', ''parent'', ''child'', ''guest'')),   status TEXT NOT NULL DEFAULT ''active'' CHECK (status IN (''active'', ''invited'', ''suspended'', ''removed'')),   created_at TEXT NOT NULL,   UNIQUE (family_id, user_id) )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='index' AND name='idx_family_members_one_primary' AND tbl_name='family_members' AND sql='CREATE UNIQUE INDEX idx_family_members_one_primary ON family_members(user_id) WHERE role <> ''guest'' AND status IN (''active'', ''suspended'')') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_recovery_jobs' AND tbl_name='family_recovery_jobs' AND sql='CREATE TABLE family_recovery_jobs (  id TEXT PRIMARY KEY,  invitation_id TEXT NOT NULL UNIQUE,  user_id TEXT NOT NULL,  source_family_id TEXT NOT NULL,  target_family_id TEXT NOT NULL,  state TEXT NOT NULL DEFAULT ''pending''  CHECK(state IN (''pending'',''verifying'',''blocked'',''verified'',''cancelled'')),  cursor TEXT NOT NULL DEFAULT '''',  verified_count INTEGER NOT NULL DEFAULT 0 CHECK(verified_count>=0),  failed_count INTEGER NOT NULL DEFAULT 0 CHECK(failed_count>=0),  expected_count INTEGER NOT NULL CHECK(expected_count>=0),  lease_token TEXT,  lease_until TEXT,  available_at TEXT NOT NULL,  created_at TEXT NOT NULL,  updated_at TEXT NOT NULL , backup_kind TEXT NOT NULL DEFAULT ''albums'' CHECK(backup_kind IN (''albums'',''media'')), backup_cursor TEXT NOT NULL DEFAULT '''', backup_completed_at TEXT, switched_at TEXT, d1_access_cleaned_at TEXT, readback_completed_at TEXT, r2_cleaned_at TEXT, live_cleaned_at TEXT, metadata_purged_at TEXT, backup_stage TEXT CHECK (     backup_stage IN (         ''albums'',         ''media'',         ''posts'',         ''comments'',         ''reactions''     ) ), drive_isolated_at TEXT, live_retry_at TEXT, drive_retry_at TEXT, session_cleanup_required INTEGER NOT NULL DEFAULT 0 CHECK(session_cleanup_required IN (0,1)), session_cleaned_at TEXT, session_retry_at TEXT)') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_memory_albums' AND tbl_name='family_memory_albums' AND sql='CREATE TABLE family_memory_albums (   id TEXT PRIMARY KEY,   family_id TEXT NOT NULL,   name TEXT NOT NULL,   drive_folder_id TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL, about_notes TEXT, moment_date TEXT, book_style TEXT NOT NULL DEFAULT ''classic'', drive_account_id TEXT REFERENCES family_drive_accounts(id), created_by TEXT DEFAULT NULL, deletion_state TEXT NOT NULL DEFAULT ''active'' CHECK (deletion_state IN (''active'', ''deleting'')),   UNIQUE (family_id, name),   UNIQUE (family_id, drive_folder_id),   FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_drive_accounts' AND tbl_name='family_drive_accounts' AND sql='CREATE TABLE family_drive_accounts (id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id), google_account_email TEXT NOT NULL COLLATE NOCASE, refresh_token_encrypted TEXT NOT NULL, root_folder_id TEXT NOT NULL, connected_at TEXT NOT NULL, updated_at TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0,1)), UNIQUE(family_id,google_account_email))') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_drive_connections' AND tbl_name='family_drive_connections' AND sql='CREATE TABLE family_drive_connections (   family_id TEXT PRIMARY KEY,   google_account_email TEXT,   refresh_token_encrypted TEXT NOT NULL,   root_folder_id TEXT NOT NULL,   connected_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_media' AND tbl_name='family_media' AND sql='CREATE TABLE "family_media" (   id TEXT PRIMARY KEY,   family_id TEXT NOT NULL,   uploaded_by TEXT NOT NULL,   drive_file_id TEXT NOT NULL,   album_id TEXT,   file_name TEXT NOT NULL,   mime_type TEXT NOT NULL,   media_type TEXT NOT NULL CHECK (media_type IN (''image'', ''video'')),   moderation_status TEXT NOT NULL DEFAULT ''pending_review''     CHECK (moderation_status IN (''pending_review'', ''manual_review'', ''approved'', ''rejected'', ''blocked'', ''deleting'')),   moderation_reason TEXT,   reviewed_by TEXT,   reviewed_at TEXT,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL,   caption TEXT,   thumbnail_drive_file_id TEXT, viewer_drive_file_id TEXT, photo_date TEXT, story TEXT,   UNIQUE (family_id, drive_file_id),   FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,   FOREIGN KEY (uploaded_by) REFERENCES users(id),   FOREIGN KEY (reviewed_by) REFERENCES users(id) )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='photo_r2_pilot_objects' AND tbl_name='photo_r2_pilot_objects' AND sql='CREATE TABLE photo_r2_pilot_objects (object_key TEXT PRIMARY KEY,family_id TEXT NOT NULL,media_id TEXT NOT NULL,kind TEXT NOT NULL,bytes INTEGER NOT NULL CHECK(bytes>0),drive_file_id TEXT NOT NULL,state TEXT NOT NULL DEFAULT ''pending'',expires_at INTEGER NOT NULL DEFAULT 0)') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='photo_r2_pilot_archives' AND tbl_name='photo_r2_pilot_archives' AND sql='CREATE TABLE photo_r2_pilot_archives (family_id TEXT PRIMARY KEY,created_at TEXT NOT NULL)') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='app_settings' AND tbl_name='app_settings' AND sql='CREATE TABLE app_settings (   key TEXT PRIMARY KEY,   value_json TEXT NOT NULL,   scope TEXT NOT NULL DEFAULT ''platform'' CHECK (scope IN (''platform'', ''family'')),   family_id TEXT REFERENCES families(id) ON DELETE CASCADE,   updated_by TEXT REFERENCES users(id),   updated_at TEXT NOT NULL )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='event_outbox' AND tbl_name='event_outbox' AND sql='CREATE TABLE event_outbox (     id TEXT PRIMARY KEY,     family_id TEXT NOT NULL,     actor_user_id TEXT NOT NULL,     event_type TEXT NOT NULL,     resource_id TEXT NOT NULL,     created_at TEXT NOT NULL,     status TEXT NOT NULL DEFAULT ''pending''         CHECK(status IN (             ''pending'',             ''processing'',             ''delivered'',             ''failed''         )),     attempts INTEGER NOT NULL DEFAULT 0,     available_at TEXT NOT NULL,     lease_until TEXT,     lease_token TEXT,     last_error TEXT,     UNIQUE(family_id,event_type,resource_id) )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='sessions' AND tbl_name='sessions' AND sql='CREATE TABLE sessions (   id TEXT PRIMARY KEY,   user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,   family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,   token_hash TEXT NOT NULL UNIQUE,   expires_at TEXT NOT NULL,   created_at TEXT NOT NULL,   last_seen_at TEXT )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='invitations' AND tbl_name='invitations' AND sql='CREATE TABLE invitations (   id TEXT PRIMARY KEY,   family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,   email TEXT NOT NULL COLLATE NOCASE,   role TEXT NOT NULL CHECK (role IN (''family_admin'', ''parent'', ''child'', ''guest'')),   token_hash TEXT NOT NULL UNIQUE,   invited_by TEXT NOT NULL REFERENCES users(id),   expires_at TEXT NOT NULL,   accepted_at TEXT,   revoked_at TEXT,   created_at TEXT NOT NULL )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='google_oauth_states' AND tbl_name='google_oauth_states' AND sql='CREATE TABLE google_oauth_states (   state_hash TEXT PRIMARY KEY,   family_id TEXT NOT NULL,   user_id TEXT NOT NULL,   expires_at TEXT NOT NULL,   created_at TEXT NOT NULL, drive_mode TEXT NOT NULL DEFAULT ''reconnect'', drive_account_id TEXT,   FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,   FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='memory_upload_sessions' AND tbl_name='memory_upload_sessions' AND sql='CREATE TABLE memory_upload_sessions (   id TEXT PRIMARY KEY,   family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,   user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,   album_id TEXT NOT NULL REFERENCES family_memory_albums(id) ON DELETE CASCADE,   drive_folder_id TEXT NOT NULL,   upload_url_encrypted TEXT NOT NULL,   file_name TEXT NOT NULL,   mime_type TEXT NOT NULL,   file_size INTEGER NOT NULL CHECK (file_size > 0),   caption TEXT,   status TEXT NOT NULL DEFAULT ''pending''     CHECK (status IN (''pending'', ''complete'', ''failed'')),   media_id TEXT,   expires_at TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='memory_delete_jobs' AND tbl_name='memory_delete_jobs' AND sql='CREATE TABLE memory_delete_jobs (   id TEXT PRIMARY KEY,   family_id TEXT NOT NULL,   job_type TEXT NOT NULL CHECK (job_type IN (''media'',''album'')),   media_id TEXT,   album_id TEXT,   status TEXT NOT NULL DEFAULT ''pending'' CHECK (status IN (''pending'',''retry'')),   attempts INTEGER NOT NULL DEFAULT 0,   last_error TEXT,   next_attempt_at TEXT NOT NULL,   created_at TEXT NOT NULL,   updated_at TEXT NOT NULL )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='table' AND name='family_recovery_manifest_pages' AND tbl_name='family_recovery_manifest_pages' AND sql='CREATE TABLE "family_recovery_manifest_pages" (     job_id TEXT NOT NULL         REFERENCES family_recovery_jobs(id),     kind TEXT NOT NULL CHECK (         kind IN (             ''albums'',             ''media'',             ''posts'',             ''comments'',             ''reactions''         )     ),     cursor TEXT NOT NULL,     next_cursor TEXT,     drive_file_id TEXT NOT NULL,     drive_folder_id TEXT NOT NULL,     item_count INTEGER NOT NULL         CHECK (item_count >= 0),     created_at TEXT NOT NULL,     readback_at TEXT,     PRIMARY KEY (job_id, kind, cursor) )') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_switch_atomic' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_switch_atomic BEFORE UPDATE OF switched_at ON family_recovery_jobs WHEN NEW.switched_at IS NOT NULL BEGIN  SELECT CASE WHEN OLD.switched_at IS NOT NULL OR OLD.state<>''verified'' OR OLD.backup_completed_at IS NULL OR OLD.verified_count<>OLD.expected_count OR OLD.lease_token IS NOT NULL OR OLD.source_family_id=OLD.target_family_id  THEN RAISE(ABORT,''Recovery not ready'') END;  SELECT CASE WHEN NOT EXISTS(  SELECT 1 FROM invitations i JOIN users u ON u.email=i.email  WHERE i.id=OLD.invitation_id AND u.id=OLD.user_id AND i.family_id=OLD.target_family_id AND i.role<>''guest'' AND i.role<>''owner'' AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>NEW.switched_at  ) OR EXISTS(SELECT 1 FROM family_profile_claims WHERE invitation_id=OLD.invitation_id)  THEN RAISE(ABORT,''Invitation unavailable'') END;  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND user_id=OLD.user_id AND role=''owner'' AND status=''active'')  OR EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND user_id<>OLD.user_id AND status<>''removed'')  OR EXISTS(SELECT 1 FROM family_members WHERE user_id=OLD.user_id AND family_id<>OLD.source_family_id AND role<>''guest'' AND status<>''removed'')  OR EXISTS(SELECT 1 FROM family_members WHERE user_id=OLD.user_id AND family_id=OLD.target_family_id AND status<>''removed'')  OR NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.target_family_id AND role=''owner'' AND status=''active'')  OR EXISTS(SELECT 1 FROM memory_upload_sessions WHERE family_id=OLD.source_family_id AND status=''pending'')  OR (SELECT COUNT(*) FROM family_media WHERE family_id=OLD.source_family_id)<>OLD.expected_count  THEN RAISE(ABORT,''Membership or snapshot changed'') END;  UPDATE family_members SET status=''removed'' WHERE family_id=OLD.source_family_id AND user_id=OLD.user_id AND role=''owner'' AND status=''active'';  INSERT INTO family_members(id,family_id,user_id,role,status,created_at)  SELECT lower(hex(randomblob(16))),OLD.target_family_id,OLD.user_id,role,''active'',NEW.switched_at FROM invitations WHERE id=OLD.invitation_id  ON CONFLICT(family_id,user_id) DO UPDATE SET role=excluded.role,status=''active'' WHERE family_members.status=''removed'';  UPDATE invitations SET accepted_at=NEW.switched_at WHERE id=OLD.invitation_id; END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_switch_no_cancel' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_switch_no_cancel BEFORE UPDATE OF state ON family_recovery_jobs WHEN OLD.switched_at IS NOT NULL AND NEW.state IN (''cancelled'',''blocked'',''pending'',''verifying'') BEGIN SELECT RAISE(ABORT,''Membership already switched''); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_membership_insert' AND tbl_name='family_members' AND sql='CREATE TRIGGER recovery_guard_membership_insert
BEFORE INSERT ON family_members
WHEN NEW.status<>''removed''
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family membership closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_membership_update' AND tbl_name='family_members' AND sql='CREATE TRIGGER recovery_guard_membership_update
BEFORE UPDATE ON family_members
WHEN NEW.status<>''removed''
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family membership closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_family_drive_connections_insert' AND tbl_name='family_drive_connections' AND sql='CREATE TRIGGER recovery_guard_family_drive_connections_insert
BEFORE INSERT ON family_drive_connections
WHEN NEW.refresh_token_encrypted<>''''
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family Drive access closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_family_drive_connections_update' AND tbl_name='family_drive_connections' AND sql='CREATE TRIGGER recovery_guard_family_drive_connections_update
BEFORE UPDATE ON family_drive_connections
WHEN NEW.refresh_token_encrypted<>''''
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family Drive access closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_family_drive_accounts_insert' AND tbl_name='family_drive_accounts' AND sql='CREATE TRIGGER recovery_guard_family_drive_accounts_insert
BEFORE INSERT ON family_drive_accounts
WHEN (NEW.refresh_token_encrypted<>'''' OR NEW.is_active<>0)
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family Drive access closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_family_drive_accounts_update' AND tbl_name='family_drive_accounts' AND sql='CREATE TRIGGER recovery_guard_family_drive_accounts_update
BEFORE UPDATE ON family_drive_accounts
WHEN (NEW.refresh_token_encrypted<>'''' OR NEW.is_active<>0)
AND EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family Drive access closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_guard_oauth_state' AND tbl_name='google_oauth_states' AND sql='CREATE TRIGGER recovery_guard_oauth_state
BEFORE INSERT ON google_oauth_states
WHEN EXISTS(
 SELECT 1 FROM family_recovery_jobs
 WHERE source_family_id=NEW.family_id
 AND switched_at IS NOT NULL
)
BEGIN
 SELECT RAISE(ABORT,''Recovered family OAuth access closed'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_revoke_source_invitations' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_revoke_source_invitations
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
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_metadata_purge_guard' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_metadata_purge_guard BEFORE UPDATE OF metadata_purged_at ON family_recovery_jobs WHEN NEW.metadata_purged_at IS NOT NULL BEGIN  SELECT CASE WHEN OLD.metadata_purged_at IS NOT NULL OR OLD.state<>''verified'' OR OLD.source_family_id=OLD.target_family_id OR OLD.readback_completed_at IS NULL OR OLD.switched_at IS NULL OR OLD.d1_access_cleaned_at IS NULL OR OLD.r2_cleaned_at IS NULL OR OLD.live_cleaned_at IS NULL OR OLD.lease_token IS NOT NULL  OR EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND status<>''removed'')  OR NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.target_family_id AND user_id=OLD.user_id AND status=''active'' AND role<>''guest'')  OR EXISTS(SELECT 1 FROM memory_upload_sessions WHERE family_id=OLD.source_family_id AND status=''pending'')  OR EXISTS(SELECT 1 FROM memory_delete_jobs WHERE family_id=OLD.source_family_id)  OR EXISTS(SELECT 1 FROM photo_r2_pilot_objects WHERE family_id=OLD.source_family_id)  THEN RAISE(ABORT,''Recovery purge not ready'') END; END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_metadata_purge_apply' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_metadata_purge_apply AFTER UPDATE OF metadata_purged_at ON family_recovery_jobs WHEN NEW.metadata_purged_at IS NOT NULL BEGIN  DELETE FROM memory_comments WHERE family_id=NEW.source_family_id;  DELETE FROM memory_reactions WHERE family_id=NEW.source_family_id;  DELETE FROM family_media_references WHERE family_id=NEW.source_family_id;  DELETE FROM memory_upload_sessions WHERE family_id=NEW.source_family_id;  DELETE FROM family_media WHERE family_id=NEW.source_family_id;  DELETE FROM family_memory_albums WHERE family_id=NEW.source_family_id;  INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at)  VALUES(lower(hex(randomblob(16))),NEW.source_family_id,NEW.user_id,''recovery_metadata_purge'',''recovery'',NEW.id,NEW.metadata_purged_at); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_purge_drive_isolation_guard' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_purge_drive_isolation_guard
BEFORE UPDATE OF metadata_purged_at ON family_recovery_jobs
WHEN NEW.metadata_purged_at IS NOT NULL
AND (
 OLD.drive_isolated_at IS NULL
 OR EXISTS(
  SELECT 1 FROM family_drive_connections
  WHERE family_id=OLD.source_family_id
  AND refresh_token_encrypted<>''''
 )
 OR EXISTS(
  SELECT 1 FROM family_drive_accounts
  WHERE family_id=OLD.source_family_id
  AND (refresh_token_encrypted<>'''' OR is_active<>0)
 )
 OR EXISTS(
  SELECT 1 FROM google_oauth_states
  WHERE family_id=OLD.source_family_id
 )
)
BEGIN
 SELECT RAISE(ABORT,''Drive isolation incomplete'');
END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_d1_access_cleanup' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_d1_access_cleanup BEFORE UPDATE OF d1_access_cleaned_at ON family_recovery_jobs WHEN NEW.d1_access_cleaned_at IS NOT NULL BEGIN  SELECT CASE WHEN OLD.d1_access_cleaned_at IS NOT NULL OR OLD.switched_at IS NULL OR OLD.backup_completed_at IS NULL OR OLD.state<>''verified'' OR OLD.source_family_id=OLD.target_family_id  OR EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.source_family_id AND status<>''removed'')  OR NOT EXISTS(SELECT 1 FROM family_members WHERE family_id=OLD.target_family_id AND user_id=OLD.user_id AND status=''active'' AND role<>''guest'')  OR EXISTS(SELECT 1 FROM memory_upload_sessions WHERE family_id=OLD.source_family_id AND status=''pending'')  OR EXISTS(SELECT 1 FROM memory_delete_jobs WHERE family_id=OLD.source_family_id)  THEN RAISE(ABORT,''Recovery cleanup not ready'') END;  DELETE FROM sessions WHERE family_id=OLD.source_family_id;  UPDATE invitations SET revoked_at=NEW.d1_access_cleaned_at WHERE family_id=OLD.source_family_id AND accepted_at IS NULL AND revoked_at IS NULL;  INSERT INTO app_settings(key,value_json,scope,family_id,updated_by,updated_at)  VALUES(''auth.family.hidden.''||OLD.source_family_id,''true'',''platform'',NULL,OLD.user_id,NEW.d1_access_cleaned_at)  ON CONFLICT(key) DO UPDATE SET value_json=''true'',updated_at=excluded.updated_at;  INSERT INTO audit_logs(id,family_id,actor_user_id,action,target_type,target_id,created_at)  VALUES(lower(hex(randomblob(16))),OLD.source_family_id,OLD.user_id,''recovery_access_cleanup'',''recovery'',OLD.id,NEW.d1_access_cleaned_at); END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_cache_archive' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_cache_archive AFTER UPDATE OF d1_access_cleaned_at ON family_recovery_jobs WHEN NEW.d1_access_cleaned_at IS NOT NULL BEGIN INSERT INTO photo_r2_pilot_archives(family_id,created_at) VALUES(NEW.source_family_id,NEW.d1_access_cleaned_at) ON CONFLICT DO NOTHING; END') AND
 EXISTS(SELECT 1 FROM sqlite_schema WHERE type='trigger' AND name='recovery_r2_completion_guard' AND tbl_name='family_recovery_jobs' AND sql='CREATE TRIGGER recovery_r2_completion_guard BEFORE UPDATE OF r2_cleaned_at ON family_recovery_jobs WHEN NEW.r2_cleaned_at IS NOT NULL AND (OLD.d1_access_cleaned_at IS NULL OR EXISTS(SELECT 1 FROM photo_r2_pilot_objects WHERE family_id=OLD.source_family_id)) BEGIN SELECT RAISE(ABORT,''Cache cleanup incomplete''); END')) THEN 1 ELSE 0 END;
INSERT INTO jn08g_guard(phase,ok) SELECT 'known-dependencies',CASE WHEN (NOT EXISTS(SELECT 1 FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT IN ('idx_family_hub_posts_author', 'idx_family_hub_posts_feed', 'idx_hub_post_comments', 'family_hub_posts', 'hub_post_comments', 'hub_post_reactions', 'recovery_lock_family_hub_posts_delete', 'recovery_lock_family_hub_posts_insert', 'recovery_lock_family_hub_posts_update', 'recovery_lock_hub_post_comments_delete', 'recovery_lock_hub_post_comments_insert', 'recovery_lock_hub_post_comments_update', 'recovery_lock_hub_post_reactions_delete', 'recovery_lock_hub_post_reactions_insert', 'recovery_lock_hub_post_reactions_update') AND (lower(sql) LIKE '%family_hub_posts%' OR lower(sql) LIKE '%hub_post_comments%' OR lower(sql) LIKE '%hub_post_reactions%'))) THEN 1 ELSE 0 END;
INSERT INTO jn08g_guard(phase,ok) SELECT 'recovery-quiescent-or-proven-retained',CASE WHEN (NOT EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.state IN ('pending','verifying') OR j.lease_token IS NOT NULL
 OR (j.state='verified' AND NOT ((j.backup_completed_at IS NOT NULL AND j.readback_completed_at IS NOT NULL
 AND j.switched_at IS NOT NULL AND j.d1_access_cleaned_at IS NOT NULL AND j.drive_isolated_at IS NOT NULL
 AND j.r2_cleaned_at IS NOT NULL AND j.live_cleaned_at IS NOT NULL AND j.metadata_purged_at IS NOT NULL
 AND (j.session_cleanup_required=0 OR j.session_cleaned_at IS NOT NULL)) OR ((j.backup_completed_at IS NOT NULL AND j.readback_completed_at IS NOT NULL
 AND j.switched_at IS NOT NULL AND j.drive_isolated_at IS NOT NULL AND j.live_cleaned_at IS NOT NULL
 AND (j.session_cleanup_required=0 OR j.session_cleaned_at IS NOT NULL)
 AND j.d1_access_cleaned_at IS NULL AND j.r2_cleaned_at IS NULL AND j.metadata_purged_at IS NULL
 AND j.lease_until IS NULL AND j.source_family_id<>j.target_family_id
 AND EXISTS(SELECT 1 FROM families f WHERE f.id=j.source_family_id)
 AND EXISTS(SELECT 1 FROM families f WHERE f.id=j.target_family_id)) AND (j.verified_count=j.expected_count AND j.failed_count=0
 AND (SELECT count(*) FROM family_media m WHERE m.family_id=j.source_family_id)=j.expected_count
 AND NOT EXISTS(SELECT 1 FROM family_recovery_manifest_pages p WHERE p.job_id=j.id AND p.readback_at IS NULL)) AND (NOT EXISTS(SELECT 1 FROM family_members m WHERE m.family_id=j.source_family_id AND m.status<>'removed')) AND (EXISTS(SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=j.target_family_id AND m.user_id=j.user_id AND m.status='active' AND m.role<>'guest' AND u.status='active')) AND (NOT EXISTS(SELECT 1 FROM sessions s WHERE s.family_id=j.source_family_id)) AND (NOT EXISTS(SELECT 1 FROM invitations i WHERE i.family_id=j.source_family_id AND i.accepted_at IS NULL AND i.revoked_at IS NULL)) AND (NOT EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=j.source_family_id AND c.refresh_token_encrypted<>'')
 AND NOT EXISTS(SELECT 1 FROM family_drive_accounts a WHERE a.family_id=j.source_family_id AND (a.refresh_token_encrypted<>'' OR a.is_active<>0))
 AND NOT EXISTS(SELECT 1 FROM google_oauth_states o WHERE o.family_id=j.source_family_id)) AND (NOT EXISTS(SELECT 1 FROM memory_upload_sessions s WHERE s.family_id=j.source_family_id AND s.status='pending')
 AND NOT EXISTS(SELECT 1 FROM memory_delete_jobs d WHERE d.family_id=j.source_family_id))))))) THEN 1 ELSE 0 END;
INSERT INTO jn08g_guard(phase,ok) SELECT 'foreign-keys-before',CASE WHEN (NOT EXISTS(SELECT 1 FROM pragma_foreign_key_check)) THEN 1 ELSE 0 END;
ALTER TABLE hub_post_comments RENAME TO jn08g_old_hub_post_comments;
ALTER TABLE hub_post_reactions RENAME TO jn08g_old_hub_post_reactions;
ALTER TABLE family_hub_posts RENAME TO jn08g_old_family_hub_posts;
CREATE TABLE family_hub_posts (     id TEXT PRIMARY KEY,     family_id TEXT NOT NULL         REFERENCES families(id) ON DELETE CASCADE,     author_user_id TEXT NOT NULL         REFERENCES users(id) ON DELETE CASCADE,     body TEXT NOT NULL         CHECK (length(body) BETWEEN 0 AND 5000),     visibility TEXT NOT NULL DEFAULT 'family'         CHECK (visibility = 'family'),     created_at TEXT NOT NULL,     updated_at TEXT,     deleted_at TEXT, photo_batch_id TEXT UNIQUE, CHECK(length(body)>=1 OR photo_batch_id IS NOT NULL) );
INSERT INTO family_hub_posts(id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at) SELECT id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at FROM jn08g_old_family_hub_posts;
INSERT INTO jn08g_guard(phase,ok) SELECT 'family_hub_posts-complete',CASE WHEN ((SELECT count(*) FROM family_hub_posts)=(SELECT count(*) FROM jn08g_old_family_hub_posts) AND NOT EXISTS(SELECT id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at FROM family_hub_posts EXCEPT SELECT id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at FROM jn08g_old_family_hub_posts) AND NOT EXISTS(SELECT id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at FROM jn08g_old_family_hub_posts EXCEPT SELECT id,family_id,author_user_id,body,visibility,created_at,updated_at,deleted_at FROM family_hub_posts)) THEN 1 ELSE 0 END;
CREATE TABLE hub_post_comments (  id TEXT PRIMARY KEY,  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,  post_id TEXT NOT NULL REFERENCES family_hub_posts(id) ON DELETE CASCADE,  author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),  created_at TEXT NOT NULL );
INSERT INTO hub_post_comments(id,family_id,post_id,author_user_id,body,created_at) SELECT id,family_id,post_id,author_user_id,body,created_at FROM jn08g_old_hub_post_comments;
INSERT INTO jn08g_guard(phase,ok) SELECT 'hub_post_comments-complete',CASE WHEN ((SELECT count(*) FROM hub_post_comments)=(SELECT count(*) FROM jn08g_old_hub_post_comments) AND NOT EXISTS(SELECT id,family_id,post_id,author_user_id,body,created_at FROM hub_post_comments EXCEPT SELECT id,family_id,post_id,author_user_id,body,created_at FROM jn08g_old_hub_post_comments) AND NOT EXISTS(SELECT id,family_id,post_id,author_user_id,body,created_at FROM jn08g_old_hub_post_comments EXCEPT SELECT id,family_id,post_id,author_user_id,body,created_at FROM hub_post_comments)) THEN 1 ELSE 0 END;
CREATE TABLE hub_post_reactions (  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,  post_id TEXT NOT NULL REFERENCES family_hub_posts(id) ON DELETE CASCADE,  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,  created_at TEXT NOT NULL,  PRIMARY KEY(family_id,post_id,user_id) );
INSERT INTO hub_post_reactions(family_id,post_id,user_id,created_at) SELECT family_id,post_id,user_id,created_at FROM jn08g_old_hub_post_reactions;
INSERT INTO jn08g_guard(phase,ok) SELECT 'hub_post_reactions-complete',CASE WHEN ((SELECT count(*) FROM hub_post_reactions)=(SELECT count(*) FROM jn08g_old_hub_post_reactions) AND NOT EXISTS(SELECT family_id,post_id,user_id,created_at FROM hub_post_reactions EXCEPT SELECT family_id,post_id,user_id,created_at FROM jn08g_old_hub_post_reactions) AND NOT EXISTS(SELECT family_id,post_id,user_id,created_at FROM jn08g_old_hub_post_reactions EXCEPT SELECT family_id,post_id,user_id,created_at FROM hub_post_reactions)) THEN 1 ELSE 0 END;
DROP TABLE jn08g_old_hub_post_comments;
DROP TABLE jn08g_old_hub_post_reactions;
DROP TABLE jn08g_old_family_hub_posts;
CREATE INDEX idx_family_hub_posts_author ON family_hub_posts(     family_id, author_user_id, created_at DESC );
CREATE INDEX idx_family_hub_posts_feed ON family_hub_posts(     family_id, deleted_at, created_at DESC );
CREATE INDEX idx_hub_post_comments ON hub_post_comments(family_id,post_id,created_at,id);
CREATE TRIGGER recovery_lock_family_hub_posts_delete BEFORE DELETE ON family_hub_posts WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND source_family_id = OLD.family_id ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_family_hub_posts_insert BEFORE INSERT ON family_hub_posts WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND source_family_id = NEW.family_id ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_family_hub_posts_update BEFORE UPDATE ON family_hub_posts WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND (         source_family_id = OLD.family_id         OR source_family_id = NEW.family_id     ) ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_comments_delete BEFORE DELETE ON hub_post_comments WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND source_family_id = OLD.family_id ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_comments_insert BEFORE INSERT ON hub_post_comments WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND source_family_id = NEW.family_id ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_comments_update BEFORE UPDATE ON hub_post_comments WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND (         source_family_id = OLD.family_id         OR source_family_id = NEW.family_id     ) ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_reactions_delete BEFORE DELETE ON hub_post_reactions WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND source_family_id = OLD.family_id ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_reactions_insert BEFORE INSERT ON hub_post_reactions WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND source_family_id = NEW.family_id ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;
CREATE TRIGGER recovery_lock_hub_post_reactions_update BEFORE UPDATE ON hub_post_reactions WHEN EXISTS (     SELECT 1 FROM family_recovery_jobs     WHERE state IN ('pending','verifying','verified')     AND (         source_family_id = OLD.family_id         OR source_family_id = NEW.family_id     ) ) BEGIN     SELECT RAISE(ABORT,'Family recovery is in progress'); END;

-- Versioned V2 canonical metadata. No backfill; all records start empty.

  CREATE TABLE photo_v2_batches (
   id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id),
   user_id TEXT NOT NULL REFERENCES users(id),request_id TEXT NOT NULL,
   manifest_hash TEXT NOT NULL, destination TEXT NOT NULL CHECK(destination IN ('memory','living')),
   album_id TEXT REFERENCES family_memory_albums(id), post_id TEXT UNIQUE REFERENCES family_hub_posts(id) DEFERRABLE INITIALLY DEFERRED,
   audience TEXT NOT NULL CHECK(audience IN ('family','guests')),
   drive_account_id TEXT REFERENCES family_drive_accounts(id), archive_folder_id TEXT NOT NULL,
   private_folder_id TEXT NOT NULL, photo_count INTEGER NOT NULL CHECK(photo_count BETWEEN 1 AND 9),
   created_at TEXT NOT NULL,
   UNIQUE(family_id,user_id,request_id), UNIQUE(id,family_id),
   CHECK(archive_folder_id<>private_folder_id),
   CHECK((destination='memory' AND album_id IS NOT NULL AND post_id IS NULL AND audience='family')
     OR (destination='living' AND album_id IS NULL AND post_id IS NOT NULL))
  );
  CREATE TABLE photo_v2_photos (
   id TEXT PRIMARY KEY,batch_id TEXT NOT NULL,family_id TEXT NOT NULL,
   position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),caption TEXT NOT NULL CHECK(length(caption)<=300),
   archive_ref TEXT NOT NULL UNIQUE,archive_sha256 TEXT NOT NULL,archive_bytes INTEGER NOT NULL CHECK(archive_bytes BETWEEN 1 AND 2000000),
   private_ref TEXT UNIQUE,private_sha256 TEXT,
   viewer_ref TEXT NOT NULL UNIQUE,viewer_sha256 TEXT NOT NULL,viewer_mime TEXT NOT NULL,
   thumbnail_ref TEXT NOT NULL UNIQUE,thumbnail_sha256 TEXT NOT NULL,thumbnail_mime TEXT NOT NULL,
   FOREIGN KEY(batch_id,family_id) REFERENCES photo_v2_batches(id,family_id),
   UNIQUE(batch_id,position),UNIQUE(family_id,archive_sha256),
   CHECK((private_ref IS NULL)=(private_sha256 IS NULL))
  );
  CREATE INDEX photo_v2_album ON photo_v2_batches(family_id,album_id,created_at);
 

  CREATE TABLE photo_v2_album_refs (
   family_id TEXT NOT NULL REFERENCES families(id),album_id TEXT NOT NULL REFERENCES family_memory_albums(id),
   photo_id TEXT NOT NULL REFERENCES photo_v2_photos(id),added_by TEXT NOT NULL REFERENCES users(id),
   album_folder_id TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(family_id,album_id,photo_id)
  );
  CREATE INDEX photo_v2_album_refs_photo ON photo_v2_album_refs(photo_id);
  CREATE TRIGGER photo_v2_photo_post_guard BEFORE INSERT ON family_hub_posts
  WHEN NEW.photo_batch_id IS NOT NULL AND NOT EXISTS(
   SELECT 1 FROM photo_v2_batches b WHERE b.id=NEW.photo_batch_id AND b.post_id=NEW.id
    AND b.family_id=NEW.family_id AND b.user_id=NEW.author_user_id AND b.destination='living'
    AND b.photo_count=(SELECT count(*) FROM photo_v2_photos p WHERE p.batch_id=b.id AND p.family_id=b.family_id))
  BEGIN SELECT RAISE(ABORT,'v2 post requires complete canonical photo batch'); END;
  CREATE TRIGGER photo_v2_post_binding_guard BEFORE UPDATE OF photo_batch_id,id,family_id,author_user_id ON family_hub_posts
  WHEN NEW.photo_batch_id IS NOT OLD.photo_batch_id OR (OLD.photo_batch_id IS NOT NULL AND
    (NEW.id IS NOT OLD.id OR NEW.family_id IS NOT OLD.family_id OR NEW.author_user_id IS NOT OLD.author_user_id))
  BEGIN SELECT RAISE(ABORT,'v2 post binding immutable'); END;
  CREATE TRIGGER photo_v2_ref_insert_guard BEFORE INSERT ON photo_v2_album_refs
  WHEN NOT EXISTS(SELECT 1 FROM photo_v2_photos p JOIN photo_v2_batches b ON b.id=p.batch_id AND b.family_id=p.family_id
   JOIN family_hub_posts h ON h.id=b.post_id AND h.family_id=b.family_id AND h.deleted_at IS NULL
   JOIN family_memory_albums a ON a.id=NEW.album_id AND a.family_id=NEW.family_id
   WHERE p.id=NEW.photo_id AND p.family_id=NEW.family_id AND b.destination='living' AND a.deletion_state='active'
    AND a.drive_account_id IS b.drive_account_id AND a.drive_folder_id=NEW.album_folder_id)
  BEGIN SELECT RAISE(ABORT,'v2 album reference scope mismatch'); END;
  -- Fail closed until lifecycle reconciliation is implemented; soft-delete post permitted.
  CREATE TRIGGER photo_v2_physical_no_delete BEFORE DELETE ON photo_v2_photos BEGIN SELECT RAISE(ABORT,'v2 lifecycle reconciliation required'); END;
  CREATE TRIGGER photo_v2_physical_no_update BEFORE UPDATE ON photo_v2_photos BEGIN SELECT RAISE(ABORT,'v2 canonical photo immutable'); END;
  CREATE TRIGGER photo_v2_batch_no_update BEFORE UPDATE ON photo_v2_batches BEGIN SELECT RAISE(ABORT,'v2 canonical batch immutable'); END;
  CREATE TRIGGER photo_v2_ref_no_update BEFORE UPDATE ON photo_v2_album_refs BEGIN SELECT RAISE(ABORT,'v2 album reference immutable'); END;
  CREATE TRIGGER photo_v2_ref_no_delete BEFORE DELETE ON photo_v2_album_refs BEGIN SELECT RAISE(ABORT,'v2 lifecycle reconciliation required'); END;
  CREATE TRIGGER photo_v2_album_no_remap BEFORE UPDATE ON family_memory_albums
  WHEN (NEW.drive_folder_id IS NOT OLD.drive_folder_id OR NEW.drive_account_id IS NOT OLD.drive_account_id OR NEW.family_id IS NOT OLD.family_id OR NEW.id IS NOT OLD.id OR NEW.deletion_state IS NOT OLD.deletion_state)
   AND (EXISTS(SELECT 1 FROM photo_v2_album_refs r WHERE r.album_id=OLD.id AND r.family_id=OLD.family_id)
    OR EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.album_id=OLD.id AND b.family_id=OLD.family_id))
  BEGIN SELECT RAISE(ABORT,'v2 album lifecycle reconciliation required'); END;
 
-- JN-V8-008C2-04AB.3: LOCAL SQLITE FIXTURE / SCHEMA DRAFT ONLY.
-- Not a deployment migration. Do not apply to production D1 without approval.
-- Deliberately does not replace or copy the existing single-account staging table.
CREATE TABLE hub_device_folders (
 family_id TEXT NOT NULL,
 drive_account_id TEXT,
 root_folder_id TEXT NOT NULL,
 folder_id TEXT NOT NULL UNIQUE CHECK(folder_id<>root_folder_id),
 state TEXT NOT NULL CHECK(state IN ('allocated','ready'))
);
-- SQLite UNIQUE treats NULLs as distinct: use separate partial unique indexes.
CREATE UNIQUE INDEX hub_device_folders_primary ON hub_device_folders(family_id)
 WHERE drive_account_id IS NULL;
CREATE UNIQUE INDEX hub_device_folders_secondary ON hub_device_folders(family_id,drive_account_id)
 WHERE drive_account_id IS NOT NULL;
CREATE TRIGGER hub_device_folders_insert_guard BEFORE INSERT ON hub_device_folders
WHEN NEW.state<>'allocated'
 OR EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
 OR NOT (
  (NEW.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections d
   WHERE d.family_id=NEW.family_id AND d.root_folder_id=NEW.root_folder_id AND d.refresh_token_encrypted<>''))
  OR (NEW.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts d
   WHERE d.family_id=NEW.family_id AND d.id=NEW.drive_account_id AND d.root_folder_id=NEW.root_folder_id AND d.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid folder reservation'); END;
CREATE TRIGGER hub_device_folders_transition BEFORE UPDATE ON hub_device_folders
WHEN NEW.family_id IS NOT OLD.family_id OR NEW.drive_account_id IS NOT OLD.drive_account_id
 OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.folder_id IS NOT OLD.folder_id
 OR OLD.state<>'allocated' OR NEW.state<>'ready'
 OR EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=OLD.family_id OR target_family_id=OLD.family_id)
 OR NOT (
  (OLD.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections d
   WHERE d.family_id=OLD.family_id AND d.root_folder_id=OLD.root_folder_id AND d.refresh_token_encrypted<>''))
  OR (OLD.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts d
   WHERE d.family_id=OLD.family_id AND d.id=OLD.drive_account_id AND d.root_folder_id=OLD.root_folder_id AND d.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid folder transition'); END;
CREATE TRIGGER hub_device_folders_no_delete BEFORE DELETE ON hub_device_folders
BEGIN SELECT RAISE(ABORT,'Folder registry requires lifecycle reconciliation'); END;

-- 08E LOCAL REVIEW ONLY. Not a D1 migration. Do not apply remotely.
-- Registry records a pre-provisioned private directory, never an ACL claim.
CREATE TABLE photo_v2_private_folders (
 family_id TEXT NOT NULL REFERENCES families(id),
 drive_account_id TEXT,
 root_folder_id TEXT NOT NULL,
 folder_id TEXT NOT NULL UNIQUE CHECK(folder_id<>root_folder_id),
 state TEXT NOT NULL CHECK(state IN ('allocated','ready'))
);
CREATE UNIQUE INDEX photo_v2_private_primary ON photo_v2_private_folders(family_id) WHERE drive_account_id IS NULL;
CREATE UNIQUE INDEX photo_v2_private_secondary ON photo_v2_private_folders(family_id,drive_account_id) WHERE drive_account_id IS NOT NULL;
CREATE TRIGGER photo_v2_private_insert BEFORE INSERT ON photo_v2_private_folders
WHEN NEW.state<>'allocated'
 OR EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
 OR NOT (
  (NEW.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=NEW.family_id AND c.root_folder_id=NEW.root_folder_id AND c.refresh_token_encrypted<>''))
  OR (NEW.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=NEW.family_id AND c.id=NEW.drive_account_id AND c.root_folder_id=NEW.root_folder_id AND c.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid private folder reservation'); END;
CREATE TRIGGER photo_v2_private_ready BEFORE UPDATE ON photo_v2_private_folders
WHEN NEW.family_id IS NOT OLD.family_id OR NEW.drive_account_id IS NOT OLD.drive_account_id OR NEW.root_folder_id IS NOT OLD.root_folder_id OR NEW.folder_id IS NOT OLD.folder_id OR OLD.state<>'allocated' OR NEW.state<>'ready'
 OR EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=OLD.family_id OR target_family_id=OLD.family_id)
 OR NOT (
  (OLD.drive_account_id IS NULL AND EXISTS(SELECT 1 FROM family_drive_connections c WHERE c.family_id=OLD.family_id AND c.root_folder_id=OLD.root_folder_id AND c.refresh_token_encrypted<>''))
  OR (OLD.drive_account_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_drive_accounts c WHERE c.family_id=OLD.family_id AND c.id=OLD.drive_account_id AND c.root_folder_id=OLD.root_folder_id AND c.refresh_token_encrypted<>''))
 )
BEGIN SELECT RAISE(ABORT,'Invalid private folder transition'); END;
CREATE TRIGGER photo_v2_private_no_delete BEFORE DELETE ON photo_v2_private_folders
BEGIN SELECT RAISE(ABORT,'Private folder lifecycle reconciliation required'); END;


-- DB-side route, identity and recovery invariants; app session/ACL proofs
-- and cross-service publication fencing remain mandatory before activation.
CREATE TRIGGER photo_v2_batch_insert_guard BEFORE INSERT ON photo_v2_batches
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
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
CREATE TRIGGER photo_v2_batch_no_delete BEFORE DELETE ON photo_v2_batches
BEGIN SELECT RAISE(ABORT,'v2 lifecycle reconciliation required'); END;
CREATE TRIGGER photo_v2_post_no_delete BEFORE DELETE ON family_hub_posts WHEN OLD.photo_batch_id IS NOT NULL
BEGIN SELECT RAISE(ABORT,'v2 lifecycle reconciliation required'); END;
CREATE TRIGGER photo_v2_post_recovery BEFORE UPDATE ON family_hub_posts WHEN OLD.photo_batch_id IS NOT NULL AND EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=OLD.family_id OR target_family_id=OLD.family_id)
BEGIN SELECT RAISE(ABORT,'v2 recovery locked'); END;
CREATE TRIGGER photo_v2_photo_insert_guard BEFORE INSERT ON photo_v2_photos
WHEN NOT EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND NEW.position<b.photo_count
 AND NOT EXISTS(SELECT 1 FROM family_recovery_jobs j WHERE j.source_family_id=b.family_id OR j.target_family_id=b.family_id))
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
CREATE TRIGGER photo_v2_legacy_alias_insert BEFORE INSERT ON family_media
WHEN EXISTS(SELECT 1 FROM photo_v2_photos p WHERE p.family_id=NEW.family_id AND (p.archive_ref IN (NEW.drive_file_id,NEW.thumbnail_drive_file_id,NEW.viewer_drive_file_id) OR p.private_ref IN (NEW.drive_file_id,NEW.thumbnail_drive_file_id,NEW.viewer_drive_file_id)))
BEGIN SELECT RAISE(ABORT,'v2 canonical object already owned'); END;
CREATE TRIGGER photo_v2_legacy_alias_update BEFORE UPDATE OF family_id,drive_file_id,thumbnail_drive_file_id,viewer_drive_file_id ON family_media
WHEN EXISTS(SELECT 1 FROM photo_v2_photos p WHERE p.family_id=NEW.family_id AND (p.archive_ref IN (NEW.drive_file_id,NEW.thumbnail_drive_file_id,NEW.viewer_drive_file_id) OR p.private_ref IN (NEW.drive_file_id,NEW.thumbnail_drive_file_id,NEW.viewer_drive_file_id)))
BEGIN SELECT RAISE(ABORT,'v2 canonical object already owned'); END;
CREATE TRIGGER photo_v2_ref_recovery_guard BEFORE INSERT ON photo_v2_album_refs
WHEN EXISTS(SELECT 1 FROM family_recovery_jobs WHERE source_family_id=NEW.family_id OR target_family_id=NEW.family_id)
 OR NOT EXISTS(SELECT 1 FROM family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=NEW.family_id AND m.user_id=NEW.added_by AND m.status='active' AND m.role<>'guest' AND u.status='active')
BEGIN SELECT RAISE(ABORT,'v2 reference scope or recovery'); END;
-- Legacy recovery does not enumerate V2 media. Refuse new recovery work
-- for either side until a V2-aware lifecycle has been implemented.
CREATE TRIGGER photo_v2_recovery_insert_guard BEFORE INSERT ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id IN (NEW.source_family_id,NEW.target_family_id))
 OR EXISTS(SELECT 1 FROM photo_v2_private_folders p WHERE p.family_id IN (NEW.source_family_id,NEW.target_family_id))
 OR EXISTS(SELECT 1 FROM hub_device_folders p WHERE p.family_id IN (NEW.source_family_id,NEW.target_family_id))
BEGIN SELECT RAISE(ABORT,'v2 recovery reconciliation required'); END;
CREATE TRIGGER photo_v2_recovery_update_guard BEFORE UPDATE ON family_recovery_jobs
WHEN EXISTS(SELECT 1 FROM photo_v2_batches b WHERE b.family_id IN (OLD.source_family_id,OLD.target_family_id,NEW.source_family_id,NEW.target_family_id))
 OR EXISTS(SELECT 1 FROM photo_v2_private_folders p WHERE p.family_id IN (OLD.source_family_id,OLD.target_family_id,NEW.source_family_id,NEW.target_family_id))
 OR EXISTS(SELECT 1 FROM hub_device_folders p WHERE p.family_id IN (OLD.source_family_id,OLD.target_family_id,NEW.source_family_id,NEW.target_family_id))
BEGIN SELECT RAISE(ABORT,'v2 recovery reconciliation required'); END;
INSERT INTO jn08g_guard(phase,ok) SELECT 'foreign-keys-after',CASE WHEN (NOT EXISTS(SELECT 1 FROM pragma_foreign_key_check)) THEN 1 ELSE 0 END;
DROP TABLE jn08g_guard;
