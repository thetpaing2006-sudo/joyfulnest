# 08A.5-R2 — Local iPhone compatibility review
Device report: archive 5436KB->988KB, 518ms, 49 tags; sidecar
encoder-jpeg-trailing-data, display webp-encoder-unavailable-or-invalid.
The latter alone did not prove unsupported WebP; explicit user approval
is WebP-first with JPEG fallback, local testing only.
The fixture now opts into fallback only when nonempty encoder Blob MIME
does not equal WebP. JPEG fallback still obeys fixed dimensions, quality
trials and review size bounds. It is always review-only. Canonical WebP
with malformed content or forbidden metadata is NOT bypassed. Native
JPEG output strips bounded APP metadata/comments except structural
minimal JFIF/Adobe headers; APP2 or late metadata fails closed. No ICC
stripping or claim of verified color fidelity. Old WebP-only default
and worker policy remain unchanged. Actual iPhone fallback UAT pending.

Sidecar diagnostic: count bytes after first EOI, do not silently cut
or copy compound/trailing contents into the sidecar. If nonzero,
report source-trailing-review-required and copyVerified=false, retain
strict full sidecar creation guard. No claim of understanding the
extra bytes or preserving metadata outside the first TIFF block.
Local tests 44 selected; consolidated 560/560. No live upload,
migration, D1, Drive, R2, deployment, or approved UI changes.
