# 08A.4 — private JPEG original EXIF payload sidecar (local candidate)

## Verified baseline
08A.3-R1 Mac 533/533. Physical iPhone JPEG benchmark, 5 candidate photos:
two singles 6823->1178 KB (548ms) and 7162->1426 KB (702ms);
three-photo batch 6394->1050 KB (498ms), 5476->1004 KB (469ms),
6285->970 KB (462ms). All retained 47 supported source tags each,
all remained REVIEW because of omitted distinct tags/thumbnail, and
one single exceeded preferred size. No device HEIF or visual-quality PASS.

## Scope
Preserve the byte-exact TIFF payload of the one validated pre-scan EXIF APP1
in the JPEG file delivered by the browser, not the inaccessible original
iCloud/camera asset. It can include MakerNote, original thumbnail and
unknown tags. Do not promise that external-offset proprietary data can be
interpreted/reconstructed without the original picture. Other metadata
segments (XMP, ICC, IPTC), HEIF, Live Photo and RAW are not covered.
A strict malformed or unsupported source is rejected instead of silently
claiming EXIF preservation. An EXIF-free source needs no sidecar.
This is an opaque private blob, not an image or an EXIF block to reinsert
in the resized output.

## Binary envelope v1 (big-endian, exactly 116 + TIFF bytes)
- 8 bytes magic JNEXIF01.
- Three uint32 counts: source bytes, archive bytes, TIFF payload bytes.
- Three 32-byte SHA-256 digests: exact browser source, exact archive JPEG,
  exact original TIFF payload.
- Exact TIFF bytes (bounded, no transcoding or JSON/base64 expansion).
Create checks canonical supported EXIF restoration matches the archive;
this checks metadata consistency, not semantic/pixel identity.
Verify checks lengths and hashes; if the source is available it also checks
source identity, exact extracted payload and canonical restored EXIF.
Without original source, sourceVerified=false. Hashes are integrity checks,
not signatures or authorization; malicious replacement of hashes is not
prevented by this envelope alone. Secure WebCrypto is required for hashed
sidecar creation and verification. On HTTP LAN where subtle.digest is
unavailable, fixture reports capture-only, not a verified package.

## Future storage boundary — NOT activated
Google Drive private attachment with same ownership/access/recovery/deletion
lifecycle as the corresponding archive, identity association and verified
readback before finalization. The sidecar can contain sensitive location,
private thumbnails or serials. No guest/Connected Family access through
Gallery, no R2 cache, public preview, D1 payload or external telemetry.
Existing ordinary upload authorization, UI, worker, migration, and schema
flags remain unchanged. No Google Drive/R2 API call from this candidate.
Production omission policy, upload transaction/retry, ownership and deletion
are separate unimplemented decisions. Metadata review guard remains strict.
Native WebCrypto physical device UAT, actual HEIC and color/orientation
fidelity still pending. Test fixture only displays counts/status, not TIFF,
hashes, or EXIF field values; preview photos remain local to that browser.

Tests: 45 targeted, 541/541 consolidated locally with eight added tests.
