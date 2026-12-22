# JN-V8-008C.2 — 08C local Gallery, Photo-only Posts & Save to Memories

Base: Mac 08B 640/640 PASS (source archive independently rerun).
Candidate: 657/657 same regression group (17 added tests).
Scope: actual Worker entrypoint via its explicit local fixture registration,
SQLite reconstructed source schema, 08B API-shaped Drive/R2 providers with
offline doubles, and a fixture-only browser transport client. Not a migration,
not a public API installation, not a replacement of approved UI.

## 08C.1 Gallery reads
- New fixture /post and /album list routes return public photo IDs, captions,
  position and version only. 50-row bounded album paging, original publication
  chronology, existing legacy read routes remain unchanged. A v2 result is
  NOT a family_media row. A combined legacy/v2 UI is a separate 08D task.
- /media binds each photo to requested album/post, family, current session,
  primary or expressly shared guest access. Both preview and full viewer are
  distinct, exact validated cache keys. No raw archive or private supplement
  routes, signed/provider URLs, or EXIF exposure. R2 read budget is reused;
  validate ready, unexpired ledger, key, MIME, byte length and SHA-256.
  Recheck access and cache proof after asynchronous read. Response is private,
  no-store + same-origin + nosniff. Expired/missing/corrupt or quota-denied
  cache returns unavailable (no thumbnail-as-viewer, no unfiltered Drive
  fallback). Regeneration, CDN policy and TTL refresh remain open.
- Explicit guest sharing can be revoked. Connected family is guest, no
  primary-only album access. Sessions and membership checked before reads.

## 08C.2 Photo-only post schema rehearsal and publication
- In the disposable source reconstruction only, change text body lower bound
  to 0, add nullable unique photo_batch_id; require either nonempty text
  or the linked canonical photo batch. Checked-in SQL migrations unchanged.
- Linked post insert must verify same family/author/post and complete batch,
  with deferrable batch-to-post FK allowing atomic metadata creation in the
  correct order. Guard against direct blank text, fake links or remapping.
  No dummy text. Ordinary text posts maintain legacy behavior.
- Existing 08B storage executor still verifies all assets, journal seal,
  moderation and route immediately before trusted publication. Post/album/
  photo metadata and one outbox receipt atomic. Exact retry stable; changed
  published body/manifest rejected. No actual notifications dispatched.
- Stage codec remains strict. New fixture-only multipart publication contains
  bounded postBody separately, validated for destination; private fields
  never returned. Existing stage route remains stage-only.

## 08C.3 Save to Memories
- Only active primary member with memoryUpload permission; source must be a
  visible, nondeleted same-family post. Existing active target album must
  have the same pinned account (NULL primary or matching secondary). No
  automatic new album, cross-account copy, folder move or fallback.
- Add logical canonical photo reference with family/album/photo composite
  key, pinned album folder, actor and timestamp; idempotent retry. No new
  family_media aliases, archive duplication or R2 writes/read. One local
  outbox row only when new references added. All-or-none transaction.
- A saved album link remains readable after source post soft deletion.
  Block canonical delete/mutation and referenced album remap/deletion before
  complete lifecycle reconciliation. No physical deletion/recovery worker
  changes. This is fail-closed rehearsal, not production deletion behavior.

## 08D interface preparation
- Default-off fixture browser client validates explicit .test origin, API
  receipts, session identity before and after await, bounded MIME/bytes;
  publish/list/media/save methods and cancellation. No page/DOM registration,
  no change to approved HTML/CSS/EN-MM and no change to legacy composer.
- Existing pipeline produces JPEG-only candidate inputs; actual HEIC, source
  dedup, orientation, video and UI integration remain to implement/test.
- Real Worker fixture handler reachable ONLY via trusted JS registration on
  exact env and exact reserved .test origin. Existing env flags alone cannot
  enable. All tests use fake providers and isolated SQLite; no network.

## Required before online pre-launch deployment
1. Finish 08D actual Living Room and Memory UI integration (queue, caption,
   privacy selector, album selection, progress, cancel/retry and fullscreen).
2. Review D1 migration preserving data, FKs/indices, photo-only invariants,
   canonical album/post/media ownership, legacy coexistence, real backup,
   recovery/deletion/archive/cleanup and durable publication fence. Review
   original-source dedup, private EXIF encryption, cache regeneration.
3. Obtain explicit remote D1 migration approval and verify schema readback.
4. Isolated live Drive/R2 provider UAT and Mac/iPhone orientation/HEIC; CDN
   cache revocation and video playback/Range testing. No unverified deploy.
5. Local regeneration and migration rehearsal do NOT prove production
   readiness. All existing production feature flags and routes untouched.

Rollback: provided application script checks before/after SHA-256 and stores
only touched originals. No git stash, commit, push, Actions, database or
provider operation. Test on the Mac checkpoint before proceeding.
