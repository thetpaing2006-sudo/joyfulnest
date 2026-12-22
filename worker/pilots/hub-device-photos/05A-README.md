# JN-V8-008C2 — 05A Album Routing Contract

Incremental local-only implementation after 04AB.3. The existing staging gate
does not enable this contract. No D1 migration, deployment, UI or localization
change is included.

The opt-in internal router accepts one additional multipart field, `memories`,
with JSON: omitted or `{"saveToMemories":false}` (post only); or
`{"saveToMemories":true,"albumId":"existing-id"}`; or
`{"saveToMemories":true,"albumName":"New album"}`. No client Drive/account/folder
IDs are accepted. This is a backend contract, not yet a frontend integration.

- OFF uses normal server account selection and can publish post-only.
- Existing album: family-scoped ID, active deletion state, exact original
  account and folder mapping, registered Living Room target, full batch
  capacity guard. Never fail over an existing album to another account.
- New album: validate and trim name (1–80 characters); existing exact name
  requires explicit selection by ID. Choose the account via the existing
  ready-folder/active/standby policy. No album or album-folder creation in 05A.
- The proposed immutable intent row and photo reservation commit in one
  database batch. Retry must match ON/OFF, album choice, photo plan and original
  account. Recheck existing mapping and permission before sealing.
- ON is a preparation contract only: publishing is explicitly blocked by
  service and database guard until shared media/album linking is implemented.
  This avoids a successful post with missing Memories. Prepared files remain
  in the account-scoped Living Room folder, not copied into an album.
- `hub-device-memory-intent-draft.sql` is a local SQLite test fixture / schema
  proposal, NOT a deployment migration. Do not apply to remote D1.
  The publication guard will need deliberate revision in the shared-reference
  implementation. Existing staging remains unchanged.

Next: shared physical media registry, album reference insertion, duplicate
prevention, deletion protection, atomic ON publication, frontend/localization
bridge and end-to-end UAT. Legacy Memories/Drive deletion routes must be audited
before allowing ON publication. Actual Drive and D1 UAT remain pending.
