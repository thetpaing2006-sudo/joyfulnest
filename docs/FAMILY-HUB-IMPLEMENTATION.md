# Family Hub Implementation

## Current branch scope

The first Family Hub backend slice supports private, family-scoped text posts.

- Migration: `worker/migrations/0011_family_hub_posts.sql`
- Table: `family_hub_posts`
- `GET /api/family/hub/posts`: returns the newest 100 active posts for the authenticated family.
- `POST /api/family/hub/posts`: creates a 1–5000 character family-only text post.
- Every query is scoped using `session.family_id`; clients cannot select another family.
- The feed joins the author to an active membership, so removed members' posts are not presented as current family content.
- The UI no longer displays static Manus demo posts. It loads real posts and has a working text composer with accessible status feedback.
- Post content is rendered with `textContent`, never as trusted HTML.

## Not yet implemented

- Photo/video attachments.
- 15-minute video validation, resumable upload, streaming playback, and thumbnails.
- Comments, reactions, post editing, and post deletion.
- Guest-specific audience controls beyond the current family-only visibility.

## Media-storage decision required before video implementation

The Family Memories module already stores media in the Family Owner's connected Google Drive and uses album-specific upload sessions. Family Hub video is a separate feed workflow; reusing the Memories album upload route directly would be incorrect.

Before enabling Hub video uploads, choose and test an isolated media design:
- Family-owned Google Drive storage, with a dedicated Hub folder and private range-capable media delivery; or
- Cloudflare R2 for feed attachments, with private object access, family-scoped authorization, and lifecycle/retention controls.

The implementation must support videos up to 15 minutes, interrupted/resumed uploads, private streaming, and family/guest audience permissions without public file URLs. No media storage choice is silently assumed in this branch.

## Migration and release safety

Apply `0011_family_hub_posts.sql` to a staging D1 database first. Do not apply it to production until the staging flow and authorization tests pass and the release is explicitly approved.
