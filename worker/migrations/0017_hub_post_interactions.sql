CREATE TABLE IF NOT EXISTS hub_post_comments (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 post_id TEXT NOT NULL REFERENCES family_hub_posts(id) ON DELETE CASCADE,
 author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hub_post_comments ON hub_post_comments(family_id,post_id,created_at,id);
CREATE TABLE IF NOT EXISTS hub_post_reactions (
 family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 post_id TEXT NOT NULL REFERENCES family_hub_posts(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL,
 PRIMARY KEY(family_id,post_id,user_id)
);
