# JN-V8-006.7 — Approved Home audit and local right-rail recovery

Approved baseline: `c26de51f2621e8a0d619315367a4f6059e10bc96`.
Production baseline: `3da73f091a31d01354587dfa0b75a12f9673999e`.
Local batch includes PR #244 candidate; no additional GitHub push or deployment.

| Area | Audit outcome / local disposition |
|---|---|
| Left column | 360 greeting library, celestial timing, lunar calendar, Today aura, actual agenda and personal tasks recovered in V8-006.5. |
| Memory | V8-006.6 restores actual album title with gold second line, honest metadata, credit for matching activity only. Daily featured album exists; full Memory Election Engine V2 remains separate. |
| Family | Original four-row preview, actual total/online counts, presence-engine.js restored byte-identically; no fake presence. Member rows link to existing Our Family route; no new profile backend. |
| Kitchen | Archived shortcut icons/layout restored. Shopping connects to the real grocery section. Meal time only from matching shared calendar meal with unambiguous HH:MM; no guessed time. Spin and Meal vote are visibly unavailable (prototype-only, not implemented). |
| Whiteboard | Actual native "Write a note" uses Living Room text-only posts; use existing list response and composer. Media posts excluded; independent whiteboard remains pending. |
| Family Tasks | Only shared calendar events of type task, not unrelated plans or personal tasks. Native calendar task filter. No invented completed state/checklist or assignment backend. |
| Feed | Real authorized three-post preview and native post route; independent full approved Living Room UI, interaction counts, and mobile redesign remain separate phases. |
| Header / rooms | Native family selector, notifications, profile/settings/logout, room routes, desktop/guest/mobile gates preserved. Prototype time simulator remains hidden intentionally. |
| Photos | Google Photos Quick Import (user-selected photos through existing upload pipeline) is V8-008, not a change to storage architecture. |

No Worker, D1, Drive, R2, permission, API endpoint, family record changes or additional Home network requests. Original archived stylesheet is unchanged; integration styles only for unavailable controls and focus. Changed script/document cache version keys together. New native room options are opt-in and use existing data and handlers.

Release gate: local full regression + owner offline browser fixture + one consolidated candidate diff, then one PR update and required CI; production visual UAT after deployment. No GitHub workflow or branch protection changes.

Local validation: 414/414 Node regression tests passed. Owner reported PASS for the isolated Mac browser fixture covering the consolidated right rail, memory, greeting/clock/calendar, real control bridge, themes, language, motion, responsive and private/guest isolation. Production deployment and visual UAT remain pending required CI.
