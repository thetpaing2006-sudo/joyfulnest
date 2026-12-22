# JN-V8-008C2-07A — Shared-stage Worker bridge

Local implementation and SQLite/network-fixture verification only, building on
the 06B recovery manifest. No D1 migration, backfill, remote configuration,
production deployment, or recovery-job execution is included.

## Scope
- Wire the existing gated real Worker device router to the 05A–06B shared
  media runtime: OFF, existing album, new album, and independent logical removal.
- Gallery GET `/api/family/hub/device/album?albumId=...&offset=...`
  (50 rows/page, bounded offset) and GET
  `/api/family/hub/device/album-media?albumId=...&photoId=...`.
  Both authenticate the active family and album audience, check published
  references and committed new-album identity, and return no storage credentials.
- Drive remains primary. Album and post reference the same verified object
  in the staging folder; no extra physical copy, no R2 policy change.
- Existing staging account is explicitly pinned. Dynamic family Drive
  selection/rollover is not enabled for this stage.
- Existing primary-family default and guest checks remain in place.
- The approved UI, localization, old Memories gallery and normal live upload
  route are unchanged. These stage endpoints are not yet the integrated UI.
- Legacy family recovery remains blocked by the stage recovery guards.
  The 06B manifest/review is still a separate local API; no scheduler,
  physical deletion, or automated recovery is enabled.

## Fail-closed gates (not activation instructions)
The prior stage pilot gate (exact origin, allowed family, configured staging
folder/account and explicit apex opt-in) remains mandatory. Shared stage also
requires both `HUB_DEVICE_SHARED_MEDIA_PILOT=true` and
`HUB_DEVICE_SHARED_SCHEMA_READY=true`. Neither variable is set by this patch.
If either is explicitly configured without both true, the capability is false
and routes return 503 rather than silently falling back. If both are absent,
the old staging protocol is retained; the additional draft SQL prevents it
from uploading unclaimed rows after the shared schema is installed.
The runtime checks required table/trigger names and blocks families with old
unclaimed batches. This structural check is not a substitute for reviewing
actual SQL definitions, indexes and data in the real database. No backfill
or migration is implied by readiness.
For rollback, disable the whole staging pilot; do not remove integrity guards
or reinterpret shared records as legacy uploads.

## Isolated test fixture only
On a fresh SQLite test fixture with the existing audit base tables, the stage
entrypoint test loads:
1. `staging-schema.sql`
2. `hub-device-memory-intent-draft.sql`
3. `hub-device-shared-media-draft.sql`
4. `hub-device-new-album-draft.sql`
5. `hub-device-deletion-draft.sql`
6. `hub-device-shared-stage-draft.sql` (new)

Do not execute these drafts against remote D1. A separately reviewed migration
and explicit user approval are still required.

Run `node --test worker/src/hub-device-stage.test.mjs` from the repository
root. Tests use the actual Worker fetch entrypoint, authenticated fixture
sessions, real in-memory SQLite, and mocked Drive/OAuth/AI network responses.
The new test verifies schema/flag gates, old batch rejection, existing and
new album routing, OFF, duplicate prevention, guest restrictions, independent
logical removal, unchanged physical objects, and downgrade prevention.
This is not a physical-device or live Drive UAT.
