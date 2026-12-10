# Joyfulnest API — authentication foundation

This Worker is the first backend foundation for the private Joyfulnest family portal.

## Included routes

- `GET /api/health` — non-sensitive health response.
- `POST /api/auth/bootstrap` — one-time first-family/owner setup. Requires the `BOOTSTRAP_TOKEN` Worker secret and succeeds only while the users table is empty.
- `POST /api/auth/login` — email/password login.
- `GET /api/auth/me` — current session identity.
- `POST /api/auth/logout` — revoke the current session.

## Security characteristics

- Passwords are derived with PBKDF2-HMAC-SHA-256 (310,000 iterations) and per-user random salts.
- Session tokens are random, stored only as SHA-256 hashes in D1, and delivered in Secure, HttpOnly, SameSite=Strict cookies.
- Mutating requests require the exact configured `APP_ORIGIN`.
- Login errors do not disclose whether an email exists.
- The first Owner is created only through a one-time, secret-protected bootstrap route.
- No public registration endpoint exists.

## Provisioning checklist

1. Create a dedicated Cloudflare D1 database named `joyfulnest-db`.
2. Apply `schema.sql` to that database.
3. Copy the D1 database ID into `wrangler.toml`.
4. Set the Worker secret `BOOTSTRAP_TOKEN` to a long random value. Do not commit it.
5. Confirm `APP_ORIGIN` exactly matches the deployed Pages origin (scheme + host, no trailing slash).
6. Deploy the Worker, then configure a Cloudflare Pages Service Binding named `API` pointing to the `joyfulnest-api` Worker. The repository includes `functions/api/[[path]].js` as a same-origin proxy, so browser requests remain under the Pages origin. Do not enable wildcard CORS.
7. Set `APP_ORIGIN` to the exact Pages production origin. Test bootstrap once, then remove/rotate the `BOOTSTRAP_TOKEN` secret immediately after the first Owner is created.
8. Test login, `/api/auth/me`, logout, expired sessions, and unauthorized requests before connecting the frontend.

## Important

This is an initial authentication foundation, not a complete production identity platform. Before onboarding real family data, add login throttling / abuse protection, password reset and recovery, invitation acceptance, session management UI, multi-family account selection if needed, and comprehensive authorization checks for every protected data route. Configure scheduled cleanup for expired sessions and add automated security tests.


## Family Memory upload and cache deployment

- Apply `migrations/0007_memory_upload_sessions.sql` to the existing D1 database before testing the resumable upload endpoints. The legacy upload route remains available as a fallback.
- `wrangler.toml` enables Workers Cache. Family image responses use short-lived signed URLs; range-based video responses bypass shared caching. Do not relax the signed URL expiry or change private media to a public Drive permission.
- Confirm the cache with the `Cf-Cache-Status` response header and check cache purge on delete/disconnect.
- Marketplace assets are planned for a separate private R2 bucket named `joyfulnest-marketplace-media`. Do not add the `MARKETPLACE_MEDIA` binding until the bucket exists, and never store Family Memory files in that bucket.
- See [STORAGE-AND-DELIVERY-ARCHITECTURE.md](../docs/STORAGE-AND-DELIVERY-ARCHITECTURE.md) for the full rules and validation checklist.

## Native iPhone photo and video sizes

- The resumable Google Drive endpoint accepts photos up to 25 MB and videos up to 1 GB.
- Files are transferred in 8 MiB resumable chunks. If the browser blocks direct Google Drive upload, it can send each chunk through the authenticated `POST /api/memories/upload-sessions/:id/chunk` endpoint.
- The legacy multipart Worker upload remains a fallback for files up to 16 MB only; larger files use the resumable upload flow.
- iOS `.mov` extension detection takes precedence over a misleading browser MIME type.
## Private family memory book PDF exports

- The browser renders the bound album manifest into a finished PDF using the optimized, private Drive-backed image URLs. The original family media remains in the family's connected Google Drive.
- POST /api/memory-albums/:id/book.pdf validates the PDF signature, album ownership, and active bound-book version, then uploads the export directly into that album's Google Drive folder using the family's Drive connection.
- GET /api/memory-albums/:id/book.pdf streams the current export only to an authenticated member of the owning family. The PDF is not copied to R2 or another central media bucket.
- The album reader renders the saved PDF pages with PDF.js and uses StPageFlip for the physical page-turn effect. The PDF remains the authoritative, pre-bound book content.
- The current export endpoint accepts PDF files up to 40 MiB. Larger books should be split into smaller albums before export.
- Re-exporting a newer bound version replaces the previous PDF in the same family Drive folder. Old exports are deleted only after the new Drive upload succeeds.