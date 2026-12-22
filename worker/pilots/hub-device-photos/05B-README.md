# JN-V8-008C2 — 05B Shared Physical Media References

Local fixture implementation after 05A. **No SQL in this patch is a deployment
migration. Do not execute on remote D1.** Production and the current staging
gate, UI and localization remain unchanged.

- The canonical physical object already lives in the existing immutable
  `hub_device_photos` and `hub_device_drive_targets` ledger. The new claim row
  binds its exact compressed-byte SHA-256 to a family and pinned account. A
  unique (family, SHA-256) key prevents competing device reservations, even
  across account selection changes. The claim, batch, photos and intent commit
  in one transaction, before external upload. A mixed duplicate batch rolls back.
- `runtime.sharedMedia === true` is an internal opt-in requiring
  `runtime.memoryRouting`. The existing staging route does not enable it.
  A duplicate exact hash in a new request is rejected (409), not silently
  removed or uploaded again. Same-request recovery uses its original IDs.
  Different families remain isolated. No perceptual hashing, legacy album
  backfill, or cross-post reuse of an already claimed photo is implemented here.
  Unresolved/abandoned claims remain locked until verified lifecycle cleanup.
- Existing-album ON publication creates only `hub_device_album_refs` rows;
  the post uses its original photo rows. Both references share the same Drive
  file. Album links, post link, audience and outbox commit atomically in the
  local fixture. An existing account/folder mapping cannot change on retry.
  OFF publishes post-only. New-album ON is still blocked pending provisioning.
- Internal `listSharedAlbumPhotos` and `readSharedAlbumPhoto` use active
  membership, independent album audience rules, and verified original readback.
  Public responses omit storage identifiers. Post soft deletion does not revoke
  the album reference. Connected Family must be resolved to guest role upstream.
  Current production album list/read routes are NOT wired to these helpers.
- Physical claim deletion and album-reference removal/remapping are deliberately
  blocked in the draft until independent removal and cleanup are implemented.
  Legacy family_media/album deletion and recovery routes require explicit
  integration review before enabling the new mode. No physical delete occurs.

Next: safe new album provisioning and atomic ON publication for new albums;
independent logical removal/last-reference lifecycle; legacy gallery and
frontend integration; reviewed migration/backfill and real Drive/D1 UAT.
