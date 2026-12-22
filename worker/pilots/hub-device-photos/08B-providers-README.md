# JN-V8-008C.2 — 08B Provider Integration Candidate

Base: Mac 08A.14 622/622 PASS. Package regression 640/640 PASS (Node 24.24.0 locally).
Actual Drive v3 HTTP and Cloudflare R2 binding implementations, exercised against
offline HTTP/R2 doubles, reconstructed source SQLite, and a disposable SQLite
journal. No external request, real credentials, remote DB, Git push, CI,
production configuration change, or new public endpoint.

## Integration
- Exact family/account resolver uses existing connections/accounts and cached
  OAuth token helper; trusted selectFolders and decryptSecret hooks required.
  Memory uses the album's pinned account/folder, including SQL NULL primary.
  No active account fallback, implicit folder creation, or sharing operation.
- Pre-existing root, archive and private supplement folder checked as same-owner
  My Drive folders; archive and private folder must be distinct direct children
  of the verified root. Living Room uses existing registered folder tags.
  Private folder requires appProperties joyfulnestPurpose=photo-v2-private,
  familyId, and driveAccountKey=primary or account:<id>; ACL permits exactly
  one owner with no additional permission pages. Private ACL rechecked before
  private create; private file readback also checks not shared and same owner.
  No original filenames or EXIF are put in appProperties.
- Drive uses budgetedDriveFetch, a request-local capacity snapshot using
  existing storage reserves, generated file IDs, journal pin BEFORE POST,
  multipart create, exact metadata and independent bounded SHA-256 readback.
  A lost create response or 409 is resolved by the same reserved ID, never a
  replacement file. No provider deletion/overwrite or blind write replay.
- R2 uses existing PHOTOS binding, atomic If-None-Match:* conditional create,
  existing photo_r2_pilot_objects capacity/TTL and monthly operation budget.
  Pending row is reserved before the put and promoted only after verified
  bytes. Ambiguous failures retain the reservation. Only viewer and thumbnail
  enter R2. Existing recovery cache key format is preserved.
- Provider mode passes verified Drive ID and R2 keys to 08A.14 local publication.
  Canonical fixture photo ID is v2-<SHA256(family/user/request/position)>.
  This ID equals the cache ledger media_id. Publication retry checks reference
  identity and retains legacy 08A.14 behavior when providerReferences is OFF.
  No real D1 metadata tables created. No legacy aliases.
- Existing stage-only Worker fixture, legacy UI/EN/MM and photo/video paths
  remain untouched; all new factories default disabled. Compose new scoped
  adapters for each upload attempt, NOT a globally shared provider session.

## Tests
18 additional tests: disabled gate; primary and secondary exact routing;
provider references + ledger; WebP/JPEG; lost Drive/R2 responses and restart;
ACL and late ACL change; Drive capacity; corrupt/expired objects; archived
family; revocation; journal fencing; exact OAuth and quota snapshot; forbidden
read; missing sealed object; R2 operation budget; 409/null conditional result.
All use fake credentials in local isolated fixtures; no provider access.

## Held for subsequent phases
- No production registration. Existing local context is intentionally
  conservative but repeated D1 queries per asset are NOT a remote query plan.
  Use durable fencing and request-scoped permission proof before rollout.
- Actual Drive folder registration/provisioning, private folder ownership and
  retention/deletion, live OAuth scopes, live R2 conditional semantics and
  provider error handling require isolated live UAT with explicit approval.
  User/Drive owner can change ACLs independently of the Worker; check/recheck
  cannot guarantee no in-flight ACL race. Review encryption at rest for the
  private supplement before live uploads (no encryption format changed here).
- SQLite provider allocations are a local experiment; use a dedicated new
  journal file with providerAllocations:true, not a remote/shared D1 DB.
  Durable Cloudflare reservation and atomic metadata fence still pending.
- Cache expiry/deletion can race an in-flight external put; lease plus
  conditional create prevents overwrites, not external side effects after
  expiry. Need real fenced cleanup and orphan reconciliation. Cache misses
  after seal fail closed; regeneration from Drive, not thumbnail-as-viewer,
  belongs to version-aware reads and lifecycle rollout.
- Duplicate different requests are blocked at local publication; pre-stage
  dedup and orphan reclamation still open. Existing legacy cache ledger is
  reused, but v2 Drive references/supplements must be included in recovery,
  delete, move, backup and archive jobs before enabling.
- Photo-only posts, gallery reads, Save to Memories links, current UI bridge,
  D1 migration review, actual HEIC Mac/iPhone and production UAT remain open.
  No productionReady claim.
