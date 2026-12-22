# 08A.5 — R2 Smart Cache display candidate (local only)
Base: 08A.4 verified 541/541. No approved UI changes, live composer or
album upload changes, Worker/D1/Drive/R2 activation, or deployment.

Viewer: long edge 1600px, target <=300000 bytes (desired 150–300KB);
quality inputs .90,.86,.82,.78. Thumbnail: long edge 320px, target
<=40000 bytes (desired 15–40KB); quality inputs .84,.80,.76,.72.
Never upscale or reduce dimensions to meet size; if no target, return
a review-only candidate within local test limits of 600KB/80KB, otherwise
fail closed. Quality numbers are encoder inputs, not objective ratings.
No lower bound padding. The specific quality trial steps and review caps
are local experimental choices, not approved production limits.

Both derive from the opaque normalized archive JPEG, not the sidecar or
private original. Single decoding of that JPEG, sequential canvas renders
and release. That means an additional decode after archive encoding,
not one decode for the entire pipeline. R2 display candidates are WebP
only; browsers that return PNG fallback are rejected. Canvas uses sRGB
(default where no attributes are reported); reject declared non-sRGB.
Encoder EXIF/XMP in well-formed permitted chunks is removed, preserving
the actual frame bytes. ICC, alpha, unknown chunks, animation, duplicate
frames/metadata, malformed size/flag layout and wrong dimensions fail
closed. Strict metadata-free gate follows. This is byte/container
validation, not full bitstream decoding/moderation or color/visual UAT.
No source metadata values or sidecar ever copied into R2 candidates.

Memory Card, full viewer and Cinematic use 1600px viewer; thumbnail only
for compact list/grid/navigation. This is a module output role contract,
not live UI routing. Existing Hub legacy 1280px/250KB policy unchanged.
Actual device WebP encoder support, decoded previews, ICC/HDR/color,
quality, device HEIC and real Drive/R2 integration remain pending.
Production upload still gated; don't apply migration or change flags.

Tests: 11/11 new local targeted, 552/552 consolidated. Contract tests
use synthetic padded frame bytes and mocked canvas; actual browser
quality/encode validation not claimed. Browser fixture now shows both
derivative candidates and stats with a separate processing timer. It
keeps photos local, no outbound calls or actual storage.
