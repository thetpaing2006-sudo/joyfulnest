# JN-V8-004C2C — local HTTP publication contract

This package extends C2A/C2B with an isolated request router, atomic publication
using the existing family_hub_posts/app_settings/event_outbox shape, photo
authorization and recovery publication metadata. The real Worker entrypoint,
frontend, active configuration and migration folders are unchanged.

Local fixture routes (disabled by default):
- POST /api/family/hub/device/prepare — multipart requestId, captions (JSON array),
  repeated photos (compressed WebP only). Body bounded before parsing. At most two
  concurrent Drive operations. Retry same request identifier and identical payload.
- POST /api/family/hub/device/publish — JSON batchId, body, audience. Sealed verified
  batch only. Transaction creates post, reference, audience and existing-style
  event outbox row. Unique batch link and payload hash prevent duplicate posts.
- GET /api/family/hub/device/media?postId=...&photoId=... — authenticated active
  family membership; guests only shared posts. Reauthorizes before delivery.
  Response private/no-store. Drive IDs and credentials never public.

Guest device upload remains disabled in this pilot; existing guest flows are
unchanged. Existing linked Memories and text posts pass through unchanged.
Deletion tests exercise the existing soft-delete shape; Drive physical deletion
is intentionally not implemented.

The adapter uses mock session and Drive dependencies in local tests. The
publication and recovery draft schemas are fixture-only, NOT applied to D1.
Actual Worker integration requires real session/authorization callbacks,
recovery locks/manifest registration, permanent Drive folder registry, moderation,
quota/credential controls, safe orphan cleanup, and production-grade migrations.
No live upload, notification dispatch, R2 or physical deletion in this stage.

The UI can now use the documented local fixture request contract. A browser
preview is not included in C2C; it belongs to the next integration step.
