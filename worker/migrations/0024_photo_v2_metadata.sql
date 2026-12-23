CREATE TABLE photo_v2_metadata (
 photo_id TEXT PRIMARY KEY NOT NULL REFERENCES photo_v2_photos(id) ON DELETE RESTRICT,
 family_id TEXT NOT NULL,
 archive_sha256 TEXT NOT NULL CHECK(length(archive_sha256)=64 AND archive_sha256 NOT GLOB '*[^0-9a-f]*'),
 captured_at TEXT CHECK(length(captured_at)<=40),
 capture_offset TEXT CHECK(length(capture_offset)<=6),
 camera_make TEXT CHECK(length(camera_make)<=120),
 camera_model TEXT CHECK(length(camera_model)<=120),
 iso INTEGER CHECK(iso BETWEEN 1 AND 10000000),
 place_name TEXT CHECK(length(place_name) BETWEEN 1 AND 250),
 place_source TEXT CHECK(place_source IN ('automatic','manual')),
 location_hidden INTEGER NOT NULL DEFAULT 0 CHECK(location_hidden IN (0,1)),
 geo_dataset_version TEXT CHECK(length(geo_dataset_version)<=32),
 metadata_status TEXT NOT NULL DEFAULT 'pending' CHECK(metadata_status IN ('pending','extracted','unavailable')),
 updated_at TEXT NOT NULL,
 CHECK((place_name IS NULL)=(place_source IS NULL))
);
CREATE INDEX idx_photo_v2_metadata_family ON photo_v2_metadata(family_id,photo_id);
CREATE TRIGGER photo_v2_metadata_insert_guard BEFORE INSERT ON photo_v2_metadata
WHEN NOT EXISTS(SELECT 1 FROM photo_v2_photos p WHERE p.id=NEW.photo_id AND p.family_id=NEW.family_id AND p.archive_sha256=NEW.archive_sha256)
 OR EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=NEW.family_id)
BEGIN SELECT RAISE(ABORT,'metadata scope or recovery'); END;
CREATE TRIGGER photo_v2_metadata_update_guard BEFORE UPDATE ON photo_v2_metadata
WHEN NEW.photo_id IS NOT OLD.photo_id OR NEW.family_id IS NOT OLD.family_id OR NEW.archive_sha256 IS NOT OLD.archive_sha256
 OR EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=OLD.family_id)
BEGIN SELECT RAISE(ABORT,'metadata identity or recovery'); END;
CREATE TRIGGER photo_v2_metadata_delete_guard BEFORE DELETE ON photo_v2_metadata
WHEN EXISTS(SELECT 1 FROM photo_v2_recovery_locks WHERE family_id=OLD.family_id)
BEGIN SELECT RAISE(ABORT,'metadata recovery locked'); END;
