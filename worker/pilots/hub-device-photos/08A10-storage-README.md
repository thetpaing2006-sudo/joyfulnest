# 08A.10 local storage lifecycle contract

Requires the 08A8 transport patch. This pilot is NOT a Worker route and has
no built-in network/storage adapters, database calls or production activation.

* Build and validate transport server-side; reject unverified identity, family,
  album, guest audience, routing, or recovery lock before staging.
* Server resolver must verify active primary membership and Drive account/folder
  ownership. The private supplement folder must be access-restricted and distinct
  from the archive folder. Never share the supplement with cache or guests.
* Pin the Drive route per family/user/request; stage archive and optional private
  supplement before display cache; stage viewer and thumbnail as separate objects.
* Require atomic put-if-absent, explicit not-found, and independent exact SHA-256
  readback. On retry re-read existing objects; never replace a corrupt object.
* Re-check authorization/routing before operations and final seal. Local receipt
  contains counts/state only, not Drive IDs, paths, private EXIF or raw hashes.
* JPEG cache fallback remains explicitly opt-in; no existing Worker policy change.
* A seal means verified fixture staging, not publication or metadata commit.

Limitations: the reservation ledger, pin map and concurrent execution guard are
in-memory only. Mock adapter properties do not prove Google Drive atomic-create,
R2 authorization, durable deduplication, restart recovery, or transactional
publication. Resolver flags are a contract, not real ACL checks. Revocation may
race external writes; durable generation/fencing and publish-time checks are
required. No object deletion, orphan cleanup, real upload route, schema migration,
or deployment is implemented. Source-byte provenance, HEIF physical-device
validation, visual UAT and metadata-supplement retention policy remain open.
