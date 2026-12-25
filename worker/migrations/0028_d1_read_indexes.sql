-- Pass 1 / 1B D1 read optimization: purely additive composite indexes.
-- Does not alter any existing table, column, trigger, or schema-manifest-hashed index.

-- Covers family_media approved gallery sort (created_at DESC, id DESC) without temp sort.
CREATE INDEX IF NOT EXISTS idx_family_media_gallery_sort
  ON family_media(family_id, moderation_status, created_at DESC, id DESC);

-- Covers family-scoped app_settings range and IN (...) lookups.
CREATE INDEX IF NOT EXISTS idx_app_settings_family_scope_key
  ON app_settings(family_id, scope, key);

-- Covers batch_counts CTE GROUP BY on photo_v2_photos by (family_id, batch_id).
CREATE INDEX IF NOT EXISTS idx_photo_v2_photos_family_batch
  ON photo_v2_photos(family_id, batch_id);

-- Eliminates automatic partial covering indexes / scans in Photo V2 list query.
CREATE INDEX IF NOT EXISTS idx_family_memory_albums_fam_del
  ON family_memory_albums(family_id, deletion_state, drive_account_id);

CREATE INDEX IF NOT EXISTS idx_photo_v2_private_folders_fam_folder
  ON photo_v2_private_folders(family_id, folder_id, state);

CREATE INDEX IF NOT EXISTS idx_hub_device_folders_fam_folder
  ON hub_device_folders(family_id, folder_id, state);
