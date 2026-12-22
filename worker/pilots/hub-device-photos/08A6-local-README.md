# 08A.5-R3 / 08A.6 / 08A.7 local candidate
Base exact 08A.5-R2 560/560. Physical iPhone report JPEG 5168KB -> archive
777KB, viewer JPEG 272963 bytes, thumb 27807 bytes, fallback
PNG MIME on WebP request. Source TIFF 10271 bytes, opaque suffix 673969
bytes. No claim of source suffix format (may contain more pictures).

Private supplemental binary v2 JNEXIF02: 152-byte header with exact source,
archive, TIFF and suffix lengths and 4 SHA-256 digests; exact TIFF then
exact bytes after first EOI. Bound source 32MiB, archive 2MB, TIFF 65526,
suffix 8MiB (experimental local limits, not production). Reject unsupported
container/marker layout and malformed metadata. No interpretation of opaque
suffix, no original image reconstruction claim, and no proof of semantic
pixel identity from hashes. The older v1 sidecar remains strict. Package
identity requires secure WebCrypto; LAN HTTP capture-only diagnostic is
not hash verification. No EXIF or trailing bytes in display candidates.

Local JPEG pipeline orchestrates archive, verified supplement, viewer and
thumbnail; separates private assets from display candidates. Explicit
metadata-review and JPEG-fallback options default off. Result is always
productionReady:false; trailing-data and other review states not cleared
automatically. Sequential max nine, cooperative cancellation, progress
events, batch-local source SHA-256 duplicate detection after successful
completion, per-item failure isolation. No persistent/background queue,
network or cross-session duplicate detection. Stored prior successful
results stay local; cancelled incomplete items have no artifacts.

08A.5-R3 source supplement and 08A.6/7 local orchestration contracts added.
Consolidated 567/567 (7 added tests), selected 34/34.
Real-device V2 secure hash, HEIC, visual/HDR/color still pending.

## Next gated source audit / work
- app.js: createDriveUploadSession, uploadAlbumMedia, finalizeDriveUpload,
  uploadMemoryViaWorker currently use legacy compressor and session contract.
- assets/js/v8/hub-device-ui.mjs: createHubPhotoQueue calls JN726Compress,
  stages form with existing API. Worker pilot hub-device-http.mjs requires
  image/webp and legacy policy 1280px/250KB; cannot pass fallback candidate
  through these routes without versioned storage/server validation.
- Need separate gated local changes to stage/complete contracts, Drive
  archive+private supplement lifecycle and readback, cleanup, idempotency,
  authorization/guest restrictions, R2 derivative MIME/size validation,
  Memory/Living Room adapter integration, UI progress and card routing tests.
- Do not activate or migrate without explicit approval. No changes here to
  app.js, Worker, existing Hub policy, approved UI, D1, Drive or R2.
