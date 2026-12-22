# JN-V8-008C.2 — 08F Media Delivery candidate

Baseline: 08E, user-confirmed Mac regression 685/685. This patch is a local candidate, not a production rollout. Approved Living Room layout, EN/MM, Primary Family Only default, and Connected Family = Invited Guest remain unchanged.

## Authorized photo delivery
- V2 Viewer (1600px) and Thumbnail (320px) keep separate immutable media proofs. The opt-in Cache API adapter is restricted to the reserved fixture origin. It validates canonical key, role, MIME, size, digest and expiration; internal keys contain only a digest. Maximum internal TTL 300s, never beyond the ledger expiry. Public responses remain private/no-store.
- Membership, audience, canonical metadata, and ledger state are checked before a read and after an asynchronous cache/provider read. A cache hit avoids an R2 GET, not the authorization checks. A corrupt/expired/missing edge entry cannot substitute for the bounded hash-verified R2 read. Internal paths cannot be served via the public Worker.
- Expired-but-retained ready R2 media may renew only on an authorized primary-family read. Exact original object bytes are verified; conditional ledger update prevents reactivation of deleted, archived, non-ready or changed objects. No guest renewal, new R2 writes or Drive downloads. Missing/corrupt objects remain unavailable.
- A regeneration planner can accept verified archive input and a trusted private renderer only if the result matches the exact original canonical display proof. No actual renderer, provider regeneration, new media version, live Cache API registration or production activation is included. A changed derived image requires a reviewed versioning design. Never serve Drive archive or private EXIF bytes as display fallback. Existing legacy original image cache path is unchanged.

## Living Room video
- Native controls, inline playback, no eager preload. The video element uses the authorized post-media route, not the album original route; a guest may see only explicitly shared posts. Clear media sources on session change/expiry, page exit or detachment; pause when the room closes.
- Worker serves approved Drive video without R2 or edge caching. Supports single closed/open/suffix byte Range with strict upstream status, Content-Range, MIME, Content-Length and identity encoding validation; malformed/multi-range is rejected without Drive access, and ignored or invalid upstream range is not forwarded. Recheck live authorization/session and post/album access before streaming. Once a response has begun, already-delivered/continuing in-flight bytes cannot always be recalled; subsequent requests reauthorize.
- Offline actual Worker-route fixture covers guest shared video, 206, cross-family denial and sharing revocation during provider response. Drive calls are synthetic; production Drive behavior still requires approved live UAT.

## Photo orientation / HEIC
- Local-only device probe uses native bitmap decoding, checks JPEG dimensions/EXIF orientation and HEIF container/decode capability. It reports geometry and metadata counts, not EXIF/GPS values. Selecting a file does not upload anything. All eight EXIF orientation axis cases are tested with synthetic fixtures; this is not a real device or mirror-pixel UAT.
- HEIC publication remains unsupported until container transformation, private original metadata preservation and real iPhone validation have been verified. The probe explicitly reports publication unsupported. Do not confuse successful native decoding with upload readiness.

## Verification and rollout gates
- Candidate regression: 701/701 PASS, 0 skipped, offline synthetic tests.
- Mac regression and browser playback/seek are pending. Existing 08D browser fixture was verified on Mac before this patch.
- Run the new browser fixture with the existing external Playwright installation; it exercises the actual Living Room video function and a synthetic 2-second 160x90 H.264 MP4. No private user media.
- For optional Mac photo diagnostics: from worktree run `python3 -m http.server 8790 --bind 127.0.0.1`, visit `http://127.0.0.1:8790/tests/jn-v8-008c2-08f-device-photo-probe.html`, select local copies, stop server when finished. Do not expose the source repository on a LAN.
- D1 migration review and explicit approval, authorized private Drive/R2 provisioning, real image/video/device UAT and deployment approval remain required. No remote D1, production provider, deploy, commit/push or GitHub Actions invoked.
