# Memory Book V2

This folder is the isolated V2 foundation. It is intentionally not loaded by the production UI yet.

## Product architecture

1. **Album Builder** — edits story, cover, theme, photo order, captions, dates and page layouts. It edits a structured album document, never the PDF directly.
2. **Book Manifest** — a versioned, deterministic description of the finished book. It contains album metadata and ordered page descriptors, but no private photo bytes.
3. **PDF Renderer** — turns the manifest and authorized Drive media into a print-quality PDF. Original photo proportions are preserved; no forced crop.
4. **Canonical Drive Export** — one PDF per album. The Worker updates the existing Google Drive file ID; only the first export creates a file. The canonical file is named `<Album name> - Memory Book.pdf`.
5. **Book Reader** — reads the saved PDF through PDF.js and a page-turn engine. Desktop uses a two-page spread; narrow screens use a single page.

## Data and privacy boundaries

- Original photos and videos remain in the family's connected Google Drive.
- The manifest stores references/metadata only; it must not copy media into a central storage bucket.
- Album Builder, Renderer and Reader are separate modules with explicit inputs and outputs.
- Legacy Memory Book remains available until V2 passes the acceptance checklist.
- Do not delete existing Drive PDFs or source photos during rollout. Old generated PDFs can be cleaned up only after the canonical export has been verified.

## Canonical PDF upload contract

`POST /api/memory-albums/:id/book.pdf` accepts the finished PDF and the active manifest version.

- If preparation metadata contains `pdfExport.fileId`, update that Drive file in place.
- If metadata is missing, recover a prior Joyfulnest export using Drive `appProperties` (`joyfulnestAlbumId` and `joyfulnestExport=memory-book`), then update it.
- Create a Drive file only when no previous export exists.
- Persist the same Drive file ID after successful upload.
- A stale manifest version must be rejected.
- Never delete source JPEGs as part of PDF replacement.

## V2 acceptance checklist

- [ ] Existing albums and media remain unchanged.
- [ ] Burmese captions/story render without clipping or broken grapheme clusters.
- [ ] Long cover titles wrap at word boundaries and never split a Latin word mid-word.
- [ ] Photos retain their full aspect ratio unless a layout explicitly defines a crop.
- [ ] Cover, endpapers, story pages, photo pages and back cover have deterministic page order.
- [ ] PDF is valid, readable by PDF.js and downloadable.
- [ ] First export creates one canonical PDF.
- [ ] Second and later exports preserve the same Drive file ID and update its content.
- [ ] Read action opens the last successfully saved PDF, including while a newer draft is being prepared.
- [ ] Desktop spread and mobile single-page reader both work.
- [ ] Legacy UI is not removed until all checks pass.

## Rollout

V2 is developed on `feature/memory-book-v2`. Do not merge the new upload behavior into production until it has been tested against a real connected Drive account and a disposable test album.
