# JN-002.1 — Mobile navigation refinement
Baseline: 87f768ea155a5d01a575c0b1a1dea56178262efc (PR #166). User-reported JN-002 functional UAT: 8/8 pass (family switching, notification open/close, dock destinations, home return, language, theme, scroll header, guest navigation). Desktop screenshot passed visual header checks. Mobile screenshots showed excess header height and individual dock borders. No claim of full visual acceptance.
Expected: compact mobile header with smaller logo and spacing, no nested glass border; responsive wrap retained; single glass dock with no individual borders, active-only highlight, keyboard focus, unchanged destinations and role gating.
Actual: scoped CSS in mobile-viewport.css, cache version updated, source contract added. Desktop and JS/backend unchanged. No preview DB.
Verification: local app and registration syntax passed; source contract runs in CI. Local browser unavailable; mobile visual and regression UAT pending.
Follow-up (not part of this PR): duplicate home heading, timeline pill rows/padding, typography and desktop gaps remain JN-003/004.
