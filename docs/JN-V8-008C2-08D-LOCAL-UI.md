# 08D — Local UI bridge, not production-ready

Baseline: Mac-confirmed 08C 657/657. This patch preserves the approved Living Room and Memory composers, the normal legacy path and EN/MM. No Worker route or remote database schema changes are included.

## Fixture behavior

- The V2 UI is available only at `https://photo-v2.fixture.test` with `window.JN_PHOTO_V2_UI_FIXTURE === true`. A trusted local Worker test harness must already have registered the 08C fixture. Setting a query string or window flag on joyfulnest.life cannot activate the V2 UI.
- Living Room: existing photo picker, queue, reordering, caption, preview and photo-only post action use the V2 pipeline and publication receipt. Primary-family audience is the existing default. The V2 publication route still enforces authorization. After a successful receipt, attempt canonical V2 post-photo read; render the confirmed post immediately even if that read is temporarily unavailable.
- Thumbnails for mosaics and album grids; separate Viewer requests for full-screen. V2 assets never fall back to legacy media routes. The Save to Memories action selects an existing album and links existing photo IDs without uploading again.
- Memory: same existing upload action, existing album only; shared JPEG pipeline, explicit progress, cancellation before publication, immutable retry after upload ambiguity. Session changes dispose private preview URLs and abort fixture work. No silent fallback to legacy uploads.
- Fixture scope: JPEG only, 1–9 files, caption up to 300 characters, no nonempty photo story, no new album, HEIC or video. Rejected drafts are retained. Metadata review is opt-in for synthetic tests. V2 posts do not expose legacy delete or interaction controls. V2 album photos are a separate gallery projection, not legacy memory rows.
- Known pending: full V2 feed reload/pagination and legacy Memories all-tab/book/cover/count integration, cross-page durable request UI recovery, real Google Drive/R2 provider and authorization verification, CDN policy, video playback, HEIC and device orientation UAT, D1 approval, deployment. This local bridge is not a go-live candidate.

## Verification

From the worktree:
```bash
node --test tests/*.test.mjs tests/*.test.cjs worker/src/*.test.mjs worker/tests/*.test.mjs worker/tests/*.test.js worker/pilots/hub-device-photos/*.test.mjs assets/js/*.test.js
node tests/jn-v8-008c2-08d-ui-browser.cjs
```

Expected first command: 665/665 (657 baseline + 8 new fixture tests).
The second command uses Playwright and installed Chrome/Chromium. It intercepts all network requests, exercises actual browser modules and the existing Memory upload entrypoint against synthetic HTTP responses, and does not use real storage credentials. Browser execution in the patch development environment was blocked by the missing Chromium executable, so Mac browser verification is pending. This is not full-app/device UAT.

## 08D R1 — Mac Chrome encoder compatibility
Mac browser fixture reproduced `webp-extended-flags` during JPEG preparation. The validator still rejects ICC, alpha, animation and malformed WebP as display assets. For explicit JPEG fallback only, a bounded, structurally static encoder output with ICC or alpha signalling can be discarded and freshly encoded as JPEG. The independent strict JPEG metadata/dimensions/size gate still applies; an ICC-bearing JPEG (APP2) remains rejected. No rejected WebP or private profile can enter R2. This is a review candidate, not production-ready. Browser verification of the correction remains pending.
New regression count: 670 (665 + five compatibility/privacy tests).

## 08D R2 — encoder-owned sRGB profile normalization
On Mac, the R1 fresh JPEG fallback was also rejected by the unchanged strict APP2 gate. R2 addresses both WebP and JPEG at the **native browser encoder** boundary. The codec creates an independent blank, explicitly sRGB opaque canvas and encodes it at the same MIME and quality. A bounded, structurally valid RGB ICC payload on the actual encoded output may be removed only if byte-for-byte identical to that synthetic encoder reference. The reference is never derived from the input photograph. Unknown, mismatched, malformed or extra APP2 profile data stay intact and are rejected by the downstream validators; no profile or rejected encoded bytes are accepted by the Worker, no archive EXIF is changed, and no arbitrary ICC is stripped. WebP remains first-choice, separately validated JPEG remains review-only. If colorSpace is unreported, no ICC is removed.
Regression expected 676; six new tests cover synthetic reference and matching, mismatch, malformed profiles, strict worker-bound sanitizer behavior, WebP and JPEG native-codec paths. Mac Chrome execution still pending. On failure the browser fixture now reports bounded synthetic profile structure/match metadata without any profile bytes.
