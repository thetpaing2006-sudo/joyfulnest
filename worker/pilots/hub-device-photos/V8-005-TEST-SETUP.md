# V8-005 actual application bridge — controlled test activation
The real Worker and frontend now contain the device composer, actual routed
prepare/publish/media endpoints, authenticated family access, Drive folder
provisioner, moderation adapter, and new gallery. Existing text and linked
Memory flows remain unchanged. Default is disabled.

GitHub baseline 9063b2d has no separate staging env; preview and default D1
database IDs are equal. Do not treat ordinary preview as an isolated database.

Prefer a dedicated test family (and a disposable connected Google Drive)
even if using joyfulnest.life as the sole-user test website. Do not import
or copy family data as part of setup.

Activation requirements (not performed by this installer):
- Verify the database/resource target and back it up before applying the
  additive staging-schema.sql. It must be applied exactly once in the chosen
  test database; never automatically use default wrangler preview bindings.
- Confirm test family ID, connected Drive account, existing AI and OAuth.
- Set HUB_DEVICE_PHOTO_PILOT=true, HUB_DEVICE_SCHEMA_READY=true,
  HUB_DEVICE_STAGING_ONLY=true, HUB_DEVICE_STAGING_FAMILY=<test-family-id>,
  HUB_DEVICE_STAGING_ORIGIN=<exact-test-origin>,
  HUB_DEVICE_STAGING_ACCOUNT=PRIMARY (or exact family Drive account ID),
  HUB_DEVICE_STAGING_FOLDER=AUTO.
  For joyfulnest.life only, also explicitly set HUB_DEVICE_TEST_APEX=true.
  Without this flag the apex/main website is refused.
- As owner of the test family, provision via authenticated same-origin
  POST /api/family/hub/device/provision. This generates, records, creates and
  confirms a dedicated Drive child folder idempotently. Never pass a client
  folder ID or OAuth credential. Capability becomes enabled after readback.
  This creates a real folder only during authorized UAT.
- Recovery switches for any family with device test data are intentionally
  blocked while the full recovery scheduler/device cleanup integration is pending.
  Do NOT test using a family that needs recovery during this pilot.
- Physical Drive deletion, complete recovery scheduler hookup, per-photo
  comment/reaction storage and R2 device caching remain pending.
  Soft-deleting a post immediately denies media access but retains bytes.
- No real Drive upload until user authorizes schema activation and deployment.
  Browser fixture and actual HEIC sample/UAT are required first.
