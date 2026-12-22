# 08A.14 — atomic metadata publication experiment (local only)

Requires verified 08A13 (612/612). Uses a separately created ephemeral SQLite
database reconstructed from source, plus TWO local-only experiment tables.
No existing schema files changed; no D1 migration script generated, no real
DB/path accepted, no real Drive/R2 operation, no Worker/UI route enabled.

## Tested behavior
- Optional trusted local publication callback in the storage executor requires
  journal AND archive moderation. Only invoked after complete SHA-256 readback,
  durable staging seal and refreshed route/session/permission gate.
- Callback receives scoped verified fixture references, manifest and hashes,
  not bytes, source TIFF/EXIF or raw images. Existing stage-only route still
  returns published:false. Callback experiment returns a separate local receipt.
- One canonical row per physical archive; one batch per family/user/request.
  Stable published IDs on exact retry; changed manifest/route/post body rejected.
  Duplicate compressed archive across different batch is blocked, not copied as
  a second canonical row. Staged orphan cleanup is NOT implemented.
- Single local SQLite transaction writes batch, ordered photo rows, optional
  existing family_hub_posts row, explicit guest audience setting, and one
  existing event_outbox row. Any write failure rolls back all new metadata.
  No actual outbox dispatch, notification send, or real gallery UI hook.
- Transaction rechecks active session, exact role, primary membership, recovery,
  permission and existing album/account routing. Fixture readers isolate family,
  primary Memory audience, explicit guest posts, author state and deletion.
  Only photo ID, position and caption returned (no private pointers).
- Tests cover both destinations, multi-photo order, full-transaction rollback,
  retry, duplicate blocking, revoked session, missing proof, guest isolation.

## Schema decision for user review (NOT migration approval)

Recommend two logical v2 metadata structures (fixture names local_v2_batches
and local_v2_photos; production names not approved):
1. Batch/reservation: family/user/request, manifest hash, pinned Drive routing,
   destination/album/post, audience, photo count, state and durable fencing.
2. Canonical photo: stable ID, batch/family, position/caption, verified archive
   reference, checksum and size; optional restricted private supplement
   reference and integrity binding. Cache derivative references may be derived
   from stable ID/archive identity; reuse existing photo_r2_pilot_objects for
   cache bytes/TTL/capacity instead of adding a second accounting table.
   The fixture stores synthetic keys/digests for testing, NOT actual Drive IDs.

Reuse existing family_memory_albums, family_hub_posts, app_settings audience,
event_outbox/notifications and R2 cache ledger. Keep legacy family_media and
hub_device_photos unchanged. Do not register a v2 archive as another legacy
physical owner: old deletion/recovery/alias guards may otherwise conflict.
This approach needs version-aware gallery/feed reads, storage authorization,
canonical deletion/reference reconciliation and recovery integration. No raw
EXIF or image bytes in D1; include normalized captured-date/Geo metadata and
Smart Memory Election compatibility in the next schema review, not opaque
supplement data. This prototype does not implement Save-to-Memories from a
Living Room post, additional album links, new-album creation, source dedup or
physical orphan cleanup; these are explicit next integration requirements.

## Remaining gates / scope
- Local journal and publication DB are separate: stage first, verify again on
  retry, unique atomic metadata write. In production fencing/metadata commit
  must be coordinated in a durable transaction. In-flight external writes
  remain subject to actual provider conditional semantics.
- Actual provider references, private folder ACL/retention/deletion,
  R2 cache regeneration from Drive archive and capacity accounting remain
  unverified. No real D1 schema audit/migration or production AI.
- Existing family_hub_posts.body CHECK is length 1..5000, so photo-only blank
  body is blocked by this experiment. Preserve photo-only composer capability
  with an explicitly reviewed schema/attachment guard; do NOT insert dummy
  visible text or silently loosen non-photo post validation.
- The local readers are not existing production gallery/feed handlers.
  No Worker /publish endpoint is registered. All legacy upload/read routes and
  approved English/Myanmar UI unchanged. Next: approved metadata mapping,
  version-aware local Worker publication/reads, then actual provider and UI UAT.
