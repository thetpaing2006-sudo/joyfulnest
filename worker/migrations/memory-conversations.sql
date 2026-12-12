CREATE TABLE IF NOT EXISTS memory_comments (
 id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 media_id TEXT NOT NULL, author_user_id TEXT NOT NULL REFERENCES users(id),
 parent_id TEXT REFERENCES memory_comments(id) ON DELETE CASCADE,
 body TEXT NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 2000), created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_memory_comments_media ON memory_comments(family_id,media_id,created_at,id);
CREATE TABLE IF NOT EXISTS memory_reactions (
 family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 media_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
 reaction TEXT NOT NULL CHECK(reaction IN ('heart')),
 created_at TEXT NOT NULL, PRIMARY KEY(family_id,media_id,user_id)
);
