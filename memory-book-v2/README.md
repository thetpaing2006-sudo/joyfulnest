# Memory Book V2

Memory Book V2 is being rebuilt as a separate, testable pipeline while the current Album experience remains available.

## Architecture and ownership

1. Album data adapter reads existing Joyfulnest album and approved-media records. It does not migrate, rename, or delete them.
2. Book manifest is the versioned description of the book: album metadata, ordered media references, cover settings, and page descriptors. It contains no media bytes, OAuth tokens, or public Drive URLs.
3. Book builder edits structured book settings and page composition; it never edits a PDF directly.
4. PDF renderer turns a validated manifest and authorized Drive media into a print-quality PDF. Original photo proportions are preserved unless a layout explicitly opts into cropping.
5. Canonical Drive export maintains one PDF per album. The existing Google Drive file ID is updated in place; a new file is created only when no prior export can be recovered.
6. Book reader opens the last successfully exported PDF. Desktop uses a two-page spread; narrow screens use a single page.

## Data and privacy boundaries

- Original photos and videos remain in each family's connected Google Drive.
- The manifest stores stable Joyfulnest media IDs and presentation metadata only.
- Private Drive file IDs are resolved server-side; no OAuth token or public Drive URL is exposed to the browser manifest.
- Album records, media records, and existing Drive folders remain the source of truth during rollout.
- Legacy Memory Book remains available until V2 passes the acceptance checklist.
- Do not delete existing Drive PDFs or source photos during development or rollout.

## Manifest contract

manifest.js is a pure module with no DOM, network, database, or Drive dependencies.

- createMemoryBookManifest(input) normalizes and freezes the document.
- validateMemoryBookManifest(manifest) reports structural and reference-integrity errors.
- buildMemoryBookPageSequence(manifest) returns the cover-to-back-cover sequence.
- Photo and page IDs must be unique; each photo can be placed once in the page sequence.
- Layout names are an explicit allow-list.
- Date-only values remain date-only to avoid timezone shifts.
- generatedAt may be supplied by the caller for reproducible builds.

## Export safety contract

- Validate the manifest before rendering.
- Validate the generated PDF before uploading: signature, non-zero size, page count, font/text rendering, image presence, and PDF.js readability.
- Upload to a temporary Drive file first when practical; do not replace the active export until the new file is fully uploaded and verified.
- If the active export exists, preserve its file ID when committing the new bytes.
- A stale manifest/build version must be rejected.
- If any build, upload, or verification step fails, keep the previous active PDF readable.
- Never delete source JPEGs or legacy PDFs as part of a bind operation.

## Acceptance checklist

- [ ] Existing albums and media remain unchanged.
- [ ] Burmese captions/story render without clipping or broken grapheme clusters.
- [ ] Long cover titles wrap at word boundaries.
- [ ] Photos retain their full aspect ratio unless a layout explicitly defines a crop.
- [ ] Cover, endpapers, story pages, photo pages, and back cover have deterministic order.
- [ ] PDF is valid, readable by PDF.js, and downloadable.
- [ ] First export creates one canonical PDF.
- [ ] Later exports preserve the canonical Drive file ID.
- [ ] Failed builds/uploads never replace the last known-good PDF.
- [ ] Read action opens the last successfully saved PDF.
- [ ] Desktop spread and mobile single-page reader both work.
- [ ] Legacy UI is not removed until all checks pass.

## Rollout

Develop and validate each module on main as requested. Do not switch the live Album UI to V2 until the renderer, canonical export, and reader have passed acceptance tests against a disposable test album and a connected Drive account.
