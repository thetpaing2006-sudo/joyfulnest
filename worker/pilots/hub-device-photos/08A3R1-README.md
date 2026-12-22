# 08A.3-R1 — iPhone Safari encoder EXIF compatibility (local only)
Device fixture evidence: picker handed off single and multiple photos.
Strict path returned omitted-metadata-review-required; explicit benchmark
acknowledgment consistently returned encoded-jpeg-already-has-exif.
This demonstrates the encoder result has a pre-scan EXIF APP1, not that all
source EXIF or native HEIC has been validated.

The archive adapter explicitly enables replacement of a single structurally
bounded encoder APP1 EXIF segment. The default restoration API remains strict.
Do not trust, merge, or parse discarded encoder EXIF TIFF. Retain all other
JPEG bytes including scan data; reject duplicate, malformed or late EXIF
and extra bytes after EOI. Rebuild supported original source EXIF from the
original file; verify supported tag bytes, orientation=1, and actual JPEG
dimensions. Source without EXIF does not acquire encoder EXIF. Source omitted
tags still fail closed unless benchmark-only acknowledgment is provided;
then status is REVIEW. Diagnostic errors show directory/tag IDs only.
No source photo is mutated. Proprietary/opaque metadata preservation and
native HEIC, source color/HDR and visual fidelity still require decisions/UAT.
No live upload, R2, Drive, D1, migration, or approved UI changes.

Tests: 37 targeted (13+18 prior and 6 added); 533 consolidated, local only.
Physical iPhone rerun pending. Use a fresh static fixture served from a
temporary directory containing only the HTML and two local ES modules.
