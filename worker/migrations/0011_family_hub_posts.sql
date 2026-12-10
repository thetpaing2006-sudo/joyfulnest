-- Private, family-scoped text posts for the Family Hub.
CREATE TABLE IF NOT EXISTS family_hub_posts (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 5000),
  visibility TEXT NOT NULL DEFAULT 'family' CHECK (visibility = 'family'),
  created_at TEXT NOT NULL,
  updated_at TEXT,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_family_hub_posts_feed
  ON family_hub_posts(family_id, deleted_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_family_hub_posts_author
  ON family_hub_posts(family_id, author_user_id, created_at DESC);
