-- Additive migration for the dedicated Family Whiteboard feature.
-- Stores quick shared family notes, reminders, and to-dos separately from Living Room posts.
CREATE TABLE IF NOT EXISTS family_whiteboard_items (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL DEFAULT 'note' CHECK(kind IN ('note','reminder','todo')),
  body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 280),
  color TEXT NOT NULL DEFAULT 'cream' CHECK(color IN ('cream','sage','amber','sky','rose')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
  completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
  due_date TEXT,
  due_time TEXT,
  linked_event_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_whiteboard_family_active
  ON family_whiteboard_items(family_id, deleted_at, pinned, created_at);
