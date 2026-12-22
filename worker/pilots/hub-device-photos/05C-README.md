# JN-V8-008C2 — 05C New Album Provisioning

Incremental local fixture implementation after 05B. **No production D1
migration, UI changes or Worker deployment.** The existing staging gate
remains unchanged. The schema file is draft/test-only.

- Internal opt-in: `runtime.sharedMedia === true`, `runtime.memoryRouting`
  and `runtime.newAlbumProvisioner`. The Worker composition
  `buildDeviceNewAlbumProvisioner` uses the existing exact-account target,
  budgeted Drive request and membership/permission dependencies.
- Prepare persists new-album intent and uploads photos to the pinned Living
  Room folder. At publish, allocate a server-generated album ID and Drive
  folder ID and persist them before external folder creation. The album folder
  is under the same pinned Drive root; original photo bytes stay in the
  Living Room folder and are referenced, not copied.
- Family/name reservation prevents a competing publish or legacy album
  create/rename from stealing that pending name. Concurrent retries may
  generate unused IDs but only the durable winning ID is created. The folder
  is marked ready only after exact account, family, album, batch, MIME,
  parent and Drive ID readback. 409/lost responses reconcile the same ID.
- The visible album row, shared photo references, post, audience, committed
  reservation and notification outbox are written in one atomic DB batch.
  A failed transaction leaves a ready folder for safe retry, not a visible
  empty album or partial post. Committed historical names do not permanently
  lock names if an album is later renamed.
- Ready folder missing, changed root, revoked permissions and recovery lock
  fail closed. No automatic physical cleanup or replacement is attempted.
  A pending abandoned reservation holds its name until lifecycle cleanup.
  Another batch prepared before that reservation may need a new selection if
  the name is claimed at publication. New/Existing/OFF flows are fixture-only.
- New and existing album readers refer to the same immutable physical photo
  ledger. They are not wired to the legacy Memories UI/routes. Album removal,
  Drive account removal, recovery/backfill and last-reference cleanup need
  further integration review. Do not apply the schema to remote D1 or enable
  production without approval and real Drive/DB UAT.
