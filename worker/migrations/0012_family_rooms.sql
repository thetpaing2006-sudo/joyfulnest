-- Additive; apply only after review to the existing database.
CREATE TABLE IF NOT EXISTS family_calendar_events (
 id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id), created_by TEXT NOT NULL REFERENCES users(id),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200), type TEXT NOT NULL,
 event_date TEXT NOT NULL, time TEXT, end_time TEXT, timezone TEXT NOT NULL,
 visibility TEXT NOT NULL CHECK(visibility IN ('family','private')),
 location TEXT, notes TEXT, participant_ids TEXT NOT NULL DEFAULT '[]',
 linked_album_id TEXT, linked_room TEXT, recurrence_rule TEXT, reminder_at TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_calendar_family_dates ON family_calendar_events(family_id,event_date,deleted_at);
CREATE TABLE IF NOT EXISTS family_room_items (
 id TEXT PRIMARY KEY, family_id TEXT NOT NULL REFERENCES families(id), created_by TEXT NOT NULL REFERENCES users(id),
 room TEXT NOT NULL CHECK(room IN ('kitchen','personal')), kind TEXT NOT NULL,
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200), detail TEXT, due_date TEXT,
 completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
 related_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_room_family_member ON family_room_items(family_id,room,created_by,deleted_at);
