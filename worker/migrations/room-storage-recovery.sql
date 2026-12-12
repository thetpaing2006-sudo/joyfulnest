-- Restore missing room storage using the current family-rooms API contract.
CREATE TABLE IF NOT EXISTS family_calendar_events (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 created_by TEXT NOT NULL REFERENCES users(id),
 title TEXT NOT NULL,
 type TEXT NOT NULL CHECK(type IN ('family','birthday','appointment','school','work','travel','meal','bill','task','milestone','anniversary')),
 event_date TEXT NOT NULL,
 time TEXT,
 end_time TEXT,
 timezone TEXT NOT NULL,
 visibility TEXT NOT NULL DEFAULT 'family' CHECK(visibility IN ('family','private')),
 location TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 participant_ids TEXT NOT NULL DEFAULT '[]',
 linked_album_id TEXT,
 linked_room TEXT,
 recurrence_rule TEXT,
 reminder_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_calendar_family_date ON family_calendar_events(family_id,deleted_at,event_date,time);
CREATE TABLE IF NOT EXISTS family_room_items (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 created_by TEXT NOT NULL REFERENCES users(id),
 room TEXT NOT NULL CHECK(room IN ('kitchen','personal')),
 kind TEXT NOT NULL,
 title TEXT NOT NULL,
 detail TEXT NOT NULL DEFAULT '',
 due_date TEXT,
 completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0,1)),
 related_id TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 deleted_at TEXT,
 CHECK((room='kitchen' AND kind IN ('meal','recipe','grocery')) OR (room='personal' AND kind IN ('task','note','goal','reminder')))
);
CREATE INDEX IF NOT EXISTS idx_room_items_family ON family_room_items(family_id,room,deleted_at,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_items_personal ON family_room_items(family_id,room,created_by,deleted_at,created_at DESC);
