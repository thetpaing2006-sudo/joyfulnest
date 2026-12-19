# JN-V8-006.3 — Desktop Header & Home Bento Integration

**Status: R4 automated tests passed, but owner-provided approved screenshot shows visual non-parity. Visual gate FAIL. No merge or deployment; change integration strategy.**
Design archive: `c26de51f2621e8a0d619315367a4f6059e10bc96`.
Production parent: `6fdc1a106a4c71b7beee2af8e28a8d50eb4e313f`.
Local branch: `feature/jn-v8-006-visual-integration`.

## Scope and preservation

- Existing `?jnv8=1` pilot gate; authenticated non-guest Home at >=1200px only.
- Recovered original header artwork and all eight room illustrations from the approved archive; ten asset files verified byte-for-byte against the archive commit.
- Reparent existing registered selector, profile, sign-out and room controls. Keep original IDs, handlers, session/role checks, data providers and permission-hidden states. Restore the native DOM arrangement when leaving the pilot layout or reducing viewport width.
- Approved 320px / flexible / 268px desktop composition, 24px column spacing, independent columns, 16:9 featured album and six-column Bento.
- Existing real album cover, calendar, meal, member and feed data. No private reference memory photos or fake family records are included in production files.
- No Worker runtime, migration, auth, Drive, R2, D1, recovery, email, app.js or deployment workflow changes. R3 updates only the pre-existing duplicate-merge unit test fixture to import the real V8 helper.

## Intentional differences and pending work

- Growing Together uses the actual calendar route for family plans/tasks, not a nonexistent shared-goals feature.
- Clock uses local device time and the archived landscape shapes; its day/night arc is illustrative, not location-based astronomy. Exact Myanmar calendar/astronomy parity is not yet part of this visual candidate.
- The album card still shows the authorized production cover, not a mocked slideshow. The approved Smart Memory Frame election/transition functionality remains pending.
- Profile settings remain connected to the native profile button and family actions dropdown. This is not yet a verified pixel-identical copy of the approved header.
- The archived preview's sample posts, people, sky simulator and preferences panels are not installed as production functionality. Existing production feed and member data are deliberately preserved.
- The desktop candidate is opt-in and no release flag or production deployment is changed.

## Validation (2026-12-19)

- Both archived source package and production frontend files matched baseline.
- JS syntax and git diff whitespace checks pass.
- Full Node test run: **376 pass, 1 fail**, total 377. Failing existing baseline test: `worker/src/duplicate-memory-merge.test.mjs`, ReferenceError for `remapHubPhotoLinksStatement` in its extracted test handler. Worker source and test are unchanged relative to the production parent. Do not silently dismiss this failure or merge before review.
- Targeted portal UI contract and V8 photo tests: **32 pass, 0 fail**.
- Browser automated UAT fixture created in `tests/jn-v8-006-desktop-browser.cjs`; execution blocked because installed Chrome could not be launched by the coding environment and Playwright's downloaded Chromium is missing. Visual fidelity and responsive restoration are **not yet verified**.
- Offline browser fixture uses synthetic data and blocks all access to production/API in the automated browser runner.

## Next gate

Run the offline browser UAT using installed Playwright/Chrome, inspect the approved archive and candidate side-by-side, check English/Myanmar, light/dark, 1200px and wider, 390px restoration, role isolation and desktop controls. Fix any discrepancies and review the baseline failure before final consolidated commit, PR and merge.

### R1 — Desktop profile menu layering

User browser test reached Sign out, but a Home member card intercepted the click. The inherited `#jnHomeHeaderGroup {display:contents}` rule prevented the desktop sticky header from creating a stacking box. R1 explicitly restores a desktop-only block wrapper with isolated stacking, retains the existing menu and logout handler, and adds a browser regression assertion for the actual pointer hit target. Browser rerun pending.

### R2 — Bento tile bounds

User browser rerun passed the profile-menu interaction and reached the card geometry assertion. The test did not originally identify the specific failed card or metric. R2 confines decorative artwork zoom to an inner clipped layer, makes the original 140px grid row a minimum rather than a fixed ceiling so Myanmar captions can wrap without clipping, and preserves custom image crop behavior. The browser test now reports failing card names, actual dimensions, scroll bounds and caption bounds in both languages. Rerun pending.

### R3 — Offline browser PASS; baseline test repaired

User-reported R2 browser output: four Bento geometry checks PASS at 1440px and 1200px, English/Myanmar in dark mode; real control identity, language/theme switching, responsive restoration and guest isolation PASS in the offline fixture. This validates behavior and geometry, not pixel-level equivalence.

The pre-existing duplicate-memory-merge test extracted a production handler without importing its real `remapHubPhotoLinksStatement` dependency. R3 imports that actual helper (not a stub) and adds assertions for V8 photo IDs, order, captions and family isolation. Worker runtime unchanged. Full Node regression rerun: **377 PASS, 0 FAIL**.

The browser test now checks both light and dark through the actual theme control, at both desktop sizes and languages, and can capture four optional synthetic reference screenshots via `JN_V8_UAT_SCREENSHOTS`. The user subsequently ran the R3 matrix successfully: all eight combinations of 1200/1440px × English/Myanmar × Dark/Light passed, including real control identity, responsive restoration and guest isolation in the offline fixture. Four synthetic screenshots were captured and inspected. The three-column layout, 16:9 memory frame and all eight room cards render without obvious cropping or overlap. These screenshots are not a full localization or production authentication test: the fixture intentionally does not run app.js and supplies synthetic English dynamic text.

### R4 — Visual review: duplicate logo and Light contrast

Screenshot inspection revealed the old production logo displayed beside the approved desktop wordmark/symbol. The earlier hide rule lost to a higher-specificity legacy shared-controls !important rule. R4 strengthens the scoped hide selector, restores the approved archive's adaptive contrast filter mapped to production Light/Dark, and adds browser assertions for the original logo being hidden, approved lockup being present, adaptive contrast, and mobile cleanup. The archive's V7.20 pure-minimal header deliberately has no top-nav; that absence is not a regression. The fixture notification icon now uses the production bell SVG rather than a placeholder. The owner subsequently reran R4: all eight geometry/theme/language combinations passed, including the new single-lockup and adaptive-contrast assertions, native control identity, responsive restoration and guest isolation. No live service changes were made.

### Final automated validation

- R4 owner-reported offline browser matrix: 8/8 PASS, including the R4 visual assertions.
- Final local Node regression run (including Memory Book v2, Worker and pilot tests): **402 PASS, 0 FAIL**.
- `git diff --check`: PASS.
- Worker runtime, migrations, deployment workflows and live family data: unchanged.
- Candidate remains on local feature branch; no push, merge or deployment.

Remaining gate: owner visual approval using the regenerated synthetic preview. Retain the functional differences listed above without claiming pixel-identical recovery or full visual integration. Then prepare a consolidated local commit and PR only against the verified GitHub target. The current local clone's origin is another local clone, not the GitHub repository.

### Standalone Visual UAT preview correction

The owner's first standalone screenshot showed the legacy Home because opening a file directly did not add the HTTP pilot query parameter. The synthetic fixture generator now bypasses that parameter only for the explicitly generated local file and requires the file protocol instead. The actual production adapter retains its original hostname and `?jnv8=1` gate unchanged. Regenerated the standalone preview; owner visual confirmation remains pending.


### Owner visual comparison — integration strategy correction

The owner supplied both the current R4 screenshot and the previously approved desktop screenshot. The R4 native-DOM/CSS adaptation is materially different (Slate Night tokens, greeting structure, celestial/calendar components, memory presentation, member/kitchen/whiteboard/tasks rail and Living Room preview). Automated geometry and native-control tests do not establish approved design parity. The owner clarified the archived local frontend was created to be the actual application frontend, not merely inspiration for a redesign.

Preserve R4 as a validated but non-approved local experiment. Do not continue one-by-one approximations: reuse the archived approved markup, final style cascade, artwork, typography, greeting/calendar/astronomy/motion engines and component behavior as the primary frontend. Adapt only data and action bindings to the existing production identity, authorized APIs, routes and permission checks. Keep production mobile/guest and all Worker/runtime behavior isolated while validating each integration surface. The archived app contains local sample records and mock handlers; these must never enter live family data. Components without corresponding real backend capability must be explicitly identified and safely connected or deferred, never presented as working mock functionality. Require consistent visual comparison using the same viewport and representative fixture state before any further release gate.

### Direct source candidate — D1 (supersedes R4 visually)

The new opt-in route uses `?jnv8=2` at >=1200px for authenticated non-guest Home only. The owner-approved archived Home document is the actual presentation surface in a same-origin iframe, not a recreation via native Home CSS. Source stylesheet ordering and selectors are preserved. Nine archive CSS files match after only stylesheet asset path rebasing; five pure archived engines and both vendor sources/licenses are byte-identical. The live celestial render functions were extracted from the approved app source without its mock family app initialization. Existing approved room artwork and fonts are retained. The bindings supply actual family identity, member presence, authorized cover/album and room photos (including custom crop), calendar events, dinner plans, and real Living Room posts. Production handlers own navigation, notifications, language/theme, logout, permission checks and storage. Guests, mobile, unauthenticated and non-Home screens remain on native production views. The frame is populated only after real Home data has been received for the active identity and removed on session/role changes. Private calendar entries from another member are excluded from the binding snapshot.

Implementation choices and limitations: source markup is sanitized to remove sample family data and prototype handlers. The approved CSS runs in a separate document to avoid the native stylesheet cascade; the iframe requires actual browser validation. Current album IDs are used for the two-layer memory crossfade; this is not the future Smart Memory Frame election policy. Family Notes and Family Plans use actual existing posts and shared calendar plans, rather than pretending separate Whiteboard and Family Tasks services exist. Kitchen Spin and Meal Vote are not implemented by the current runtime and are not presented as working mock controls. Calendar week movement explicitly queries the authorized existing calendar endpoint; Living Room photos use one authenticated post-list refresh on activity change. No new Worker endpoints, migrations, write paths, or storage changes.

- Full local Node regression (after direct integration): 402/402 PASS; JS syntax checks PASS. The archived CSS and engine source retain upstream trailing whitespace and final blank lines intentionally for source fidelity.
- Direct-source browser test: `tests/jn-v8-006-approved-browser.cjs` uses synthetic data and blocks external traffic. Must pass actual browser rendering, native control bridge, role isolation, language/theme and viewport restoration before release. The coding sandbox could not launch Chrome or bind a localhost test server. Owner-run validation requested; no production deployment yet.
- The current clone origin points to a different local clone. Do not push to this origin expecting a GitHub release.

### Direct source browser result and release preparation

Owner-run direct-source Browser UAT: PASS for real control bridge, theme/language, responsive restoration, private event filtering and guest isolation (synthetic offline fixture). Captured candidate screenshot shows the actual archived three-column composition, real calendar/sky presentation, room art, memory frame and rail. Screenshot review found that setting the entire document's language to Myanmar made the archived global `:lang(my)` rule apply Pauklay to English headings. Restore the archived mixed-language behavior by explicitly annotating content language while keeping the English base document content and Myanmar greeting/calendar strings. Close the profile popover when selecting a real action. Added explicit Marcellus/Pauklay and 1200/1440 width assertions to browser UAT; the final owner rerun is requested.

Release contains the direct source pilot only (`?jnv8=2`), not the rejected R4 UI, R4 desktop layout adapter, or R4-only growing tile. Native production app gets two optional data hooks and the existing room client gets one; all hooks are inactive outside the opt-in pilot. The R4 local files remain as an unshipped audit experiment. GitHub `main` was verified identical to the production baseline `6fdc1a106a4c71b7beee2af8e28a8d50eb4e313f`. Final Node regression after release narrowing: 402/402 PASS. No runtime Worker, database, storage, or CI workflow changes.

Final owner-run browser UAT (2026-12-19): PASS on the release candidate, including the new mixed-language font assertions and 1200/1440px viewport bounds. Captured Myanmar Slate Night screenshot matches the approved three-column source layout with fixture data. The light screenshot was captured during the original animated theme transition, so it is not a final settled light-theme visual acceptance image. Confirm the settled Light and Dark views during live pilot UAT. No real family data was accessed during offline testing.
