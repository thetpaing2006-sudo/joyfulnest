# JN-V8-006.4 — Approved feature and interaction recovery

- Approved source: `c26de51f2621e8a0d619315367a4f6059e10bc96`, `design-baseline/manus-preview/`.
- Production parent: `d1a96945552726d7d82d963af2665ec9b86b9a52` (PR #241).
- Scope: opt-in desktop Home `?jnv8=2` only; no redesign.

## Audit

| Approved surface | Production observation | Disposition |
|---|---|---|
| Profile motion row | Removed along with mock profile controls. | Restore exact archived markup and existing styles; device-local `joyfulnest-motion`. |
| Normal/Cinematic | Root always normal; original motion lifecycle and title animation not bound. | Restore archived focus, drift, slow-zoom styling, 8s/10s rotation. |
| Memory slideshow | Two layers retained but simple 8s interval; missing original indicator class and SVG chevrons. | Restore original graphics/timing, decode race protection, manual reset, 25% intersection/visibility/reduced-motion gates; retain real authorized cover IDs and data saver. |
| Profile menu | Native profile/settings/logout bridge retained; expanded state not synchronized. | Synchronize accessible state and keyboard Escape, preserve native controls. |
| Calendar & Upcoming | Actual authorized events bridged; original calendar runtime and upcoming scroll/focus/relative-date presentation not fully ported. | Separate recovery item; preserve existing authorized data filtering. |
| Presence | Real member state bridged; archive presence animation lifecycle omitted. | Review original animation against actual presence and reduced-motion, not mock presence. |
| Living Room preview | Actual shared post data, but archived counts and scroll/detail interactions not fully reproduced. | Counts not present in normal list response; do not fabricate or add unbudgeted API fan-out. Audit native interactions separately. |
| Rooms/Finance/Guest/Mobile | Desktop pilot gates and native controls preserved. Approved desktop top nav was intentionally hidden. | Do not introduce a new nav design; test guest/mobile/native route restoration. |
| Whiteboard, tasks, goals, kitchen vote/spin | Archived examples were prototype local data/actions; production notes/plans use existing services. | Defer unsupported features until genuine capabilities exist. Never import sample family records or prototype write handlers. |
| Full Living Room and mobile design | Prior PR intentionally scoped to desktop Home. | Future phases, not silently treated as complete. |

## Verification and release gate

- Archived stylesheet unchanged; use its existing motion tokens, zoom, lens and chevron styling.
- Preference persists on this device only; no new endpoint, permission, storage or family write.
- Local focused Node tests: 4/4 PASS before workspace disconnected. Candidate reconstructed from verified GitHub production and archival sources; isolated V8 syntax and equivalent four behavior checks passed again.
- Actual Playwright launch blocked by local execution environment. Workspace then disconnected. Updated browser fixture is prepared but not yet executed. Full post-patch Node regression pending.
- **Draft only. Do not merge/deploy before actual browser and full regression pass**, including real desktop controls, themes, language, mobile/guest isolation and visual confirmation.
- Production backend, Worker, migrations, D1, Drive, R2, session/role logic, native routes, deployment workflows and family records must remain unchanged.
