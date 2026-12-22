# JN-V8-008H.7.3 — Local Photo V2 Geo receipt bridge

Owner baseline: 785/785 full local PASS; Geo legacy targeted 19/19 PASS.
Family Early Access: feature freeze, local-first, Photo V2 OFF.
This document does not replace the owner's Deferred Work Register (DEF-001–008).

## Local candidate
- Geo Engine, Geo D1 cache and legacy metadata/Geoapify compatibility unchanged.
- Explicit local provider-fixture registration with synthetic geoFetcher only.
  Existing env configuration alone does not install the bridge.
- Only after guarded publication and Durable Journal confirmation/release:
  read exact committed batch and photo rows scoped to session and primary
  membership, exact account/folder registry, audience, post or album.
  Recheck canonical archive size/hash before extracting GPS. Never read or
  transmit the private supplement, raw TIFF, images or user/family identifiers.
- Reuse existing bounded EXIF parser and Geo Client. Only 3-decimal coordinates
  sent to configured Joyfulnest Geo service; valid lookup result and dataset
  version required. No Geoapify fallback; service-owned D1 cache remains.
- Reuse existing Memory Intelligence, family place lookup and global storage
  geoEnabled opt-ins. No location for guest-shared batches, guest actors,
  revoked/foreign sessions, recovery locks, malformed or missing GPS.
- Coalesce identical rounded points within a batch (at most 9). Optional
  provider lookup deadline defaults to 1.8s total; missing/failed/timeout
  lookups do not change committed publication success. Exact retries omit
  enrichment to avoid repeated requests. Recheck setting and access after
  lookup; receipt-only label, never returned in gallery/media responses.
  Pre/post checks are observations, not a cross-service atomic revocation lock.
- Optional browser client receipt field is validated and projected to
  photoId, placeName, source. There is no new visual component.

## Outstanding decision (do not forget)
H7.3 local receipt bridge does not implement persistent photo location.
Approved 0022 photo_v2_photos has no location field; its canonical rows are
immutable. No unapproved app_settings metadata namespace or change to 0022.
Persistent scoped place labels, editing/hiding, display in Memory/Living Room,
backup/recovery handling and existing-history backfill need a separately reviewed
storage/authorization contract (and possibly a new migration), before that
feature is described as complete. Do not silently mark this as cancelled.
Keep as H7 follow-up in the release checklist; user may decide whether it is
an Early Access requirement or a later feature. No real Geo connectivity
or production activation is established by the local tests.

Next: owner full local regression, controlled actual Geo routing verification
(never real family GPS in a diagnostic), then other Early Access release gates.
