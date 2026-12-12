# Initial baseline audit (2026-12-12)
Scope: repository tree at `969f13d4cb212b0c254da9f24a7abe6bc509ed77`, selected documentation, CI, Worker config and current UI source. This is a source-level first pass, not a live authenticated UI or full security audit.

## Findings and priority
| ID | Severity / status | Evidence | Next step |
|---|---|---|---|
| A01 | High / Needs fix | Root styles.css plus assets/css total 1,002,258 bytes across 13 CSS files; index.html includes 25 inline style blocks, 554 !important occurrences; styles.css contains 1,658. | Map cascade, token ownership, selectors and responsive overrides; avoid blanket cleanup. |
| A02 | High / Needs fix | CI runs syntax, portal API and UI contract tests, PWA and Memory Book V2 checks; no browser visual regression step and no Worker test-suite execution step in the workflow. | Review existing Worker tests and integrate safe fixture-only tests; add browser regression cases after establishing fixtures. |
| A03 | High / Needs fix | worker/wrangler.toml preview D1 binding shares production database. | Do not use preview DB; avoid any live writes; local isolated fixture strategy. |
| A04 | Medium / Needs fix | README describes Pages + separate API + primary R2; current config serves static assets from one Worker, D1, private photo cache R2, Durable Object, Google Drive integration. Historical family-space doc says directory-only guests; newer guest implementation/tests exist. | Reconcile live architecture and permission matrix after code audit; never assume old documentation is current. |
| A05 | High / Pending verification | Reported desktop oversized controls, settings layout, guest selector/album cards, relationship editing. PRs #159–163 addressed some reported symptoms; actual authenticated screenshots and role behavior not independently verified. | Reproduce core journeys against approved accounts, record screenshots/test cases; do not mark Accepted from build alone. |
| A06 | Medium / Pending verification | Existing UI sources include app.js (332,414 bytes), separate room, appearance and registration modules, plus legacy handoff design system. | Identify reusable primitives and canonical code paths; avoid new framework or wholesale rewrite. |

## Existing implementation inventory
Source evidence, not confirmation of runtime correctness:
- Auth/onboarding/selector/settings: app.js, assets/js/registration.js, worker/src/registration.js, family-persons.js.
- Home/navigation/themes: index.html, styles.css, assets/css/*, portal-appearance.js, portal-copy-catalog.js.
- Living Room, room features and events: room-client.js, worker/src/family-rooms.js, hub-live.js, event-engine.js.
- Memories/guest sharing and storage: worker/src/index.js, memory-interactions.js, memory-metadata.js, drive-budget.js, photo-r2-pilot.js; memory-book-v2 and v3 lab.
- Existing regression files cover guest albums, guest post deletion, ownership request, onboarding, registration, memory regressions, spaces, Drive pool, budget/recovery, storage audit, notifications/event engine, live routing. Review their coverage before claiming verification.
- Existing design references: joyfulnest-family-portal-handoff/DESIGN_SYSTEM.md, RESPONSIVE_DESIGN.md, assets/css/manus-design-tokens.css. Reuse existing identity, not an imported clone.
- Production baseline checks: JavaScript success; Cloudflare Workers Builds success. No preview database accessed.

## First task after this record
Audit shared UI cascade and test coverage (A01/A02), then fix one verified root cause at a time. Prioritize authentication, family isolation and navigation correctness over cosmetic polish. Keep roadmap and acceptance evidence in the master checklist.
