# Family Memories — Manus UI to Joyfulnest API Contract

This document records the verified integration boundary between the Manus editorial Album experience and the existing Joyfulnest Worker.

## Canonical UI and data ownership

- Use the Manus handoff's Kinfolk editorial layout, typography, spacing, colors, responsive behavior, and album/photo interactions.
- Do not use the sample people, sample album names, sample stories, or Unsplash images embedded in the Manus prototype as live family data.
- The Worker and D1 remain authoritative for family membership, albums, photos, captions, dates, Drive folder IDs, and access checks.
- Google Drive remains the family's external media store. The UI must never expose Drive refresh tokens or private Drive file IDs as public image URLs.

## Existing authenticated endpoints

| Endpoint | Response / behavior | UI use |
|---|---|---|
| `GET /api/auth/me` | Authenticated user, family ID/name, role | Authenticated shell and family context |
| `GET /api/family/members` | Active family members from the authenticated user's family only | Family member switcher and family sidebar |
| `GET /api/drive/status` | Connected state, account email, connected date | Storage status and connect prompt |
| `GET /api/memory-albums` | `{ albums: [...] }` scoped to current family | Editorial album collection and album story |
| `POST /api/memory-albums` | Creates Drive folder then D1 album; returns album | Create album flow |
| `PATCH /api/memory-albums/:id` | Updates album name, story, date and book metadata | Edit album details |
| `DELETE /api/memory-albums/:id` | Queues family-scoped album/media deletion | Owner/member-authorized delete flow |
| `GET /api/memories` | `{ memories: [...] }` with short-lived signed media URLs | Gallery and lightbox |
| `PATCH /api/memories/:id` | Updates caption/date/album association | Photo caption and metadata editor |
| `DELETE /api/memories/:id` | Queues family-scoped media deletion | Remove photo/video |
| `POST /api/memories/upload-sessions` | Starts resumable Drive upload | Multi-photo/video upload |

## Verified field mapping

### Album

- `id` → stable album identifier.
- `name` → editorial title.
- `aboutNotes` / `story` / `description` → story copy.
- `momentDate` → date label and year grouping.
- `bookStyle`, `bookConfig`, `preparation` → existing optional book workflow metadata.
- `createdAt`, `updatedAt` → activity/sort metadata.

### Memory item

- `id`, `albumId` → item identity and album membership.
- `fileName`, `mimeType`, `mediaType` → media metadata.
- `caption`, `photoDate`, `createdAt` → lightbox and gallery copy.
- `contentUrl`, `thumbnailUrl`, `viewerUrl` → signed private media routes. These expire after approximately 15 minutes and must be refreshed by reloading the authenticated list.
- `thumbnailDriveFileId`, `viewerDriveFileId`, and other storage IDs are internal metadata only; never render them as public links.

## Security and privacy constraints

1. The client does not submit a family ID to choose which family's data to read or mutate. The Worker resolves the family from the authenticated session.
2. The Worker applies family-scoped SQL predicates to reads, writes, and media delivery.
3. Private media URLs are signed, short-lived paths. Do not copy them into long-lived browser storage or public caches.
4. Creating an album requires the family's Drive connection and creates a corresponding folder in that family's Drive.
5. Portal Google sign-in is a separate identity feature. It must not grant or change Google Drive access.
6. Native apps must use a future mobile session exchange with short-lived access credentials and rotating refresh credentials stored in platform secure storage. Do not place refresh tokens in browser localStorage or embed secrets in the app bundle.
7. Do not use Manus starter Express/MySQL, Manus OAuth, or its sample tRPC router in production. They are not the Joyfulnest backend.

## Current integration code

- `assets/js/portal-api.js` is the shared same-origin API client and response normalizer.
- `app.js` uses it for login, session restore, logout, Drive connection status/start, and Memories/Albums list retrieval.
- `GET /api/family/members` and `JoyfulnestAPI.listFamilyMembers()` provide real active family identities for the Manus family sidebar; the static Manus demo identities must not be shipped as real data.
- The Album collection now renders editorial cards, year filters, search, and a family-member sidebar from authenticated Worker data.
- Album story detail uses current album metadata, a masonry photo gallery, and the existing accessible private-media lightbox.
- The API adapter preserves additional Worker fields used by existing Family Memories and Memory Book workflows.
- `assets/js/portal-api.test.js` tests private media normalization, album mapping, same-origin session behavior, and error propagation.

## Remaining UI migration work

- Complete browser visual QA against the Manus desktop, tablet, and mobile reference.
- Verify album card click/keyboard behavior, year filters, search, family member sidebar, album editing, upload, captions, dates, private-media lightbox, and book export actions against live family accounts.
- Keep the current all-memories feed and video feed functional during the staged portal migration.
