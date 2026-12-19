-- JN-V8-004C2B. Fixture only. Not a D1 deployment migration.
CREATE TABLE hub_device_drive_targets (
 batch_id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 drive_account_id TEXT,
 root_folder_id TEXT NOT NULL,
 folder_id TEXT NOT NULL CHECK(folder_id<>root_folder_id),
 FOREIGN KEY(batch_id,family_id) REFERENCES hub_device_batches(id,family_id)
);
CREATE TRIGGER hub_device_target_no_change BEFORE UPDATE ON hub_device_drive_targets
BEGIN SELECT RAISE(ABORT,'immutable Drive target'); END;
CREATE TRIGGER hub_device_target_no_delete BEFORE DELETE ON hub_device_drive_targets
BEGIN SELECT RAISE(ABORT,'Drive target requires lifecycle cleanup'); END;
CREATE TRIGGER hub_device_target_insert_guard BEFORE INSERT ON hub_device_drive_targets
WHEN NOT EXISTS(SELECT 1 FROM hub_device_batches b WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND b.state='reserved' AND b.drive_account_id IS NEW.drive_account_id)
BEGIN SELECT RAISE(ABORT,'invalid Drive target'); END;
