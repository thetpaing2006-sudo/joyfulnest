-- 07A LOCAL-ONLY STAGING SCHEMA DRAFT. NOT A MIGRATION.
-- Load ONLY after staging-schema + 05A + 05B + 05C + 06A on fresh isolated
-- SQLite fixture. Prevent downgrade from shared ledger to old stage protocol.
CREATE TRIGGER hub_device_shared_stage_intent_required BEFORE INSERT ON hub_device_photos
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_memory_intents i JOIN hub_device_batches b ON b.id=i.batch_id AND b.family_id=i.family_id
 WHERE i.batch_id=NEW.batch_id AND i.family_id=NEW.family_id AND i.drive_account_id IS b.drive_account_id)
BEGIN SELECT RAISE(ABORT,'Shared stage requires album intent'); END;
CREATE TRIGGER hub_device_shared_stage_claim_required BEFORE UPDATE OF state ON hub_device_photos
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_media_claims c JOIN hub_device_batches b ON b.id=c.batch_id AND b.family_id=c.family_id
 WHERE c.photo_id=OLD.id AND c.batch_id=OLD.batch_id AND c.family_id=OLD.family_id AND c.sha256=OLD.sha256 AND c.drive_account_id IS b.drive_account_id)
BEGIN SELECT RAISE(ABORT,'Shared stage requires physical claim'); END;
CREATE TRIGGER hub_device_shared_stage_publish_required BEFORE INSERT ON hub_device_posts
WHEN NOT EXISTS(
 SELECT 1 FROM hub_device_batches b JOIN hub_device_memory_intents i ON i.batch_id=b.id AND i.family_id=b.family_id AND i.drive_account_id IS b.drive_account_id
 WHERE b.id=NEW.batch_id AND b.family_id=NEW.family_id AND
 (SELECT COUNT(*) FROM hub_device_photos p JOIN hub_device_media_claims c ON c.photo_id=p.id AND c.batch_id=p.batch_id AND c.family_id=p.family_id AND c.sha256=p.sha256 AND c.drive_account_id IS b.drive_account_id
 WHERE p.batch_id=b.id AND p.family_id=b.family_id AND p.state='verified')=b.photo_count)
BEGIN SELECT RAISE(ABORT,'Shared stage requires complete claims and intent'); END;
