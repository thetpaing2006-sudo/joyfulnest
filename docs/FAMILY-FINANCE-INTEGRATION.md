# Family Finance Integration

## Existing product retained

The Family Finance module reuses the existing Sayin Expense Tracker rather than rebuilding its finance logic or moving its data.

- Repository: `thetpaing2006-sudo/sayin-expense-tracker`
- Existing frontend: static HTML/JavaScript in `frontend/index.html`
- Existing backend: Cloudflare Worker (Hono) in `src/index.ts`
- Existing data: Sayin's own D1 database and workspace model.
- Existing auth: Sayin bearer session token stored in its own origin's localStorage.
- Existing finance capabilities, workspaces, transactions, categories, pools, wallets, reports, and settings remain in the Sayin app.

The Joyfulnest-visible module name is **Family Finance**. The existing Sayin codebase and backend are preserved as the implementation source.

## Portal integration

- Joyfulnest's dashboard Family Finance card opens a dedicated Family Finance page.
- That page embeds the existing Sayin Pages frontend at `https://family-expense-portal-ui.pages.dev/?embed=joyfulnest`.
- The embed mode adds a scoped Manus design theme and changes the visible heading to Family Finance.
- Standalone Sayin remains unchanged when the `embed=joyfulnest` query parameter is absent.
- The module uses its existing API and D1 workspace data; Joyfulnest does not copy or duplicate financial records.
- The iframe is loaded only when the member opens the Family Finance module.

## Authentication state

For the first integration slice, Sayin's existing authentication remains intact. If the browser already has a Sayin session on the Sayin Pages origin, it can be reused. Otherwise the member signs in with their existing Sayin account inside the embedded module.

The current embed handshake sends only the Joyfulnest user ID and family ID (not a session token). Sayin waits for this parent context before restoring its local session and binds its stored Sayin token to that user/family context. A context change clears the previous Sayin token and workspace selection; Joyfulnest logout sends a logout message to the iframe. This prevents one family member on a shared device from inheriting another member's embedded finance session.

A seamless Joyfulnest-to-Sayin SSO flow is a separate future step. It must use a short-lived signed identity ticket, explicit account linking, replay protection, and the existing Sayin workspace authorization. Do not auto-link accounts based only on matching email addresses, and do not expose either app's session token to the other app's JavaScript context.

## Mobile and privacy

- The embedded module is responsive and uses safe-area-aware sizing.
- The Sayin API continues to enforce its own workspace membership checks.
- The Joyfulnest Family Finance page does not accept a client-supplied workspace ID as authorization.
- Finance data stays in the existing Sayin D1 database; Family Memories media stays in the Family Owner's Google Drive.

## Sayin embed preview

The current Sayin branch preview is:
`https://feature-joyfulnest-family-fi.family-expense-portal-ui.pages.dev/?embed=joyfulnest`

It is a frontend preview only and still points to the existing Sayin API. Do not sign in or enter live finance data in this preview until a separate staging API/database is configured.

## Current branch work

- Joyfulnest: `feature/manus-portal-foundation`
- Sayin: `feature/joyfulnest-family-finance-embed`

Both changes are development-only. No branch has been merged and no production deployment has been requested or performed by this integration work.
