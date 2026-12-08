# Joyfulnest storage and delivery architecture

## 1. Family Memories: owner-controlled Google Drive

Family photos and videos remain in the Family Owner's connected Google Drive. Joyfulnest stores only the family-scoped Drive file IDs, captions, album metadata, MIME types, uploader IDs, timestamps, and upload/session metadata in D1.

- Do not put Family Memory originals into the Marketplace R2 bucket.
- Do not make Family Memory files public in Google Drive.
- Keep the OAuth refresh token encrypted in D1 and keep `TOKEN_ENCRYPTION_KEY` in Worker secrets.
- Every Family Memory API query must remain scoped by the authenticated `family_id`.

## 2. Upload path

The preferred upload path is a Google Drive resumable session:

1. The authenticated browser asks the Worker to create an upload session for one file.
2. The Worker validates file name, MIME type, size, family membership, and selected album; it creates a Google Drive resumable session.
3. The resumable URL is encrypted before it is stored in D1.
4. The browser sends the file directly to the Drive upload URL when the browser permits the cross-origin request. The browser reports transfer progress and can ask the Worker to check the last acknowledged byte range after a connection interruption.
5. The Worker verifies the completed Drive file belongs to the expected Family album folder and matches its expected MIME type and size before creating the D1 media record.
6. If the browser blocks direct Drive upload (for example, due to a browser/network CORS restriction), the frontend falls back to the existing same-origin Worker upload route. The original file is still stored in the connected Family Drive.

The frontend currently processes up to three files concurrently. Photos are limited to 25 MB and videos to 1 GB. Files are sent in 8 MiB chunks (a multiple of Google's 256 KiB resumable-upload granularity). The browser tries Google Drive directly first; if iOS Safari or another browser blocks cross-origin Drive upload, the same chunks are relayed through an authenticated same-origin Worker endpoint. Each chunk is at most 8 MiB, so the Worker relay stays well below Cloudflare's 100 MB Free/Pro incoming-request limit. The old same-origin multipart fallback is retained only for files up to 16 MB. File extension is used to identify QuickTime .mov videos even when iOS reports a misleading MIME type. HEVC playback support still depends on browser/device codec support.

## 3. Private Family Media delivery

Family content uses short-lived, signed media URLs:

- The Worker signs a URL containing the family ID, media ID, media kind, and expiry using a key derived from the existing `TOKEN_ENCRYPTION_KEY`.
- Signed URLs expire after 15 minutes and are scoped to approved media rows in the matching family.
- Full image and thumbnail responses may be cached by Workers Cache for at most 4 minutes. Browser caching is capped at 60 seconds.
- Signed media URL kinds are separated: `image`, `thumbnail`, and `video`. Video URLs always bypass shared caching, including non-Range requests; video Range requests are served privately with `Cache-Control: private, no-store`. This prevents a full video response from colliding with a range-based stream cache entry.
- Deleting an item or album purges its cached media tags. Disconnecting a Family Drive purges the family's signed media path prefix.
- The legacy authenticated media routes remain as fallback routes.

The Worker enables Workers Cache in `worker/wrangler.toml` (requires Wrangler 4.69.0 or newer). Workers Cache is tiered by default, works with Workers on `workers.dev`, and can serve a cache hit without executing the Worker. A custom domain and zone-level Cache Rule are not required for this Workers Cache feature. This is different from the older `caches.default` Cache API, which is local to a data center and does not support Tiered Cache. See Cloudflare's [Workers Cache documentation](https://developers.cloudflare.com/workers/cache/), [configuration requirements](https://developers.cloudflare.com/workers/cache/configuration/), and [Cache API limitations](https://developers.cloudflare.com/workers/reference/how-the-cache-works/).

A signed URL is a short-lived bearer link: anyone who obtains it can request that media until it expires. Do not log signed URL paths or display them in analytics. Browser caches and already-downloaded copies cannot be remotely erased; deletion invalidates the server-side Workers Cache and the browser max-age is limited to one minute.

## 4. Marketplace media: separate R2 storage

Marketplace photos and media are not Family Memories. They belong to shops, products, menus, and promotions, so they will use a separate Cloudflare R2 bucket.

Planned binding (add only after creating the bucket in Cloudflare R2):

```toml
[[r2_buckets]]
binding = "MARKETPLACE_MEDIA"
bucket_name = "joyfulnest-marketplace-media"
```

Architecture rules:

- Keep the bucket private; all writes go through an authenticated Worker route.
- Use D1 shop/product ownership and publication status to authorize uploads and public reads.
- Only media attached to approved/published shops and listings can be returned publicly.
- Use random object keys such as `shops/{shopId}/products/{productId}/{uuid}.webp`; never use a user-supplied filename as the storage key.
- Apply image type/size validation, strip unnecessary EXIF metadata, generate responsive thumbnails, and purge the relevant cache tags whenever a listing is unpublished or media is replaced/deleted.
- Do not copy private family photos into this bucket, even when a family member wants to reuse a photo as a shop image. A separate, explicit publish/copy action and consent are required.

The R2 bucket is an architecture decision only; the live R2 binding and marketplace routes are intentionally not enabled until the shop, product, moderation, and publication data model is designed. This avoids accidentally making private family material public or deploying an unused bucket binding.

## 5. Current implementation / operator checklist

- [ ] Apply `worker/migrations/0007_memory_upload_sessions.sql` to the existing D1 database before using resumable uploads.
- [ ] Deploy the Worker and static frontend from the current `main` branch.
- [ ] Verify upload with a small JPEG, a MOV file, and a video with a network interruption. Confirm each file appears only once in Drive and in the gallery.
- [ ] Inspect a signed image request's `Cf-Cache-Status` header. Expect an initial MISS and then a HIT for the exact same signed URL while it is fresh. Video Range requests should bypass this cache.
- [ ] Delete a test media item and confirm its signed URL stops working after cache purge; verify the browser revalidates within the one-minute browser TTL.
- [ ] Only after the Marketplace schema and shop review process are defined, create the R2 bucket and add the binding above.
