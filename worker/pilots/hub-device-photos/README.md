# JN-V8-004C2A — device photo lifecycle prototype
Inert source package. Not imported by the production Worker, not a deployable migration.
The draft SQL is used only by node:sqlite tests. Do not execute it against D1.

- Balanced post limit: 9 WebP, 1280px, 250,000 bytes each, 2,250,000 total.
- Device-only batches separate from family_memory_albums/family_media.
- Pin family Drive account, stable per-photo ID, position, caption, SHA-256, dimensions and byte count; no image body in SQL.
- Reserve -> allocate durable file ID -> verify independently read bytes -> seal. Seal does not publish or authorize delivery.
- Abandonment records state only. It must never delete a Drive object by itself.
- Existing guest paths are untouched. Device reservation prototype excludes guests.
- Existing album assets are not moved, duplicated or modified.

Required before any activation:
1. Real Drive adapter with fixed-account ownership, quota and moderation checks, idempotent file allocation, bounded readback, reconciliation and cleanup of interrupted uploads.
2. Recovery write locks and backup/readback of photo records and Drive objects, storage audit/account removal protection.
3. Atomic post/attachment publishing, authenticated media authorization, deletion and guest/permission support.
4. Local browser and mocked backend UAT; real HEIC/Drive staging UAT. No flag change until separately approved.
The container validator is not a full image decoder or content safety check.
