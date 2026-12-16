-- Optimize album media counts and latest approved photo selection.
CREATE INDEX IF NOT EXISTS idx_media_album_summary
ON family_media (
    family_id,
    album_id,
    moderation_status,
    media_type,
    created_at DESC,
    id DESC
);
