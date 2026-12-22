# 08A.13 — real Worker entrypoint, isolated local stage-only integration

Requires 08A12 (604/604). No migrations, provider network operations,
production configuration changes or UI changes.

The normal Worker fetch entrypoint recognizes a versioned fixture namespace:
`/api/family/photo-v2/stage`. It remains unavailable (404) unless an explicit
trusted local JavaScript harness registers the exact env object in a module
WeakMap, with dedicated mock Drive/cache, durable local journal, folder proof,
moderation callback and pinned family. An environment flag or HTTP request
cannot perform registration. Even a registered fixture accepts only
`https://photo-v2.fixture.test`, exact path, same Origin, POST and no query.
Production host, preview host, any lookalike domain and /publish are denied.
Do not add real provider callbacks or production registration from this pilot.

Real existing getSession() authenticates the cookie against the reconstructed
source database. Family and role are checked again in the local resolver; each
storage gate requires that the current session still exists and is unexpired,
plus primary membership, permissions, account, album and recovery guard.
The existing activity-recording behavior runs on the local fixture DB only.
The decoded multipart is independently validated by the v2 planner; raw
archive is supplied to a required injected moderation callback before any
asset writes. Private supplement/cache bytes never enter moderation.
A missing, failed, uncertain, or rejected moderation decision blocks staging.
An approved moderation decision in this test is synthetic, not actual AI UAT.

Memory and Living Room both exercise real Worker Request/Response, cookie,
actual source SQL, binary multipart, versioned validation, private Drive
routing, metadata-clean cache candidates, independent readback, journal seal,
and retry across journal reopening. Public receipt contains only stage/count
and explicit false production/publication flags.

## What has NOT been integrated
- No real Drive/R2 provider adapters, AI moderation, durable Cloudflare session,
  final metadata commit, event dispatch, gallery retrieval, or UI hook.
- The fixture verifies family metadata and receives mock folder ACL proof;
  cannot certify real Drive ACLs. Journal lease cannot fence in-flight external
  side effects. Moderation is repeated per retry locally; production should
  bind a durable verdict to the archive hash/policy version.
- The route stages only. It does not create family_media, hub_device_posts,
  R2 capacity ledger records, upload sessions, notifications or outbox events.
  Existing old upload/read routes remain unchanged.
- 08A12 demonstrated source schema compatibility gaps. Need explicit decision
  on the v2 canonical metadata mapping and private supplement pointer/retention,
  plus durable publication and existing R2 cache capacity/expiry integration.
  Do not apply a D1 migration or enable a production flag until approved.
- Context checks use local SQL; real quota optimization needs durable fencing
  and request-scoped proof rather than repeated remote calls.

## Tests
Eight new real-entrypoint tests: both destinations; default deny/host and
publish gate; cookie/guest/foreign/CSRF/expired session; recovery and invalid
wire; moderation; revoked session after moderation; R2 retry and durable
reopening; explicit guest audience still staging-only. No network calls.
