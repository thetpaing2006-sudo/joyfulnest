-- Additive family-local identity foundation. No cross-family merge.
CREATE TABLE IF NOT EXISTS family_persons (
 id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
 user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
 display_name TEXT NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 120),
 birth_date TEXT, gender TEXT, biography TEXT, photo_ref TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(family_id,id), UNIQUE(family_id,user_id)
);
CREATE TABLE IF NOT EXISTS family_relationships (
 family_id TEXT NOT NULL,
 person_id TEXT NOT NULL,
 related_person_id TEXT NOT NULL,
 relation TEXT NOT NULL CHECK(relation IN ('parent','child','spouse','sibling','grandparent','grandchild','aunt_uncle','niece_nephew','cousin','in_law','other')),
 CHECK(person_id<>related_person_id),
 PRIMARY KEY(family_id,person_id,related_person_id),
 FOREIGN KEY(family_id,person_id) REFERENCES family_persons(family_id,id) ON DELETE CASCADE,
 FOREIGN KEY(family_id,related_person_id) REFERENCES family_persons(family_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS family_relationship_labels (
 family_id TEXT NOT NULL,
 viewer_person_id TEXT NOT NULL,
 target_person_id TEXT NOT NULL,
 label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 80),
 PRIMARY KEY(family_id,viewer_person_id,target_person_id),
 FOREIGN KEY(family_id,viewer_person_id) REFERENCES family_persons(family_id,id) ON DELETE CASCADE,
 FOREIGN KEY(family_id,target_person_id) REFERENCES family_persons(family_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS family_guest_permissions (
 family_id TEXT NOT NULL,
 user_id TEXT NOT NULL,
 permission TEXT NOT NULL CHECK(permission IN ('living_room_read','living_room_comment','living_room_post','memories_read','memories_react','memories_comment','memories_upload','memories_share','calendar_read','calendar_participate','tasks_assigned','kitchen_read','kitchen_request','notifications')),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 PRIMARY KEY(family_id,user_id,permission),
 FOREIGN KEY(family_id,user_id) REFERENCES family_members(family_id,user_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS account_profiles (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 full_name TEXT NOT NULL, birth_date TEXT NOT NULL, gender TEXT NOT NULL,
 preferred_language TEXT NOT NULL CHECK(preferred_language IN ('my','en')),
 updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS family_profile_claims (
 invitation_id TEXT PRIMARY KEY REFERENCES invitations(id) ON DELETE CASCADE,
 family_id TEXT NOT NULL,
 person_id TEXT NOT NULL,
 FOREIGN KEY(family_id,person_id) REFERENCES family_persons(family_id,id) ON DELETE CASCADE
);
-- Backfill existing active/invited memberships without modifying independent profiles.
INSERT OR IGNORE INTO family_persons(id,family_id,user_id,display_name,created_at,updated_at)
SELECT 'member:'||fm.id,fm.family_id,fm.user_id,u.display_name,fm.created_at,fm.created_at
FROM family_members fm JOIN users u ON u.id=fm.user_id WHERE fm.status IN ('active','invited','suspended');
