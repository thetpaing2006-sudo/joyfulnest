# 08A.11 local durable session + multipart boundary

Requires 08A10 (584 passing tests). Adds a Node-only SQLite fixture journal,
an optional journal adapter in the local executor, and a shared multipart codec.
No Worker route changes, existing database migrations, UI changes, network
requests, or production flag changes. Tests create private temporary files and
remove them. Node 26.13.1 verified.

## Recovery contract

- Journal durably binds family/user/request to manifest SHA-256, hashed Drive
  routing, expected asset count, seal state and expiring claim token.
- Every staging attempt runs the existing planner and rechecks live resolver
  authority. Each attempt reads/hashes every object; there is no persisted
  unverifiable readback count. Existing bytes are never overwritten.
- Claim acquisition uses a SQLite write transaction; stale claims cannot refresh,
  seal, or release a newer claim. A process-exit test verifies lease takeover.
- The original in-memory path remains the default. Explicit journal injection
  is necessary; the journal itself defaults disabled.
- Local receipt is staging only, never publication. There is no method to publish.
- Private supplement stays in the restricted Drive route, never in R2 or journal.
- The multipart codec bounds body size (32 MiB assets plus 64 KiB framing),
  enforces exact declared parts, ignores original filenames, rejects caller
  authority fields, and hands off to independent server-side byte validation.
  No actual URL or fetch is included in the codec. Real Request/FormData
  roundtrips for both destinations are tested fully offline.

## Integration audit (source only; production schema NOT inspected)

Existing Memory: app.js uploadAlbumMedia -> JN726Compress ->
createDriveUploadSession / finalizeDriveUpload or uploadMemoryViaWorker.
Existing API /api/memories/upload-sessions and /api/memories/upload in
worker/src/index.js. Migration 0007 already defines memory_upload_sessions;
finalization locks and family_media references already exist. Reuse compatible
session/album scope and existing notification/moderation/duplicate handling;
do not replace the legacy video flow. Current finalizer knows thumbnail and
viewerImage but not a private supplement or v2 four-role manifest.
Existing Living Room: assets/js/v8/hub-device-ui.mjs -> createHubPhotoQueue ->
/api/family/hub/device/prepare and /publish, gated by hub-device-runtime.mjs and
schema readiness manifest. hub-device-photo-policy.mjs still admits WebP only
with 1280px/250000 byte maximum. Do NOT send v2 JPEG/archive or fallback
assets to these existing endpoints. Separate explicit version negotiation is
needed; prior UI, gallery and audience behavior remain unchanged.

Next integration gates:
1. Verify existing metadata tables/columns/indices and readiness schema offline;
   produce minimal compatibility plan before any real D1 migration.
2. Map the verified server routing context to existing family/album/account
   resolver plus restricted supplement folder, and select actual storage adapter
   semantics. Drive create is not proven atomic by this fixture.
3. Wire version-specific prepare/finalize boundary and durable session store;
   integrate exact authorized metadata publication and R2 cache expiry/fallback.
   Gate rollout OFF by default and keep video/legacy photo compatibility.
4. Hook existing composer/Memory UI only after the route contract, preserve
   English/Myanmar copy and UI. Test end-to-end physical iPhone and Mac.

## Limitations

A restart requires caller to resupply the identical validated envelope.
No persistent media spool or background upload process. SQLite is a local test
implementation, not Cloudflare D1 or Durable Objects. Lease fencing blocks
stale local state transitions, not already in-flight external side effects;
actual provider conditional writes, clock/fence behavior, crash recovery,
orphan cleanup, durable publication/ACL and metadata schema remain unverified.
The SQLite path is for a dedicated private disposable fixture directory only.
JPEG fallback remains opt-in; original physical HEIF/opaque EXIF and visual UAT
still pending. No D1 queries, production storage operations or deploy performed.
