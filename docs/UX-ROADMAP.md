# Joyfulnest — mobile-first customer journey and WOW backlog

Decision 2026-12-13: continue the existing portal, page by page. Preserve its identity, permissions and production data. No rewrite; no preview database. This is the execution order for the master consolidation checklist, not a reset or a replacement of the earlier UAT evidence.

## Delivery rules
- Inspect actual UI and current source before changing. For private screens use a user-authorized browser session; never collect or store passwords. Use fixture accounts/data for write tests; do not submit real changes in production during audit.
- Owner-facing UAT at the end of a coherent journey, not on every patch. Capture visual evidence (320/390/768/1366 px; EN/MY; light/dark; real-device follow-up when needed). Verify role/feature regressions. Automated checks do not substitute for visual review.
- Work in one scoped PR at a time. Prefer canonical components and remove conflicting rules; protect approved artwork, typography, theme, existing successful interactions and mobile safe areas. Document expected outcome, test results, PR, production deploy and remaining bugs.
- Read from production only to inspect; test all mutations with isolated fixtures. Merge only verified changes. No irreversible production data operation without explicit approval.

## Core journey order
| ID | Scope | Acceptance focus | Status |
|---|---|---|---|
| UX-001 | Public landing | clear join/login, compact header, responsive sections, app install, navigation | PR #191 merged; 16/16 offline browser matrix; production landing confirmed |
| UX-002 | Login, registration, waiting lobby | account linking, password reveal, clear next step, no loops | PR #193/#194 merged; user accepted auth UI; production verification pending |
| UX-003 | Family Selector | one familiar selector, separate invitation interaction, guest vs member entry | candidate: scoped selector UI and fixture checks; CI and production UAT pending |
| UX-004 | Family Home | clear hierarchy, compact nav, consistent cards, viewer-relative family | pending |
| UX-005 | Living Room | composer, feed scroll, comment keyboard, reaction consistency | pending; preserve JN-002.4 accepted behavior |
| UX-006 | Memories album list | album-first guest/member UI, cover images, empty states | pending |
| UX-007 | Album detail and viewer | story, photo/video viewing, return to original position | pending |
| UX-008 | Upload | existing/new album, collaboration, duplicate protection, progress and recovery | pending |
| UX-009 | Calendar | event flow, guest invitations, mobile layout | pending |
| UX-010 | Dining/Kitchen | meal plan, grocery workflow, useful empty state | pending |
| UX-011 | My Family and relationships | relationship dropdown, viewer-relative display, biography popup | pending |
| UX-012 | Personal Spaces | ownership, child privacy, mobile navigation | pending |
| UX-013 | Settings | shared personal settings, picker crop/scroll, compact desktop, permissions | pending; JN-004.5/6 open |
| UX-014 | Notifications | deep links, unread/read and guest eligibility, failure recovery | pending |
| UX-015 | Guest family visit | permitted content only, same cards, interactions, own deletion, collaborative upload, access revocation | pending |
| UX-016 | Finance | external boundary and useful integrated states only | pending |

All journeys review: simple/useful/delightful/trustworthy, touch targets and keyboard, page scroll, loading/empty/error/success, theme/language, permission boundaries. Design tokens: established warm palette and typeface choices; 4/8/12/16/24/32px spacing; responsive 44px minimum primary mobile touch targets; consistent card, button, form and dialog semantics. Check font implementation first rather than overriding globally.

## Hook features — after core consolidation and security gates
These are product proposals, not implemented functionality. Keep existing architecture (Workers/D1/DO, Drive primary storage, R2 photo cache); no new infrastructure by default.

| ID | Feature | Priority and first MVP | Privacy/cost guard |
|---|---|---|---|
| WOW-001 | One-click Magic Memory Story / Postcard | Signature feature: reuse existing album/Memory Book work, selected photos + album title/story/date → browser-rendered curated story or postcard; preview before share. Evaluate actual V1/V2/V3 first. | Private default, consent to share, explicit selection, revocable/time-limited scoped link if external sharing is implemented, no public Drive URL; check every media request. No paid AI or video rendering required initially. Original/licensed audio only, optional muted by default. |
| WOW-002 | Family Question of the Day | Quick win: localized curated prompt of the day; existing Living Room interaction model, optional one-line response | No external AI service, private family only, guest excluded unless explicitly shared; avoid pressure or sensitive prompts. |
| WOW-003 | Family Check-in / Mood | Quick win: opt-in status presets, own status only, clear/reset and expiry | No GPS, background tracking, or guest visibility by default; child privacy, no precise school/location; no push spam. |
| WOW-004 | On This Day | Indexed existing imported album moment dates, optional EXIF capture date where available, graceful fallback | Respect drive.file authorization; never scan unrelated Drive files. Avoid misleading dates and provide hide/skip for sensitive memories. |
| WOW-005 | Interactive sample family | Public demo with fictional sample content and no sign-in; simple read-only preview of family moments and memories once core cards are stable | No real family content, no writes, no account needed, no fabricated claims. Reuse same design components. |
| WOW-006 | First five minutes | Friendly optional setup steps, first album/photo and first invite; dismissible and resumable | No invasive prompts or dark patterns; onboarding and sharing permission boundaries remain separate. |

Proposed rollout: first-time experience and demo as the acquisition surface; Magic Memory Story as the signature differentiator after Memories security/UX gate; Question and Check-in as low-cost recurring engagement; On This Day after date correctness and access rules. Evaluate time-to-first-use, successful story creation, voluntary return, sharing/revocation correctness, loading performance and infrastructure costs using privacy-preserving aggregate metrics only if explicitly implemented.

## Live audit and release evidence
See [UX-LIVE-AUDIT.md](UX-LIVE-AUDIT.md) for PR #191 test results and read-only production owner walkthrough. Observations do not constitute acceptance.

## Existing open issues to carry forward
- JN-004.5 mobile photo picker frame/scroll and selector layout require actual retest; JN-004.6 shared personal account preferences/profile photo ownership incomplete; Guest admin denial previously passed.
- Desktop English/button fixes and scroll regression previously tested only where recorded. No blanket acceptance.
- Android UAT: user reports Xiaomi Pad 5 app opens after fix and Google login success after existing-account linking. User confirmed password login/link recovery; do not re-test with real credentials automatically.
- Owner transfer/recovery: design safe request/accept or audited recovery; do not automatically transfer after 30 days without policy validation, notifications and reauthentication.
- Preserve security matrix, storage cache policy, outbox recovery, collaborative permissions and all unfinished checklist phases.

## UX-003.1 relationship audit (2026-12-13)
- Existing family-person graph and viewer-specific labels are family-local by design; /family/relations excludes guests. /auth/families returns membership IDs, names and roles only. Do not expose another household's private tree or infer kinship from membership, names, age or gender.
- Existing resolver handles direct and bounded multi-hop paths; target profile gender and birth dates specialize display, custom viewer labels override defaults. Equal birth dates now have unknown seniority rather than younger. Unknown profile attributes remain neutral.
- Selector UI refinement: transparent heading, matching invitation controls. Pending CI and visual acceptance.
- Remaining cross-family integration: explicitly authorized link between a viewer's own relationship graph and a visited household, viewer-private household nickname, invitation/manage-member editing and fallback acquaintance label. Reuse verified family-local edges wherever possible; design explicit link and persistence before implementation, with access-revocation and cross-family isolation tests. Do not treat a family-local person label as a household identifier. No production migration or preview DB testing performed.

- Parent linking defect: relationship manager now offers optional explicit second parent when setting a child relationship. Backend validates both parent IDs inside the active family, writes reciprocal edges in one batch, and rejects conflicting additional-parent relationships. A spouse of a parent is not automatically treated as a parent. In-memory integration tests cover reciprocal and foreign-family denial. CI and real family tree UAT pending; no existing records changed. Cross-household integration remains outstanding.

## UX-003.2 visual tree first slice
- Read-only private-family viewer dialog, existing authorized member avatar images or initial fallback, viewer-relative labels, generation rows, confirmed parent/spouse connectors only. No guest access added. Existing relationship editor remains separate. Responsive overflow container; rendering and browser geometry not yet verified.
- Remaining: profile popup integration, zoom/fit and focus navigation, explicit arrow endpoints/legend, complex family layout, authenticated isolated browser fixtures, cross-family links and nickname persistence. Do not mark complete until verified.
