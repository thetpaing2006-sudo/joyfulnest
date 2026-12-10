# Joyfulnest Portal Rebuild — Implementation Baseline

Status: approved direction; development branch only.

## Canonical design source

The Manus handoff at `joyfulnest-family-portal-handoff/` is the canonical visual and interaction reference for the entire portal. Do not reinterpret it using the older provisional palette or typography.

Use the handoff's exact:
- `Playfair Display` display typography and `DM Sans` interface typography.
- Ink, muted-ink, paper, paper-deep, cream, saffron, moss, and line color tokens.
- Editorial spacing, borders, radii, shadows, card behavior, and transitions.
- Album collection, story-led album detail, masonry gallery, photo lightbox, family member switcher, and responsive behavior.

The design system is the visual source of truth for Family Hub, Family Finance, Family Events, personal spaces, account screens, and future modules. Module-specific information density may differ, but the design language must remain consistent.

## Repository findings (main branch baseline)

- Production frontend is currently a static HTML/CSS/JavaScript application (`index.html`, `styles.css`, `app.js`).
- The existing frontend already contains substantial product functionality, including login, Family Hub, Google Drive-backed Family Memories, album editing, and memory-book features. These must be inventoried and preserved during migration.
- The production API is a Cloudflare Worker with D1, same-origin API routing, secure HttpOnly session cookies, family membership roles, and family-scoped authorization.
- The current login foundation is email/password. The Worker already has a central session boundary; future identity providers should resolve to the same internal user and family-membership model.
- The Manus handoff is a React 19 + Vite + TypeScript UI prototype. Its Home page is mock-data driven and has no connected Family/Album/Photo API. Its included Express/MySQL/Manus OAuth starter is not the production backend and must not be copied into deployment.
- Existing Google Drive integration is a separate owner-controlled storage connection. Portal sign-in with Google must never implicitly grant access to a family's Drive.

## Target architecture

### Web client
- Adopt the Manus React/TypeScript UI as the portal presentation layer, preserving the source design system.
- Build it as a static client suitable for Cloudflare Pages.
- Connect it to the existing same-origin Cloudflare Worker API; do not introduce the Manus Express server or a second database.
- Migrate existing product areas incrementally behind stable routes and API contracts. Keep the current production experience intact until each replacement is tested.

### API and data
- Keep Cloudflare Worker + D1 as the shared backend for web and future mobile clients.
- Keep authorization server-side and family-scoped. The client must not be trusted to enforce family or personal-space privacy.
- Keep Google Drive OAuth/storage authorization separate from portal identity.
- Add identity-provider linking only when implementing Google/Apple sign-in: provider + immutable provider subject maps to one internal user. Never use email alone as the account-linking key without a verified, explicit linking flow.
- Preserve secure, HttpOnly web sessions. Design a separate mobile token/session exchange using short-lived access tokens and rotating refresh tokens stored in iOS Keychain / Android Keystore; do not expose web session cookies or refresh secrets to JavaScript storage.
- Version and document API contracts so web and native clients can evolve without breaking one another.

### Mobile readiness
- First ensure every core workflow works at mobile viewport sizes and supports touch, safe-area insets, keyboard behavior, upload progress, and interrupted/resumed uploads.
- Make the web client installable as a PWA where appropriate, but do not treat PWA support as a substitute for native iOS/Android apps.
- Keep business logic and API contracts independent of browser-only UI code.
- When native apps are scheduled, evaluate Expo / React Native against the required native capabilities (Google Drive upload, video playback, notifications, deep links, camera/photo picker, and secure storage). Reuse API contracts, validation rules, types, and design tokens; do not promise that browser components can be reused directly in native UI.

## Non-negotiable product and privacy requirements

- Family Memory originals stay in each Family Owner's connected Google Drive. Do not move them to a central R2 bucket.
- Creating a Joyfulnest album creates the matching folder in that family's Drive. Uploads target the corresponding folder.
- Before Memories use, explain the Drive requirement and that family media remains in the family's own Drive.
- Family Drive connections and all family data remain isolated by family ID.
- Family Hub remains a private family feed and supports videos up to 15 minutes, subject to validated upload/playback limits.
- Family Finance remains named **Family Finance** in the Joyfulnest UI.
- Preserve current user data, feature behavior, roles, invitations, audit trails, and privacy rules throughout migration.

## Delivery sequence

1. **Audit and baseline** — inventory routes, screens, API endpoints, D1 tables, current auth, Drive flows, and existing tests. Record the current production behavior before replacing UI.
2. **Design-system foundation** — bring the exact Manus tokens, typography, layout primitives, and responsive behavior into the production client without changing backend behavior.
3. **Portal shell** — implement the Manus-inspired shared navigation, authenticated shell, family/member context, and mobile navigation.
4. **Family Memories** — connect the Manus album collection/detail/gallery/lightbox UI to the existing real API and Drive-backed data. Replace mock data only after API mapping is verified.
5. **Other modules** — migrate Family Hub, Family Finance, Family Events, and personal spaces one at a time, keeping feature parity.
6. **Identity expansion** — add Google sign-in and later Apple sign-in through provider linking while preserving email/password access and the existing internal user model.
7. **Mobile release preparation** — complete PWA/mobile web QA, then build and test native iOS/Android clients against the same API.
8. **Verification and release** — run type/build/security tests, test role and family isolation, compare desktop/mobile UI against the handoff, and obtain explicit approval before production deployment.

## Implementation progress

Updated 2026-12-10 on `feature/manus-portal-foundation`:

- Completed baseline source audit for the current static portal, Cloudflare Worker/D1, Drive-backed Memories endpoints, and Manus React prototype.
- Added and loaded the canonical Manus token layer. Extended the visual language to the existing login, dashboard, Family Hub surfaces, and Memories.
- Added a same-origin shared API client and migrated auth/session/logout, Drive connection, and Memories/Albums list retrieval to it.
- Added authenticated `GET /api/family/members` for real active family identities.
- Replaced the Album collection cards with Manus editorial cards; added year filters, search, real family sidebar, story-led detail styling, masonry photo gallery, and the existing accessible private-media lightbox.
- Added PWA manifest, app icon, viewport-fit and safe-area preparation.
- Added the first Family Hub backend slice for private family-only text posts, an authenticated feed API, a real composer, and empty/loading/error states. Video attachments, comments, reactions, and the 15-minute streaming workflow remain separate follow-on work.
- Added API and UI contract tests plus manifest checks to GitHub Actions. Latest verified workflow run should be checked on the draft PR before treating the newest commit as green.
- Full desktop/tablet/mobile browser visual QA and live-account end-to-end testing are still outstanding. Do not call the redesign complete until these pass.

## Preview environment isolation

- The production Worker uses the existing D1 database. Do not use that database for branch previews.
- `worker/wrangler.toml` now has an explicit empty `previews = {}` block and a separate `[previews.ai]` binding. Cloudflare Worker Previews do not inherit production bindings; the built-in AI API binding is deliberately enabled, while D1 remains absent until a separate staging database is provisioned.
- The production D1 binding remains top-level only. Never add the production database ID under `[previews.d1_databases]`.
- The failing build log showed Cloudflare running `npx wrangler preview --config wrangler.toml` from the repository root, where that file does not exist. In Workers & Pages → `joyfulnest` → Settings → Builds, keep Root directory as `/` and set the **Preview command** to:
  ```bash
  npx wrangler preview --config worker/wrangler.toml
  ```
- A preview without D1 cannot run authenticated, database-backed API flows. Google OAuth and encryption secrets are also not configured for Preview; provide separate staging values only.
- Before end-to-end preview QA, provision a separate staging D1 database and add it only under `[previews.d1_databases]`. Apply migration `0011_family_hub_posts.sql` and other required migrations to that staging DB before testing. Never copy production Google Drive refresh tokens or production data into staging.
- The Cloudflare build previously failed before it could read the Wrangler config. No production deployment was performed by this work.

## Change safety

- Work on `feature/manus-portal-foundation` until reviewed.
- Do not push changes to `main`, merge a PR, alter production secrets/bindings, run production migrations, or deploy without explicit approval.
- Do not claim a workflow is complete until it has been tested against the real Worker/API and relevant family roles.
- No mock data may be presented as real family data in the connected portal.
