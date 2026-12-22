# JN-V8-008C.2-07B — Schema readiness and read-only Gallery integration

Local candidate, applied on top of the **uncommitted 07A checkpoint** only.
No migration, backfill, R2 policy change, production deploy, remote D1, or
GitHub Actions. The six SQL drafts are unchanged.

## Readiness
The existing stage family/origin/account/explicit apex and shared flags remain
mandatory. The exact reviewed SQLite definitions of 12 stage tables, 66 triggers
and 4 explicit indexes (82 objects) are pinned in the new manifest. Each runtime
readiness check compares the SQL, type, name and owning table. Missing, replaced
or even differently formatted definitions fail closed. Legacy unclaimed batches
remain blocked by 07A. No mutable readiness cache, no automatic schema setup.
The fingerprint is a structural baseline, not approval of a real database or
proof that all existing data can be safely integrated. The real D1 schema and
data must be reviewed independently before a migration is authorized.

## Gallery
Explicit UI preview opt-in: `jngallery=1`. Without that URL parameter, there
is no new gallery request or visual change. Existing server stage gates still
apply; no new environment flags are set. Primary family and guest shared-album
views use the existing 07A /album and /album-media read APIs. The server receives
only album and photo IDs, never a client-selected Drive file/account.

The existing album detail includes a separate read-only, EN/MM "Photos from
Living Room" section, with lazy authorized WebP fetches, bounded pages, private
blob URLs and a modal photo viewer. User/family/session changes and navigation
abort and clear the gallery. Access denial clears the section. No new polling.
The existing photo grid, cover, link and book behavior remain unchanged;
shared records are not passed to legacy family_media actions. Existing summary
counts/cover/book/metadata importer are still legacy-only; integrated shared
totals and editing, removal UI, and composer save-to-Memories form wiring remain
follow-up work. The actual Worker still reads the 07A shared-stage object from
Drive, not a new R2 cache.

## EXIF / quality decision (pending separate approval)
The current compressor strips EXIF/XMP/ICC; Living Room transport currently
accepts a 1280px maximum, 200KB target / 250KB cap, metadata-free WebP. The
optional Memories compression uses 2560px and 500KB target / 800KB cap. It
currently replaces the uploaded file when enabled, so raw EXIF is not preserved.
Do not enable a new compressed archival path until the storage policy is agreed.
Proposed: Drive archival master (original or explicit EXIF-preserving compressed
master), R2 sanitized display derivatives, bounded D1 capture metadata, no raw
GPS/EXIF exposed to guests. No photo upload contract is changed by 07B.

## Offline checks
Use Node 26 from the repository root. No remote API required.
```sh
node --test worker/src/hub-device-stage.test.mjs tests/jn-v8-008c2-07b-gallery.test.mjs
NODE_PATH="$HOME/Desktop/Joyfulnest-V8-007-Tools/node_modules" node tests/jn-v8-008c2-07b-gallery-browser.cjs
```
The browser fixture routes all requests in-process and uses synthetic image bytes.
Browser launch must succeed before its result can be considered PASS. No
authenticated physical-device or live Drive testing is included.
