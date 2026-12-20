# V8-007 — Smart Memory Election V2 / local candidate
Production baseline: c110786d733844ef96845474ff021ff03ead4af4 (PR #244).
No GitHub push, deployment, remote query or migration applied.

## Selection contract
- Shared Family Memory Albums only: same authenticated family, active album, approved image. Exclude videos, pending/blocked/deleting records, unfiled photos, foreign family, cross-family album mismatch and any private-room catalog. Guest is rejected by the existing Home route before any frame lookup.
- Deterministic daily election; prioritize actual photo-date anniversary (album moment date only if photo date unknown), actual shared linked birthday/anniversary/milestone, recent uploads/capture dates, meaningful metadata and rediscovery. Select up to 6 by default, up to 8 for a sufficiently diverse special day, fewer if fewer eligible candidates.
- Prefer no more than two per album/event proxy, seven-day cooldown for ordinary rediscovery (genuine anniversary/occasion can override), then relax diversity/cooldown only for sparse pools. Alternate albums within equal priority where possible. Daily hash and stable tie-break; client hourly opening offset. This is an album-as-event proxy, not inferred photo events/face analysis.
- Bounded candidate pool: indexed photo-date anniversary (48), recent (48), up to ten deterministic album samples with indexed time-anchor probes (8 each direction). One daily state row per family, eight daily history entries with IDs/reasons only. No media copies, AI, location lookup or cloud media fetch during election. Same-day state read + approved/photo/album revalidation; if revoked/removed, re-elect and preserve remaining valid choices. Existing native featured selection remains available as fallback.
- Additive migration 0021 adds partial expression index. Explicit indexed query fails closed to legacy when missing. Review/measure D1 query plan and approve migration before release; no production DB action yet. Actual D1 billed rows read have not been measured; album/occasion enumeration still depends on family size.
- Desktop pilot only (jnv8=2, min 1200px). V2 title, date, caption and contributor follow the decoded photo, not pending slide. Native Open album routes only to the shown photo's authorized album. Existing responsive/guest/native Home retained. Targeted revalidation on memory invalidation/day change via same authenticated Home route.
- Profile avatar crop clipped in inner circle; outer ring and presence dot unchanged. Footer is actual uploader avatar/name or empty, never album count. Source of avatar is the matching current family member ID; contributor name is returned only for active family membership in V2.
- Existing Google Drive / R2 / media paths and permissions unchanged. One new family-scoped election history key in existing app_settings. No private records copied or altered.

## User-approved Family/Private Room boundary
Family album photos are shared among non-guest family members. Private Room is a separate future work package: Diary, Private Album, Private Notes/Tasks, other personal records. Never put private album media in the shared gallery catalog. Store with owner_user_id + family_id and enforce owner-only access on every Worker query, download, thumbnail, search, export, notification, cache, and recovery; even the family owner/admin does not automatically get access. Shared-feed/election API must not query private catalogs. Guest never accesses private rooms.
For private media, a shared family Drive account would allow the account holder to bypass portal ACL through Drive itself. Use independently authorized per-member storage or a separately encrypted store with an explicitly approved key/recovery strategy. Do not assume ordinary folder names or hiding UI are security boundaries. Existing personal tasks/notes ACL stays in place. Private diary/albums/storage design and recovery are pending, not implemented by this V2 batch. Google Photos Quick Import remains a separate future source, not storage backend.

## Release gate
1. Complete Node regression and local SQLite query/authorization tests.
2. Owner offline Mac browser fixture, actual active avatar crop and multi-album slideshow.
3. Review production D1 index and quota impact; request approval before migration.
4. Consolidate with remaining confirmed bugs (one PR/push after UAT). No live data changes in local development.

Owner MacBook UAT: PASS as reported in conversation on 2026-12-20, including V2 per-photo title, credit and album routing, right rail, original motion, all prior Home components, theme/language/responsive restoration, private-event filtering and guest isolation. Node regression 419/419 PASS. Candidate is still local only; do not treat browser fixture PASS as approval for a remote D1 migration or production deployment. Next: review index 0021 and D1 cost, seek explicit migration approval, then one consolidated PR/CI release.

## Post-integration backlog

- JN-BUG-007-01: Monitor repeated election for empty eligible pools.
  Preserve same-day discovery of newly eligible uploads.
- JN-BUG-007-02: Optimize active album metadata reads as archive size grows.
- JN-BUG-007-03: Review legacy Home query cost while preserving fallback.
- Migration 0021 manually applied to production D1 and verified.
  Reconcile migration tracking before future bulk migration operations.
