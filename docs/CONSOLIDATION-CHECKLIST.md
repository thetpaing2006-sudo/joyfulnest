# Joyfulnest consolidation — master checklist

## Active execution checkpoint — 2026-12-13
- Current production baseline: main through PR #190 (`e0d294c86c3c8c4255538c5cc30860ee0c5ced02`); earlier PR #176 10/10 owner UAT remains accepted. Android launch and Google login/link reported working by owner; JN-004.5/6 remain open as documented below.
- UI execution now follows [UX-ROADMAP.md](UX-ROADMAP.md) in page order. Existing master phases and unaccepted defects remain active. Technical lead inspects and tests first; owner UAT at coherent journey boundaries.
- UX-001 public landing: production visual audit completed; draft PR #191 contains scoped layout/CTA/readability changes. Initial syntax checks passed on first commit only; updated CI including isolated browser regression is pending. Visual acceptance, merge and deployment NOT yet complete. No production/preview DB use. Next UX-002 only after UX-001 release gate.
- WOW feature backlog (Magic Memory Story, Question, Check-in, On This Day, fictional demo and first-use journey) recorded as proposals only. Implement after relevant core/security gates, not during consolidation.

Baseline: main `969f13d4cb212b0c254da9f24a7abe6bc509ed77` (PR #163), 2026-12-12.
This is the active delivery checklist; older plans are historical where they conflict. No rewrite. Pause feature expansion while stabilizing core journeys. Product owner accepts customer experience; technical lead owns consistency, security, verification and deployment.

## Status and evidence
Pending = not inspected; In progress = actively investigated; Needs fix = observed defect or gap; Verified = explicit test evidence; Accepted = product owner acceptance in production. Build success alone is not visual or functional acceptance. Record PR, test evidence and remaining limitations for each item.

## Current checkpoint — 2026-12-12
Historical baseline PR #163 is not the current release. PR #176 merged as `d6265d7`; owner production UAT recorded 10/10 Pass on 2026-12-12.

| Task | Evidence | Status |
| --- | --- | --- |
| JN-001 | PR #165 source audit | Verified source inventory; visual audit pending |
| JN-002 | PR #166; owner UAT 8/8 pass | Verified functional navigation |
| JN-002.1 | PR #167; mobile UAT 25/32 pass | Seven failures tracked |
| JN-002.2 | PR #168; feed, four Settings sections and two regressions passed; reading stability and comment keyboard initially blocked | Seven retest passes, two superseded by JN-002.3 |
| JN-002.3 | PRs #169–174: post interactions, guest recovery, scoped shared photo access, guest settings, language/card artwork | Merged; final card fix user confirmed working; targeted interaction regression accepted in JN-002.4 |
| JN-002.4 | PR #176; owner production UAT 10/10 Pass | Accepted |
| JN-003 | Typography, buttons and forms — scoped shared-control foundation | In progress |

Earlier JN-002.3 UAT flagged multi-member reaction persistence and mobile reading/keyboard stability; do not mark these passed without explicit later evidence. Guest final recovery reported shared photo viewing, return to Living Room, private album denial and shared-photo access despite private album all passed. Home card artwork follow-up #174 reported working by owner. Preserve these results; do not request a full repeat UAT unless a regression requires it.

Next: JN-003 typography, buttons and forms; see [PROJECT-STATUS.md](PROJECT-STATUS.md). JN-002 recovery acceptance is closed; broader visual and security audits remain open.

## Phase 1 — audit
- [x] Pin baseline and verify build checks (GitHub JavaScript + Cloudflare Workers Builds success).
- [x] Initial source inventory and risk triage: [audit findings](CONSOLIDATION-AUDIT.md).
- [ ] Complete actual desktop/mobile screen inventory and reproduce reported defects (no production data edits).
- [x] Map current CSS cascade and shared component ownership candidates: [JN-001 work record](JN-001-SHARED-UI-AUDIT.md). Source inventory verified; computed styles and visual acceptance remain pending.
- [ ] Reproduce cascade conflicts using browser fixtures before consolidating each component.
- [ ] Audit existing role/API enforcement and tenant isolation; reconcile historical docs.
- [ ] Inventory existing tests and run isolated fixtures; identify recovery gaps.
- [ ] Agree prioritized fixes and acceptance criteria; no feature expansion.

## Phase 2 — shared design foundation
- [ ] Review established tokens, typography and palette; preserve Warm Premium identity.
- [ ] Establish canonical buttons, icon buttons, cards, inputs, dropdowns, dialogs, status states.
- [ ] Establish desktop and mobile layout/navigation patterns with accessible focus/touch controls. [JN-002 shared navigation](JN-002-SHARED-NAVIGATION.md): functional UAT 8/8 passed; desktop header visual passed; mobile refinement [JN-002.1](JN-002-1-MOBILE-NAVIGATION.md) implemented, UAT 25/32 (Home 7/7); seven Hub/Settings failures tracked in [JN-002.2](JN-002-2-MOBILE-SCROLL.md), retest recorded below.
- [ ] Ensure Myanmar and English plus light/dark variants.
- [ ] Document component ownership and add regression checks before broad rollout.

## Phase 3 — core journeys (each requires desktop/mobile, EN/MY, light/dark and applicable role checks)
- [ ] Landing, login, registration, waiting lobby.
- [ ] Family Selector and invitation entry; no automatic confusing guest modal.
- [ ] Home and navigation; no duplicate greetings or placeholder cards.
- [ ] Settings; compact desktop, relationship dropdown and viewer-relative popup.
- [ ] Living Room; shared post cards, reactions/comments.
- [ ] Memories; same album cards for guests and members, authorized upload/delete, media viewer.
- [ ] Calendar, Kitchen, personal rooms, notifications; verify actual integrations and empty states.
- [ ] Family Finance; hide unconnected summaries, verify external boundary.

## Phase 4 — security
- [ ] Role matrix Owner/Admin/Adult/Child/Guest, default-deny API and cross-family access tests.
- [ ] Guest visiting UX, explicit sharing, collaborative albums, own-content deletion, notification eligibility.
- [ ] Relationship privacy; ownership request/recovery and race conditions (automatic 30-day transfer not assumed implemented; requires safe policy validation).
- [ ] Session, invitation, OAuth/Drive, media proxy authorization.

## Phase 5 — reliability / performance
- [ ] Drive upload/retry/reconnect, cache misses, partial failures, idempotency and deletion recovery.
- [ ] Notification outbox and Durable Object delivery/recovery.
- [ ] Measure performance and infrastructure costs; avoid unnecessary new services.

## Phase 6 — production readiness
- [ ] Automated API/contract and browser regression; fixture-only write tests.
- [ ] Verify builds, production read-only smoke checks and actual user acceptance.
- [ ] Record rollback path and unresolved defects before release.

## Working agreement
One scoped PR at a time; inspect existing behavior first. No preview database use: preview currently points at production D1. Never run data-writing tests against either environment. Use isolated in-memory/local fixtures only, no real family data. Build checks may run without database access. Merge verified changes to main; check production deployment. Do not delete real test-looking content without explicit approval. Update checklist and findings with each PR.


## JN-003.1 UAT — 2026-12-12
PR #177 merged. Owner reports 16/18 Pass; English legibility and compact desktop buttons failed. Additional defects: overlapping controls/inputs and mouse wheel stalls over Hub posts. Myanmar tracking and line-height, mobile controls/forms, guest interactions, navigation, both themes and album regression passed. JN-003.2 scoped recovery: scrolling chain, desktop control/grid spacing and English feed reading hierarchy; CI and targeted production UAT pending. No preview DB or runtime data writes.

JN-003.3: Desktop Settings return action reported missing. Existing breadcrumb hidden globally and floating dock hidden by desktop Settings layout; restore only the existing desktop breadcrumb, preserve unsaved-change guard. CI and targeted UAT pending.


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
