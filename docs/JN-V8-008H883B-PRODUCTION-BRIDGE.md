# JN-V8-008H.8.8.3B — Production bridge candidate (LOCAL ONLY)
Baseline: owner's 08H883A source package; production Worker 807 restored; migration 0022 already applied and verified. No production changes performed for this candidate.

## Candidate scope
- Exact production origin https://joyfulnest.life. Existing .test fixture stays isolated and unchanged.
- Default OFF: PHOTO_V2_EARLY_ACCESS=false, PHOTO_V2_WRITES_ENABLED=false, PHOTO_V2_FAMILY_ID empty. All three settings must be reviewed together. Writes never run merely because a binding exists. No stage or provisioning route.
- Authenticated active primary-family membership only (owner, family_admin, parent, child); one configured family; Connected Family / Invited Guest access denied. Guest audience publication denied. Existing DB-backed current session, recovery, member-permission, registry, album pin and Drive ACL checks retained. Schema manifest must match exactly.
- Canonical publication and save use existing transaction and journal fence. No fallback to legacy writes on ambiguous V2 result. GET gallery/media reuse existing canonical scope, byte integrity, cache budget and retained-cache renewal; reads may update retention/budget bookkeeping. No new archive or publication when write switch is off.
- Moderation checks a separate metadata-free copy of the canonical JPEG; private EXIF/supplement and archive bytes are not sent to the moderator. Unsupported or ambiguous JPEGs fail closed. No relaxing the existing moderation decision.
- Geo uses existing opted-in receipt and configured Joyfulnest Geo service only after confirmed publication. No new location persistence and no fallback Geoapify path added.
- Real Worker entrypoint includes internal DO export and a default-off config binding. The added Wrangler DO namespace migration tag is NOT D1 0022. It would create a namespace on a future deployment. Do not deploy this candidate yet.
- Capability endpoint reports route/binding configuration, NOT storage readiness or release approval. Never use writesConfigured alone to enable production UI.
- Existing fixture-only frontend gates intentionally unchanged.

## Mandatory remaining Early Access gates
1. Complete owner-only explicit registry provisioning for the exact active Drive account and any required pinned album accounts. Verify root, owner, parent, tags and private ACL from Drive; do not insert ready rows directly. Registry allocation is itself a recovery blocker under approved 0022. Do not allocate until owner has reviewed recovery consequences. Never bypass triggers or delete registry rows.
2. Complete native feed DTO, gallery and Memory UI production wiring, using server authorization and capability, not a client flag alone. Keep existing video and legacy photos working; no silent legacy fallback after ambiguous V2 writes. Verify pre-existing posts, mixed galleries and access changes on browser/mobile.
3. Verify real bindings, Geo URL and token together, exact account route, AI moderation, R2, DO and D1 through an explicitly approved controlled release. No new UAT infrastructure requested. Do not use existing unused UAT resources or production-sharing preview.
4. Verify writes-off/read-on rollback, in-flight retry and durable receipts. Before first canonical publication, Worker rollback to 807 is possible if no provisioning or other irreversible data changes occurred. After canonical writes, old Worker does not read V2 records. Do not treat reverting to 807 as the normal rollback; use known-good V2-capable Worker with publishing disabled and retain canonical data. No destructive cleanup.
5. Owner approval for activation, controlled Primary Family browser/mobile smoke tests; maintain Deferred Work Register. Public launch remains separate.

## Local verification
Source-only, synthetic API-shaped Drive/R2/DO and SQLite exact 0022 schema snapshot. No production D1 reads, migrations, deploy, or secret changes. Broader rehearsal also uses previously reconstructed legacy-schema helper because complete Mac working tree was not supplied. This is not a real provider UAT or full owner-Mac regression.
