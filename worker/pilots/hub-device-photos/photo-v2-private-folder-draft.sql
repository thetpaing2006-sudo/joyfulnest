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
