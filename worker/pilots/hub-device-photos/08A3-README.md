# JN-V8-008C.2 — 08A.3 quality-first archive candidate

Base: 08A.2 verified local integration (509 tests). This patch is standalone;
it does not import from or modify the live composer, legacy compressor, Worker
or existing upload routes. No migration or production flags are enabled.

## Local archive quality policy
- Maximum long edge 2560px; never upscale. Decode once, render once, dispose
  the full raster before trying JPEG encodings. Request 92%, 90%, 88%, 85%
  encoder quality in that order. The numbers are encoder inputs, not a
  guaranteed objective visual-quality measure.
- Actual restored EXIF bytes count toward the target of <=800KB (desired
  500–800KB when achievable); smaller good-quality images are not padded.
  If no candidate meets target, keep the highest quality <=1.2MB. If all
  exceed that preferred cap, return a <=2MB review-only candidate if possible;
  otherwise fail closed. The 2MB cap and 32MiB/55MP input bounds are **local
  benchmark safety limits**, not approved production upload rules.
- A candidate larger than the source is flagged for review (no silent
  small-photo expansion). A production original/passthrough policy is not yet
  selected. Opaque EXIF omissions fail closed by default; explicit benchmark
  consent still marks the result review-only.
- Native JPEG/PNG/WebP decode using createImageBitmap + sRGB Canvas with
  dimension/orientation checks. Transparent non-JPEG input is rejected, not
  flattened. HEIF remains blocked by default until actual iPhone decoding,
  EXIF, rotation, color, and fallback validation. Source ICC/HDR conversion
  fidelity, square/mirror orientation, and screenshots need device UAT.
- Browser progress states and cooperative yields before expensive work; abort
  discards finished results and releases bitmap/canvas resources. Native
  in-progress decoding/encoding cannot necessarily be interrupted. The module
  does not guarantee an immediate render or background upload after app close.

## Native iPhone Photo Picker
The website cannot see the native checkmark tap or control when the picker
dismisses. iOS may need to retrieve a cloud-backed original or prepare the
selected asset before a file input change event. The fixture measures
**picker-open-to-change** (includes user's time selecting), then measures
archive processing independently. Compare recent on-device and older
cloud-backed photos, one photo versus several, without changing iCloud
storage settings. No real iPhone result is claimed by this patch.

## API and tests
```js
import {prepareArchivePhoto} from './assets/js/v8/photo-archive.mjs';
const result=await prepareArchivePhoto(file,{signal,onProgress:console.log});
// result.blob is private archival JPEG. Review-only candidates must not auto upload.
// Never serve this EXIF-bearing master to unauthorized guests.
```

18 targeted local contract tests and 527/527 consolidated regression pass.
Selection sizes are tested with padded JPEG fixtures, not objective image
quality measurements. Browser adapter tests use mock bitmap/canvas objects.
The separate browser fixture uses the actual native browser codec, a
synthetic detail pattern or optional local file, and no network upload.
To run: start a loopback-only static server from the repository root and open
`/tests/jn-v8-008c2-08a3-archive-browser.html`. Chrome process restart is not
needed. Actual browser benchmark and physical iPhone UAT are separate test gates.

## Next
08A.4 — viewer 1600px / thumbnail 320px WebP derivatives; independent adaptive
quality controls using the one-decoded-raster pipeline. Memory Frame uses the
1600px viewer cache. Do not expose archival EXIF/GPS or integrate the new
protocol into the live app before authorization/cache contracts are reviewed.
