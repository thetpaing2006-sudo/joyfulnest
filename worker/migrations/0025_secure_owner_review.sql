-- Secure Owner Review (local rehearsal only; do not apply remotely in this handoff).
-- Raw media, EXIF, provider paths and private supplements are intentionally absent.
CREATE TABLE IF NOT EXISTS owner_review_requests (
  request_id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  requester_user_id TEXT NOT NULL REFERENCES users(id),
  destination TEXT NOT NULL CHECK(destination IN ('photo-v2','living-room')),
  staged_batch_id TEXT NOT NULL,
  staged_photo_id TEXT,
  position INTEGER CHECK(position IS NULL OR position BETWEEN 0 AND 9999),
  archive_sha256 TEXT NOT NULL CHECK(length(archive_sha256)=64 AND archive_sha256 NOT GLOB '*[^0-9a-f]*'),
  archive_bytes INTEGER NOT NULL CHECK(archive_bytes>0 AND archive_bytes<=8454286),
  mime_type TEXT NOT NULL CHECK(length(mime_type) BETWEEN 1 AND 120),
  policy_version TEXT NOT NULL CHECK(length(policy_version) BETWEEN 1 AND 80),
  moderation_reason TEXT NOT NULL CHECK(length(moderation_reason) BETWEEN 1 AND 512),
  route_hash TEXT NOT NULL CHECK(length(route_hash) BETWEEN 1 AND 512),
  manifest_hash TEXT NOT NULL CHECK(length(manifest_hash) BETWEEN 1 AND 512),
  payload_hash TEXT NOT NULL CHECK(length(payload_hash) BETWEEN 1 AND 512),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','expired','cleaned')),
  decision_id TEXT,
  decision_hash TEXT,
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  cleaned_at TEXT,
  cleanup_receipt_hash TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  CHECK((decision_id IS NULL)=(decision_hash IS NULL)),
  CHECK((decided_by IS NULL)=(decided_at IS NULL)),
  CHECK(status IN ('pending','expired') OR decided_by IS NOT NULL OR status='cleaned')
);
CREATE INDEX IF NOT EXISTS idx_owner_review_family_status
  ON owner_review_requests(family_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_owner_review_expiry
  ON owner_review_requests(status,expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_review_active_identity
  ON owner_review_requests(family_id,destination,staged_batch_id,COALESCE(staged_photo_id,''),archive_sha256)
  WHERE status IN ('pending','approved');
CREATE UNIQUE INDEX IF NOT EXISTS idx_owner_review_decision
  ON owner_review_requests(request_id,decision_id)
  WHERE decision_id IS NOT NULL;

-- Decisions are immutable. Cleanup may only move a rejected/expired request to
-- cleaned and may not change its media identity or verdict.
CREATE TRIGGER IF NOT EXISTS owner_review_identity_immutable
BEFORE UPDATE OF family_id,requester_user_id,destination,staged_batch_id,staged_photo_id,position,archive_sha256,archive_bytes,mime_type,policy_version,moderation_reason,route_hash,manifest_hash,payload_hash,decision_id,decision_hash,decided_by,decided_at
ON owner_review_requests
WHEN OLD.decision_id IS NOT NULL
BEGIN SELECT RAISE(ABORT,'owner review identity or decision is immutable'); END;
CREATE TRIGGER IF NOT EXISTS owner_review_decision_guard
BEFORE UPDATE OF status ON owner_review_requests
WHEN (OLD.status IN ('approved','cleaned') AND NEW.status<>OLD.status)
  OR (OLD.status='pending' AND NEW.status NOT IN ('approved','rejected','expired','cleaned'))
  OR (OLD.status='expired' AND NEW.status<>'cleaned')
  OR (OLD.status='rejected' AND NEW.status<>'cleaned')
BEGIN SELECT RAISE(ABORT,'invalid owner review transition'); END;
CREATE TRIGGER IF NOT EXISTS owner_review_cleanup_guard
BEFORE UPDATE OF cleaned_at,cleanup_receipt_hash ON owner_review_requests
WHEN NEW.cleaned_at IS NOT NULL AND (OLD.status NOT IN ('rejected','expired') OR OLD.cleaned_at IS NOT NULL OR NEW.cleanup_receipt_hash IS NULL)
BEGIN SELECT RAISE(ABORT,'owner review cleanup not ready'); END;
