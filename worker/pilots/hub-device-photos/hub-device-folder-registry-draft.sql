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
