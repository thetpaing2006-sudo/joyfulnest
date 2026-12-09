# Memory Book V2

Memory Book V2 is being rebuilt as a separate, testable pipeline while the current Album experience remains available.

## Architecture and ownership

1. Album data adapter reads existing Joyfulnest album and approved-media records through the family-scoped read-only `GET /api/memory-albums/:id/v2-source` endpoint. It does not migrate, rename, or delete them.
2. Book manifest is the versioned description of the book: album metadata, ordered media references, cover settings, and page descriptors. It contains no media bytes, OAuth tokens, or public Drive URLs.
3. Book builder edits structured book settings and page composition; it never edits a PDF directly.
4. PDF renderer turns a validated manifest and authorized Drive media into a print-quality PDF. Original photo proportions are preserved unless a layout explicitly opts into cropping.
5. Canonical Drive export maintains one PDF per album. The existing Google Drive file ID is updated in place; a new file is created only when no prior export can be recovered.
6. Book reader opens the last successfully exported PDF. Desktop uses a two-page spread; narrow screens use a single page.

## Data and privacy boundaries

- Original photos and videos remain in each family's connected Google Drive.
- The manifest stores stable Joyfulnest media IDs and presentation metadata only.
- The V2 source endpoint returns Joyfulnest media IDs and a thumbnail-availability flag only. Private Drive file IDs, OAuth tokens, and public Drive URLs are not exposed to the browser manifest.
- The V2 source endpoint is scoped to the authenticated family and selected album, returns approved media only, and signals when its bounded result is truncated. The adapter refuses truncated input rather than silently building an incomplete book.
- Existing legacy photo-order and page-layout settings are translated into the V2 layout vocabulary. Videos enter the PDF as poster images only when a saved thumbnail exists; otherwise they are reported as excluded.
- Album records, media records, and existing Drive folders remain the source of truth during rollout.
- Legacy Memory Book remains available until V2 passes the acceptance checklist.
- Do not delete existing Drive PDFs or source photos during development or rollout.

## Private Memory Book Studio

Open `memory-book-v2/studio.html` from an authenticated Joyfulnest session, or use **Open Photobook Studio** from an album detail. The Studio accepts an album, language, design direction, and paper texture; it does not expose a per-photo picker. It fetches the family-scoped album source, automatically includes every approved supported image and available video poster, preserves stored captions, renders the PDF locally, verifies the PDF, and provides a page-by-page browser preview and download. It never uploads the preview PDF or changes the connected Drive album. The Studio is an isolated development feature until the acceptance checks are complete.

## Album-to-book automation

- The builder takes every approved image in the selected album automatically; there is no per-photo selection step.
- Existing album photo order is respected first, then remaining approved media is appended by capture/creation date.
- Saved album captions are carried onto the corresponding photo. Empty captions remain empty rather than generating invented text.
- Approved video memories are included only when an approved poster thumbnail exists; videos without a poster are listed as excluded.
- Layouts are automatically selected from the complete ordered album set. The language can be supplied as `my` or `en`; Myanmar is the default.
- The fotobuch repository is used only as a design reference. Its source is not copied because it does not declare a license.

## Manifest contract

manifest.js is a pure module with no DOM, network, database, or Drive dependencies.

- createMemoryBookManifest(input) normalizes and freezes the document.
- validateMemoryBookManifest(manifest) reports structural and reference-integrity errors.
- buildMemoryBookPageSequence(manifest) returns the cover-to-back-cover sequence.
- Photo and page IDs must be unique; each photo can be placed once in the page sequence.
- Layout names are an explicit allow-list, and every layout enforces its exact photo count (one, two, three, four, or zero for story pages). The adapter preserves the existing horizontal/vertical two-photo choices and featured-left/featured-top three-photo choices.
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


## Local manifest and adapter tests

Run the pure-module test suite with Node.js:

```sh
node --experimental-default-type=module --test memory-book-v2/*.test.js
```

The 24 automated tests cover manifest immutability, stable page sequence, duplicate/unknown media rejection, exact layout composition, legacy album conversion, photo ordering, Burmese story preservation, video poster handling, image placement, PDF integrity, full PDF generation, and PDF.js rendering of every page.

The Album detail page now includes **Preview new book (V2)**. It reads the family-scoped album source, creates the PDF locally, verifies the PDF with PDF.js, and opens a browser preview. It does not upload or replace any Drive file. The V2 preview remains separate from the existing Read the book and Bind actions.

The V2 source endpoint and adapter are not connected to the production Bind/Read workflow. `renderer.js` now contains the isolated PDF generation engine, 6×8 inch page geometry, premium cover/endpaper treatments, single, horizontal/vertical two-up, featured-left/featured-top three-up, four-grid, and full-bleed photo layouts, original-image embedding, Myanmar text overlays, same-origin family-Drive media loading, and PDF signature/end-marker checks. `verifyMemoryBookPdfWithPdfJs` opens the generated PDF with PDF.js, checks the expected page count, and renders every page at low resolution before accepting the preview/export. The renderer is still not connected to Bind or Drive export; real browser/Drive validation must happen before rollout.
