CREATE TABLE owner_review_staging_intents (
 request_id TEXT PRIMARY KEY,
 family_id TEXT NOT NULL,
 requester_user_id TEXT NOT NULL,
 archive_sha256 TEXT NOT NULL
  CHECK(length(archive_sha256)=64),
 archive_bytes INTEGER NOT NULL
  CHECK(archive_bytes BETWEEN 1 AND 8454286),
 identity_hash TEXT NOT NULL
  CHECK(length(identity_hash)=64),
 state TEXT NOT NULL DEFAULT 'writing'
  CHECK(state IN (
   'writing',
   'verified',
   'attached',
   'cleanup_pending',
   'cleaned'
  )),
 writer_token TEXT,
 writer_started_at TEXT,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL,
 CHECK(
  (writer_token IS NULL AND writer_started_at IS NULL)
  OR
  (writer_token IS NOT NULL AND writer_started_at IS NOT NULL)
 )
);

CREATE INDEX owner_review_staging_recovery_idx
 ON owner_review_staging_intents(state,updated_at);

CREATE TRIGGER owner_review_staging_identity_guard
BEFORE UPDATE ON owner_review_staging_intents
WHEN NEW.request_id IS NOT OLD.request_id
 OR NEW.family_id IS NOT OLD.family_id
 OR NEW.requester_user_id IS NOT OLD.requester_user_id
 OR NEW.archive_sha256 IS NOT OLD.archive_sha256
 OR NEW.archive_bytes IS NOT OLD.archive_bytes
 OR NEW.identity_hash IS NOT OLD.identity_hash
BEGIN
 SELECT RAISE(ABORT,'staging identity immutable');
END;


CREATE TRIGGER owner_review_staging_state_guard
BEFORE UPDATE OF state ON owner_review_staging_intents
WHEN NEW.state<>OLD.state AND NOT (
 (OLD.state='writing' AND NEW.state IN (
  'verified','cleanup_pending'
 ))
 OR
 (OLD.state='verified' AND NEW.state IN (
  'attached','cleanup_pending'
 ))
 OR
 (OLD.state='attached' AND NEW.state='cleanup_pending')
 OR
 (OLD.state='cleanup_pending' AND NEW.state='cleaned')
)
BEGIN
 SELECT RAISE(ABORT,'invalid staging state transition');
END;


CREATE TRIGGER owner_review_staging_active_writer_guard
BEFORE UPDATE OF state ON owner_review_staging_intents
WHEN NEW.state IN ('cleanup_pending','cleaned')
 AND NEW.writer_token IS NOT NULL
BEGIN
 SELECT RAISE(ABORT,'active staging writer');
END;
