# Joyfulnest project status

## Active execution checkpoint — 2026-12-13
- Current main baseline: PR #191 (`493f3f5d41f52d8b4fd44c7ec475201cd04a6af6`); production browser still showed previous stylesheet version; earlier PR #176 10/10 owner UAT remains accepted. Android launch and Google login/link reported working by owner; JN-004.5/6 remain open as documented below.
- UI execution now follows [UX-ROADMAP.md](UX-ROADMAP.md) in page order. Existing master phases and unaccepted defects remain active. Technical lead inspects and tests first; owner UAT at coherent journey boundaries.
- UX-001 landing: PR #191 merged following passing 16/16 isolated browser matrix and main push syntax checks. Production version and owner acceptance remain pending; no production test writes or preview DB. Read-only signed-in owner page audit recorded in [UX-LIVE-AUDIT.md](UX-LIVE-AUDIT.md). Next UX-002 after verifying UX-001 production release.
- WOW feature backlog (Magic Memory Story, Question, Check-in, On This Day, fictional demo and first-use journey) recorded as proposals only. Implement after relevant core/security gates, not during consolidation.


2026-12-12 | Existing product consolidation; no rewrite.

## Latest accepted checkpoint
PR #176, main merge `d6265d700e750c3762ec4539256462bc8aecdc91`. GitHub CI passed. Product owner reported production UAT 10/10 Pass:
1. Create post
2. Send comment
3. Add/remove reaction
4. Two accounts aggregate correctly
5. Reaction and comment persist after refresh
6. Reading position stable
7. Keyboard leaves input and Send visible
8. Sending preserves scroll
9. Guest shared-post reaction/comment
10. Guest private-post denial

JN-002.4 accepted; no repeat UAT unless regression. Earlier PRs #173–175 remain merged. Broader audit tasks are not automatically accepted.

## Next: JN-003 — Typography, Buttons & Forms
Inspect existing typography scales, Myanmar tracking, control sizing and responsive forms. Preserve approved colors, font selection, navigation, roles and album/viewer styles. Start with scoped shared controls; visual verification required before acceptance. No preview DB or production data writes. See [master checklist](CONSOLIDATION-CHECKLIST.md).

## JN-003.1 UAT — 2026-12-12
PR #177 merged. Owner reports 16/18 Pass; English legibility and compact desktop buttons failed. Additional defects: overlapping controls/inputs and mouse wheel stalls over Hub posts. Myanmar tracking and line-height, mobile controls/forms, guest interactions, navigation, both themes and album regression passed. JN-003.2 scoped recovery: scrolling chain, desktop control/grid spacing and English feed reading hierarchy; CI and targeted production UAT pending. No preview DB or runtime data writes.


## JN-004.1 — 2026-12-13
PRs #178 and #179 merged (main `3a521f2`); JN-003.2/3 visual acceptance not complete. Owner elects to continue with minor visual defects retained in backlog; no blanket acceptance. JN-004.1 first scoped slice: normalize native registration/family selector, profile biography and photo picker bounds; wrap dialog headings and long home-card content; retain original theme, artwork and authorization. Source contract and actual visual UAT required; no database changes.

## JN-004.2 — 2026-12-13
JN-004.1 PR #180 merged (`a06c6a0`), visual UAT pending. JN-004.2 aligns member/guest Home room-card spacing, responsive two-column mobile grids, stretching and text containment, keeping existing artwork and role gating. No runtime JS or DB changes. Source contract and visual UAT required.

## JN-004.3
2026-12-13: PR #181 merged (`0ddd534`), visual acceptance pending. Settings grid now uses border-box bounds, semantic photo-action placement, full-width theme rows, responsive action wrapping. Preserve existing navigation, dialog behavior and permission checks. Source contracts and combined JN-004 visual UAT required; no JS/backend/database changes.

## JN-004 combined UAT and recovery — 2026-12-13
PR #182 merged (`1c7a273`); owner UAT 57/62 Pass, 5 Fail, 0 Pending. Failures: desktop family profile and cover action placement; mobile invitation keyboard and photo picker; guest personal Settings. Additional: mobile selector placement, photo frame clipping, guest profile photos absent. JN-004.4 addresses the five failures and first two additional visual defects. Guest appearance endpoint and member profile photos explicitly deny guest access; do not widen existing privacy policy without a separate scoped authorization design. Retest required. No preview DB or production test writes.

## JN-004.5 — 2026-12-13
PR #183 merged (e6e9b3f). JN-004.4 retest: 4 Pass (desktop profile/cover alignment, invitation keyboard, guest admin denial), 3 Fail (mobile picker scroll, rounded frame, selector wrapping), 2 Pending (guest personal settings desktop/mobile). JN-004.5 targets mobile picker geometry and scroll and single-row selector. Shared personal settings architecture requested; guest-specific UI remains a separate open recovery task requiring role-safe authorization and account photo ownership review. No preview DB or production test writes. CI and device retest required.

## JN-004.6 — shared personal preferences (2026-12-13)
PR #184 merged (0f71fb9). Shared Personal Settings tab for all roles, guest navigation into the existing settings shell; guest sees only personal device language/theme preferences, no private family API requests. Existing member appearance and photo settings retained; guest profile photo and account-wide persistence remain open because current photos are family-scoped Drive assets. No authorization expansion or database changes. CI and combined UAT pending; do not mark JN-004 accepted.

## JN-AUTH-001 — Existing Google identity linking (P0)
Mobile UAT: existing password account with matching Google email could not sign in. Preserve existing user ID, family and role; require verified Google OAuth plus one-time existing password proof, same-origin POST, atomic identity link and audit. No preview database; isolated fixture CI and production UAT required.

## Full-platform upgrade — 2026-12-13
Baseline main PR #196; PR #197 Settings/relationship cleanup open as observed, initial CI #1181 successful. [FULL-PLATFORM-UPGRADE.md](FULL-PLATFORM-UPGRADE.md) captures the supplied product brief, initial live desktop/source findings, priorities and evidence limits. Current scoped follow-up adds ancestry-cycle prevention, isolated in-memory SQL coverage, canonical settings route mapping and expanded responsive CI. Updated CI, visual review, merge and deployment pending. Existing architecture, roles and storage unchanged; no preview or production DB test writes.

## UX-003 selector naming — 2026-12-13
PR #197 merged into main at `22071d4156ed106bffb0ed3e7aefb85c668bf97d` following CI #1182 (JavaScript and browser jobs passed; 24/24 EN/MY light/dark viewport fixtures). Full Settings device visual acceptance, production still served the prior asset versions on read-only reload, and concurrent parent-edit integrity remain open.
Next scoped slice: private household labels and optional nicknames, built on existing D1 app_settings and authenticated active membership; no new schema or storage service. No implied relationship inferred from spouse/gender, name or another family's data. Explicit category is the first layer; automatic verified family-graph links and invitation workflow remain open.

## UX-003.3/4 — private household names and graph-derived defaults
PR #197 public deployment verified: joyfulnest.life served settings-integrity JS asset versions after main CI #1183 passed. PR #198 merged main `b437beba8f414b0d51e643d49839b2ad1a899653`, CI #1184 passed including 24/24 browser scenarios; deployment and real household UAT pending. Viewer-private label and nickname are persisted using existing active-membership-scoped app_settings keys.
Next slice derives defaults from the viewer's own active non-guest home graph, intersecting known person accounts with the owner of already-authorized guest households. Unknown identity or unconfirmed relationship remains acquaintance. Custom category overrides inference and Automatic resets to graph-derived default; nickname preserved independently. No foreign tree data exposed and no new migration. Local Node SQLite: 2/2 tests passed, updated CI pending.
Remaining: explicit invitation relationship metadata, graph links for managed profiles without accounts, full complex-tree layout and profile popup, role-specific Settings visual/device acceptance, concurrent opposite parent edits. No blanket UX-003 acceptance.

## UX-003.4/5 — invitation relationship workflow
PR #198 production asset version verified at joyfulnest.life; PR #199 merged main `b3a6f7be39c959fb80c3e0ddfcd0ac9e5a399bbe` after CI #1186 passed, 24/24 responsive fixtures. Smart default only derives from known home relationships; explicit override and private nickname remain user-controlled.
Invitation slice: use canonical managed-profile validation and existing profile claim, commit new profile, reciprocal relationship edges and invitation in one D1 batch. Optional additional parent only with explicit selection. Reject unrelated-family parent ID and duplicate unlinked profile by email; existing renew/claim workflow preserved. A revoked invite retains its managed profile, disclosed in UI. Isolated Node SQLite tests 3/3 (including simulated invitation insertion failure rollback and actual approval handler linking existing profile). Concurrent duplicate invitation creation still warrants database-level guard; real device and updated browser fixture CI pending. No schema changes, production/preview DB test writes or role expansion.
