# JN-V8-008H.8.8.4 — Owner-only folder registry provisioning candidate
Baseline: 08H883B, owner Mac 810/810 PASS. Local only. Do not deploy, toggle flags, or provision production yet.

## What changed
- With the exact production origin, configured Primary Family, current authorized owner session, explicit provisioning mode, writes explicitly OFF, and exact approved schema, two separate POST routes are available: `/api/family/photo-v2/provision-plan` and `/api/family/photo-v2/provision`.
- Provisioning is default OFF. Publication/save are mutually exclusive with provisioning mode. Reads are still available if Early Access is enabled. Capability remains configuration information, not approval or verified storage readiness.
- A plan reads account/album and registry metadata without allocating, contacting Drive/OAuth, or writing registry rows. Session activity bookkeeping is existing behavior. The owner can review missing/allocated/ready states and the recovery warning; confirm the plan with the acknowledgement and route token. Neither arbitrary Drive folder IDs nor client-selected account IDs are accepted.
- Living Room chooses the exact active account (legacy primary only when no secondary is active). Memory selects the exact active album's current pin, never silently switches to the active account. A changed account, root, album or owner session invalidates the old plan.
- Verify actual existing My Drive root, album (if supplied), relevant registry folders and complete owner-only permission list before allocation. Shared Drive, shared root or archive, non-owner permissions, ambiguous owner, truncated ACL or wrong parent/tag fail closed. This is deliberately stricter for Early Access; no ACL edits.
- Allocate ID from Google Drive; persist immutable D1 allocated row using guarded conditional SQL BEFORE physical folder creation. On lost responses or concurrent provision attempts, only the winning durable ID may be used; retry through the same reviewed route. Never recreate a missing ready folder. No discovery by name, migration, delete, rename, move, permission changes, or silent account fallback.
- Verify Drive folder identity/owner/direct parent/tag and full ACL; then conditionally mark ready, checking current owner/session/account/album/root/credentials again at the SQL write boundary.
- Use existing budgeted Drive API and OAuth token-cache implementation. Existing guarded Photo V2 runtime directly consumes the same ready registry records and re-verifies Drive permissions per upload.

## IMPORTANT recovery/release rule
The existing 0022 recovery interlock applies to either family side. **Even the first allocated registry row is a recovery blocker under the approved schema.** A partial result is intentionally retained and requires reconciliation, not ad hoc SQL edits. Do not allocate any production row until the owner explicitly approves the recovery consequence and all Early Access release prerequisites. Existing recovery automation/deferred work remains registered; no bypass or downgrade. A lost create response does not prove creation failed; retry exact route after review, never change the intended account merely to force success.

A future reviewed release must drain publication, enable only provisioning mode with writes disabled, review the plan, then explicitly confirm. Provisioning and uploads must never be enabled together. Turning flags OFF does not undo registry allocations. No real provisioning has been performed.

The owner workflow/API is implemented but not yet exposed in normal UI. Actual storage and browser/mobile verification are pending. This candidate is not a signal to activate Photo V2, rerun D1 migration, modify Geo secrets, or use the separate UAT resources.

## API contract for later owner UI (not an activation instruction)
Plan body: `{"destination":"living","albumId":null}` or `{"destination":"memory","albumId":"<exact album id>"}`. Same-origin authenticated owner POST, JSON. Response includes routeToken, destination, privateState, livingState, recoveryInterlock, acknowledgement and productionReady:false; no Drive IDs or secrets.

Provision body must contain the same destination/albumId plus exact returned routeToken and acknowledgement. Responses expose only readiness/status, never folder IDs/credentials. A changed plan/session requires a fresh review. Lost/ambiguous results require checking the existing plan and registry state; no automatic account switch.

## Verification
23 new synthetic canonical provisioning tests; existing 0022 schema snapshot, actual Worker bridge, approved runtime registry selector and Drive verifier, mocked Drive/OAuth. No real cloud calls. Owner full-suite expected 833 if previous 810 baseline is unchanged. Related suite uses a source-only rehearsal with previously reconstructed legacy-schema helper (not delivered).
