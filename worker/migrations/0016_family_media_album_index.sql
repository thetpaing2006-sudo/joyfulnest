-- Album-scoped approved media counts and ordered gallery reads.
CREATE INDEX IF NOT EXISTS idx_family_media_album_gallery
  ON family_media(family_id, album_id, moderation_status, created_at DESC, id DESC);
