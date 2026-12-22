# JN-V8-008C2 — 04AB.3 account-scoped folder registry

Local-only incremental implementation. Requires 04AB.1 and 04AB.2.
The existing staging route and single-account staging table remain unchanged.
**Do not execute the registry draft on D1 or deploy the Worker.**

- `hub-device-folder-registry-draft.sql` is an SQLite test fixture and a proposed
  schema for later approval, not a migration. Null primary and secondary account
  keys each have unique family-scoped constraints; root and folder IDs are immutable.
- `buildDeviceDynamicRouting` defaults to the new registry and requires a ready
  matching folder before new batch selection. Unknown active quota still fails
  closed; confirmed full capacity only permits healthy, ready standby accounts.
  Existing reservations remain pinned by their original account and target.
- `buildDeviceDynamicProvisioner` uses the existing Worker dependency signatures
  for budgeted Drive requests and credentials. It is an internal owner-only
  function, not a public API. Its account argument must be server-selected.
  The generated folder ID is persisted before external create; 409 or lost
  responses reconcile the same ID. Readback verifies ID, single parent, MIME,
  family and account metadata before marking ready.
- No automatic provisioning on upload, no auto repair or deletion. A missing
  ready folder or changed root requires reconciliation rather than substitution.
- Existing live/staging data are not copied, rewritten or migrated. Approval and
  a reviewed migration/backfill plan are required before using this registry on D1.
- Actual Drive/D1 network UAT and production route activation remain pending.

Run local tests:
```sh
node --test worker/src/hub-device-folder-registry.test.mjs worker/src/hub-device-account-selection.test.mjs worker/src/hub-device-family-routing.test.mjs worker/src/hub-device-stage.test.mjs worker/src/drive-pool.test.mjs worker/src/drive-rollover.test.mjs worker/pilots/hub-device-photos/*.test.mjs
```
