# JN-V8-008C2 — 06A Independent Post / Album Removal

Local fixture implementation after 05C. **No production SQL migration or
deployment.** The current staging gate and legacy Worker delete routes are
unchanged. The 05B fixture now includes an empty reference-removal table;
its insert guard is replaced only by loading the 06A fixture draft.

- Opt-in local router: `runtime.sharedMedia === true` and
  `runtime.sharedDeletion === true`. Three authenticated, same-origin DELETE
  endpoints: `/api/family/hub/device/remove-post?postId=...`,
  `/remove-album-photo?albumId=...&photoId=...`, and
  `/remove-album?albumId=...` under the same prefix. No body or Drive IDs.
- Post removal soft-deletes only the post, atomically cleans its comments,
  reactions, notifications and records the removal actor/time. Album refs and
  physical records remain. Legacy post soft deletion is compatible.
- Single album photo removal appends an immutable reference tombstone; the
  internal gallery reader excludes it and rechecks after original readback.
  It does not change the post, its photo order or the physical ledger.
- Full device-reference-only album removal records an immutable album
  tombstone and transitions the album to the existing deleting state without
  queuing legacy physical jobs. It does not affect any post bytes. Mixed
  legacy albums (native media, old shared refs or pending upload/delete jobs)
  fail closed until integration. Full physical album-row/folder cleanup is not
  performed. The album name remains reserved by its retained album row.
- Authorization uses active membership: guest/foreign access denied, author/
  contributor or owner/admin can remove a post/photo; album creator may remove
  the album only with no other active contributors, owner/admin may remove it.
  Recovery locks checked by services and SQL draft guards; hard deletion,
  resurrection, root/account remapping and legacy aliases/jobs blocked.
- Internal reference state reports retained / unreferenced / unresolved, never
  authorizes Drive trash or permanent deletion. If both visible references are
  gone, physical bytes, immutable claims, album refs and tombstones still exist.
  Unpublished or ambiguous metadata remains unresolved. Duplicate claims stay
  locked pending reconciliation. R2 has not been modified.

Next 06B: bounded recovery manifest for claims and removal tombstones,
last-reference reconciliation and verified cleanup policy. Production legacy
gallery/authorization/cache and native delete scheduler must be integrated and
audited before enabling this mode. Actual D1/Drive UAT and an approved migration
remain pending. No legacy mixed-album deletion implementation is claimed.
