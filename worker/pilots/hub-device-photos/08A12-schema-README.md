# 08A.12 — source schema readiness and actual membership/routing compatibility

Local candidate only; requires 08A11 (596/596). No schema file changed, no
remote D1 read/write, no migration applied to any existing database. The test
reconstructs the checked-in SQL in a fresh ephemeral :memory: SQLite database
(base, 20 numbered main migrations, 8 named main migrations, 13 email/recovery
migrations and 6 shared-stage drafts = 48 files). This is not evidence of the
currently deployed D1 schema or production migration order. Runtime-created
schema and any manual production amendments require a separate read-only audit.

## Corrections implemented and verified
- Match family_members CHECK: owner, family_admin, parent, child; reject guest,
  unknown/legacy adult/admin aliases for the v2 contract.
- Original primary account is SQL NULL; secondary account is a verified ID.
  Undefined, unknown and foreign account references are not accepted.
- A read-only local context adapter checks active user, exact membership/role,
  one active-or-suspended primary, restrictions, either-side recovery lock,
  active existing album, pinned account/folder, connected account root and
  injected folder proof. Connected Family guest never gains write authority.
- Private folder proof must be distinct from archive/root and access-restricted.
  Actual Drive ancestry/permission verification is still an injected obligation.
- Guest sharing is explicitly authorized, false by default.
- Existing planner/storage executor is tested with context resolved from the
  reconstructed source schema, not a synthetic role-only resolver.
- 07B exact shared-stage schema fingerprint matches the reconstructed schema.
  Existing 07B manifest and schema definitions are unchanged.

## Reuse / gaps (not an approved migration)
| Existing source | Reuse | Remaining integration gap |
|---|---|---|
| family_media | canonical legacy media, album, archive pointer, caption/date, moderation | v2 private supplement reference and policy; don't expose private pointer in gallery |
| family_memory_albums / family_drive_accounts / family_drive_connections | pinned account and folder | verify private folder ownership/ACL on selected account, no fallback to another account |
| memory_upload_sessions | legacy resumable sessions, family/user/album scope and expiration | v2 manifest/route binding and durable fencing not present in source 0007 |
| photo_r2_pilot_objects | existing cache accounting/TTL/expiry metadata | legacy save/read assumes existing Drive-backed source; integrity-bound cache regeneration and auth for v2 need implementation |
| hub_device_batches / hub_device_photos | legacy 07A reservation and one-file physical claim | 2.25 MB batch, 250 KB/photo, 1280 px bounds conflict with 2560px v2 archive and four roles |
| hub_device_media_claims / hub_device_album_refs | legacy shared logical references, family-scoped dedup | no duplicate canonical alias; new v2 publication path must preserve removal/recovery guards |
| primary-family index / recovery jobs | existing scope and recovery rules | reuse while keeping existing legacy flows operational |

Recommended design decision for review: keep the old hub photo schema untouched.
Choose one versioned canonical v2 metadata mapping (not dual physical owners),
reuse existing Memory media rows and applicable logical references after
compatibility review, and reuse existing R2 cache capacity/expiry ledger.
Persist only a bounded private pointer/integrity binding and reservation
metadata; avoid storing raw EXIF or image bytes in D1. No SQL migration
generated or authorized by this patch. Do not register the same Drive object
as both legacy hub claim and v2 family_media alias without reviewing 06A guards.
The current source does not establish safe garbage collection or supplement
retention; those remain publication/deletion gates.

## Next work
Implement actual versioned local Worker entrypoint with authenticated request,
real permission resolver and mocked provider adapters; then verify publication
and reads with the existing routes and approved UI in a full local fixture.
A separate explicitly approved schema decision is required before production
metadata persistence. No real folder, OAuth, Drive or R2 operation is performed.

D1 budget: the local resolver uses one membership/album/permissions/recovery
query, one account lookup, and injected folder/share proof. These are fixture
queries, not a proposal to repeat remote D1/Drive calls on every byte or asset.
Use request-scoped proof and durable generation/lock checks in the production
design; don't weaken existing recovery/authorization gates to save quota.
