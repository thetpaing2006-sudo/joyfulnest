-- Run the following read-only preflight first; investigate any rows, never delete them automatically.
-- SELECT user_id, COUNT(*) FROM family_members WHERE role <> 'guest' AND status IN ('active','suspended') GROUP BY user_id HAVING COUNT(*) > 1;
-- This additive index refuses conflicting data, preserving all existing records.
CREATE UNIQUE INDEX IF NOT EXISTS idx_family_members_one_primary
ON family_members(user_id) WHERE role <> 'guest' AND status IN ('active','suspended');
