# JN-V8-008C2 — 06B shared-media recovery & cleanup review

Incremental local contract after 06A and Geo-02D-R3. **No production migration,
scheduler registration, route, physical deletion, reference release, D1 write,
R2 operation, or cloud deployment.**

## Internal contract

- `deviceSharedRecoveryPage(db, job, {cursor, limit, clock})` requires an existing
  verified recovery job, exact source AND target families, live matching lease
  token and a job that has not switched. Checks the lease before and after page
  assembly. The page uses existing photo-ID keyset continuation, at most 10
  original photos. Page assembly reuses the earlier publication manifest and
  loads claims, intents, logical refs, album state, new folder mapping, and all
  three tombstone types in a bounded relationship query.
- Existing and new album targets remain pinned, OFF has no album. Legacy
  soft-deleted posts without a tombstone preserve deletion time but are not
  cleanup-review candidates. Unknown/unpublished/unsealed photos, missing or
  cross-family claims/references, ambiguous mappings, orphan tombstones, legacy
  physical aliases or destructive jobs block recovery instead of losing rows.
- `verifyDeviceSharedRecoveryPage(db, job, page, adapter, options)` compares
  the entire supplied page to a new canonical page, verifies each original
  byte stream through the existing pinned Drive identity + checksum adapter,
  rechecks the lease around I/O, and compares another canonical page after I/O.
  A successful result is an in-process verification only, not a durable
  recovery receipt and not a switch or deletion authorization. The manifest
  includes private metadata; never expose it to guest/browser endpoints.
- Every reference still present: retained. All visible refs removed with
  explicit tombstones: retention policy required or held until an explicitly
  provided cutoff. Older fully-tombstoned media can be marked
  `review_candidate` only after readback. **Every result sets
  `physicalCleanupAllowed:false`**. No implicit retention duration chosen.
  Claims, bytes, physical folder, album references and removal history remain.
  No negative reference count or absence of visible links means ORPHAN DELETE.
- Each page is verified under an active lease. Cross-page immutability and
  complete durable manifest/checkpoint/readback integration must be audited
  against the real recovery scheduler and historical data before production.
  Existing raw fixture tests simulate corrupted historical rows deliberately
  to ensure fail-closed checks. They do not modify production schema.

## Pending

Production scheduler integration, DB query/index audit (avoid repeated full
family scans), full recovery checkpoint/readback/restore & source retirement,
approved schema changes, legacy alias and mixed album lifecycle, explicit
retention/cleanup policy and safe idempotent deletion protocol, staging Drive
and R2 UAT, actual production deployment. No physical cleanup is claimed.
