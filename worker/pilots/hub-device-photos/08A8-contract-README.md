# 08A.8 / 08A.9 / 08A.10 — versioned transport contract, local only
Verified base 08A6-local 567/567. This is a new local adapter/contract,
NOT live Memory or Living Room integration. No route registration,
Worker deployment, D1, R2, Google Drive requests, schema or UI changes.

Frontend buildPhotoTransportV2 produces a versioned local envelope from a
completed local candidate, not an HTTP upload. Default audience family.
Memory requires existing album id; Living Room has no album routing in
this initial contract. Explicit guest audience is Living Room only and
requires verified server permission. No source digest or family/Drive
account claims from client.

Server planPhotoTransportV2 is disabled by default and requires a
server-owned resolveContext adapter returning actual active primary
membership, matching user/family/role and write restriction/unlocked
state; validates existing Memory album scope and explicit guest sharing.
The real DB-backed context resolver is not implemented or trusted here.
Revalidates archive JPEG normalized size/orientation, rejects trailing
archive bytes, verifies supplemental v2 hashes against archive; original
source is absent, so cannot prove source identity or full EXIF retention.
Always review-only/productionReady:false. Rejects cache data with EXIF,
unknown/malformed container, mismatching dimensions, or noncanonical
metadata; optional JPEG fallback disabled by default. Experimental
bounded limits: 32MiB batch, archive <=2MB, viewer/thumbnail <=600/80KB.
Server-computed archive hash detects exact repeated archive in the
same batch only; not cross-session or original-file deduplication.

Drive plan contains archive and private supplement; cache plan contains
viewer/thumbnail only. No sidecar read endpoint or guest exposure.
Receipt excludes raw hashes, private bytes, sidecar paths/size. Both
plans remain internal. No actual storage key/account selection or upload.

Local in-memory ledger models request identity binding to manifest hash,
per-asset SHA-256 readback, idempotent reservation, scope rejection and
seal only after all expected readbacks plus explicit local write gate.
It is a test fixture, not durable state or a real publication mechanism.
Production auth, account pinning, storage lifecycle/recovery/retry,
readback adapter, atomic DB publication, deletion, moderation, quotas,
existing/new album routing, UI route wiring and real HEIC/visual UAT
all remain pending. Existing WebP-only Worker route unchanged.
Cross-root validator imports require Worker bundler audit before linking.

Targeted 6/6 and consolidated 573/573 locally. No browser/remote UAT.
