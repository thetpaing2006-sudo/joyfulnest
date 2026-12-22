# JN-V8-008C.2 — 08A.2 EXIF metadata foundation

Base: verified 07B local checkpoint (496/496 tests). **Standalone module, not
activated.** No change to application UI, uploader, Worker, Drive, R2, D1,
existing WebP limits, permission checks, or live/photo compression contract.

## Implemented
- Bounded byte-based EXIF extraction from JPEG APP1, WebP EXIF, PNG eXIf
  and the primary still-image HEIF Exif item (supported iloc methods 0/1,
  explicit cdsc relationship, no external references). Little/big-endian
  TIFF with validated IFD, tag, pointer, count and size boundaries.
- Rebuild whitelisted standard capture metadata: dates/timezone/subseconds,
  camera/lens, exposure, ISO, f-number, shutter, and standard GPS tags.
  Restore inside compressed JPEG APP1 without re-encoding the JPEG scan.
- Read back and compare retained tag type/count/value byte-for-byte; confirm
  Orientation=1, IFD0 + EXIF pixel dimensions and sRGB color-space tag.
  The encoder/caller MUST already have applied orientation to pixels and
  encoded sRGB; boolean confirmations are not proof of actual pixel conversion.
- Opaque MakerNotes, embedded thumbnails, unknown tags and stale pixel-coordinate
  fields are never blindly copied; report their identifiers. Restoration rejects
  any omissions by default. The future integration must explicitly approve a
  documented omission policy (or stop/fallback with user consent).
- Metadata-free WebP cache gate rejects EXIF, XMP, ICC and unsupported chunks.
  This is NOT a full WebP decoder, moderation or size-policy check.

## API (private/client-local only)
```js
import {extractPhotoExif, restorePhotoExif, assertMetadataFreeDisplayWebp}
  from './assets/js/v8/photo-exif.mjs';
const audit = extractPhotoExif(await sourceFile.arrayBuffer());
const result = restorePhotoExif(
  await sourceFile.arrayBuffer(), await encodedJPEG.arrayBuffer(),
  {pixelsNormalized:true, srgb:true}
);
// result.bytes is the archive master, not a Guest/display/cache payload.
// If omitted metadata is reported, review; restoration rejects by default.
// Only after explicit review can an internal caller use allowOmittedMetadata:true.
assertMetadataFreeDisplayWebp(await encodedDisplayWebP.arrayBuffer());
```

Do not log `audit.metadata` or serve the EXIF-bearing master to guests. The
module never calls network or storage APIs. D1 capture metadata extraction
and privacy authorization will be separately integrated. Source ICC/HDR/XMP,
vendor MakerNotes, embedded thumbnails and all non-whitelisted EXIF are not
claimed to survive. ICC conversion, transparent PNG/screenshot rules and
actual orientation of pixels belong to the raster-processing stage. This
module is not a general-purpose JPEG or HEIF image decoder; malformed or
unsupported formats/metadata fail closed rather than silently losing EXIF.
No EXIF sidecar, cache or storage contract is enabled.

## Tests / evidence
- 13 targeted tests: real synthetic JPEG scan, two TIFF endiannesses, exact
  capture/GPS metadata round-trip, PNG/WebP/HEIF synthetic container variants,
  no-EXIF, omission review, malformed/corrupt input rejection, and metadata-free
  display gate.
- Mac ImageIO (`sips`) independently read the restored JPEG as 32x24,
  sRGB, capture date and camera make/model. `file` recognized GPS data and
  upper-left orientation. No actual family photo was used.
- Consolidated locally: 509/509 (zero skipped, zero failures).
- Real iPhone HEIC/HEIF EXIF and HEIF rotation/color handling remain pending;
  synthetic HEIF container fixtures do not prove real device compatibility.
  The sandbox could not encode an actual HEIC with sips.
- No real compression benchmark or live upload UAT in this work package.

## Next
08A.3/08A.4: quality-first raster engine, output JPEG 2560px archival target
500–800 KB, 1600px WebP viewer target 150–300 KB, 320px WebP thumbnail target
15–40 KB. These are targets, not mandatory quality-destroying caps. Current
upload protocol remains unchanged until separate integration/benchmark.
Memory Frame/Cinematic must use viewer cache, not 320px thumbnail.
