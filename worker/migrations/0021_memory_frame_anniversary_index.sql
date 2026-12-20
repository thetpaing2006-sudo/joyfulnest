-- Additive index for the opt-in Memory Election V2 anniversary lookup.
-- No data rewrite, deletion or permissions change. Apply only after review.
CREATE INDEX IF NOT EXISTS idx_memory_frame_anniversary
ON family_media(family_id, substr(photo_date,6,5), photo_date DESC, id DESC)
WHERE moderation_status='approved' AND media_type='image' AND album_id IS NOT NULL AND photo_date IS NOT NULL;
