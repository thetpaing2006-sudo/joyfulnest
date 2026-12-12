# JN-001 — Shared UI / CSS audit
Date: 2026-12-12. Baseline: main d9d667b2983d1aded1eb7c01b192b4dff9493053 (merged PR #164).
Status: source audit verified; visual regression pending. Runtime changes: none.
Expected result: evidence-based component ownership, prioritized fixes without altering existing theme, role permissions or mobile behavior.

## Evidence
Local index.html, styles.css and all 12 assets/css stylesheets matched their Git blob SHA at baseline. Inspected stylesheet order and raw selector occurrences; counts are textual, not declarations proven to conflict. Root + asset CSS contains 1,002,258 bytes (including artwork). index.html has 25 inline style blocks / 554 !important occurrences. styles.css 1,658; mobile-viewport.css 1,207; archive-story.css 1,050; portal-appearance.css 420; portal-navigation.css 401; portal-typography.css 301. No browser computed-style inspection performed during this task.

## Cascade map (current order in index.html)
1. styles.css (legacy global foundation), memory-book.css
2. manus-design-tokens.css (existing token and component styles)
3. manus-album-portal.css, joyfulnest-portal-editorial.css, family-space-home.css, room-artwork.css, family-rooms.css
4. portal-navigation.css, archive-story.css, portal-appearance.css, portal-typography.css, mobile-viewport.css
5. Inline style patches interspersed in markup, including late desktop Home and Settings rules.
The repository also contains portal-font-faces.css. It is not directly listed in index.html; actual font loading needs separately verifying.

## Component ownership candidates (not yet migrated)
| Component | Current evidence (files with selector text) | Proposed canonical owner / acceptance |
|---|---|---|
| Top navigation | .dashboard-top-controls in 6 sources; latest inline desktop rules target Home and Settings separately | portal-navigation.css; one compact desktop bell and family selector everywhere, no clipping; mobile retains touch controls |
| Settings card / layout | .family-setting-card in 7 sources, 15 occurrences in appearance alone; grid across 5 sources | scoped settings layout stylesheet or section, appearance supplies surface tokens only; single clean desktop panel and same forms on mobile |
| Profile/photo actions | profile placeholder in 4 sources; space-photo-actions in 3 | shared profile/form component styles; correct avatar sizing and actions without overflow |
| Home panels | .family-home-panel in 5 sources | family-space-home.css; role and layout variants only, no duplicated visual primitives |
| Typography | .card-kicker in 9 sources; portal-typography.css 34 occurrences | portal-typography.css; English/Myanmar hierarchy, normal tracking for Myanmar, legible diacritics |
| Theme tokens | --surface, --ink referenced in multiple sheets; existing token and appearance modules | existing token layer with appearance overrides; retain current approved palettes, no hard-coded new theme |
| Memory cards and navigation | archive-story, album portal, appearance, typography, mobile overrides | existing album/arc styles; same cards for guests and members with authorized actions only |

## Breakpoint risk
Root styles.css alone has width breakpoints from 360px through 1200px. Shared mobile viewport uses 360/760/900px, desktop Home/Settings inline patches start at 1024px. The 901–1023px boundary and transition at 1024px require visual checks; do not replace every breakpoint blindly. Candidate canonical categories: compact mobile, intermediate/tablet, desktop >=1024px; approve exact breakpoints after tests.

## Prioritized implementation slices
1. JN-002: shared navigation baseline, reproduce current controls on Home, Settings, Memories and Living Room before extracting duplicated rules; no unrelated restyling.
2. JN-003: shared typography, buttons and forms; choose tokens based on actual existing light/dark themes.
3. JN-004: card/dialog primitives and Settings/Home layouts; migrate consumers incrementally.
4. JN-005: guest/member parity for authorized cards and mobile behavior; visual + API tests.
These are proposed sequencing, not completed fixes. Test coverage audit (A02) remains an independent Phase 1 work item; no feature expansion.

## Definition of done for each slice
- Capture before/after rendered states at 375, 390, 768, 900, 1023, 1024, 1440px; EN/MY and light/dark; applicable roles.
- Verify no horizontal overflow, clipped text, duplicate navigation, lost focus, broken controls or changed permissions.
- Run existing CI and local fixture tests; no preview database or live writes.
- Record PR, source changes, test evidence, deployment and user acceptance separately.

## Actual change record
This PR documents the audit and updates the master checklist only. No product styles, scripts, backend, database or real family content modified. Expected: production customer experience stays unchanged. Actual authenticated browser layout and computed cascade require a later evidence-based test; no claim of visual acceptance.
