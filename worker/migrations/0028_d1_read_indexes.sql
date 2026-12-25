-- Pass 1 D1 read optimization: purely additive composite indexes.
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
