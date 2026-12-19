# JN-V8-004C2B — Drive adapter and recovery contract
This package is inert until integrated with the real Worker. The draft SQL is
in-memory fixture SQL ONLY, not a D1 migration.

The server must provide a dedicated Living Room folder registry with the exact
family ID, pinned Drive account (null is original primary), root and child folder.
The child must bear appProperties joyfulnestPurpose=hub-device-folder and familyId.
No automatic folder creation, album creation, active account switching, or reuse
of a Memory folder is implemented here.

The adapter requires explicit callbacks for budgeted Drive requests, trusted
target/token resolution, recovery write lock, quota and moderation. None defaults
to fetch or allow. A preallocated Drive file ID is persisted before multipart
creation; ambiguous success is reconciled on the next attempt, and 409 requires
readback of the identical object. Independent readback validates MIME, parent,
appProperties, size, SHA-256 and container dimensions. No originals or external
URLs are accepted. Drive identity and captions remain in the separate ledger.

Recovery page export is bounded and blocks unresolved reservations; readback
verifies durable bytes. It is not yet integrated into existing scheduler/manifest
tables and does not authorize a real recovery switch. Abandoned objects are
retained for future reconciliation; no deletion occurs.

Before activation: add real folder provisioning and credential registry/lock
integration; atomic post publication; guest and member permissions; moderation;
recovery scheduler and confirmed orphan cleanup; upload UAT. Do not change
runtime flags, run migration, or deploy in this stage.

Google Drive documentation for pre-generated file IDs:
https://developers.google.com/workspace/drive/api/guides/manage-uploads
