# JN-V8-006.5 — Approved Left Column Recovery

Reference: approved archive c26de51f2621e8a0d619315367a4f6059e10bc96; production base 1d5d65c4145cb5f9189da160a7f54a4a7a051f58 (PR #242).

## Diagnosis and recovery

- Greeting Library and selector were already byte-identical to archive: all 360 bilingual entries (3 role groups × 4 periods × 30 daily choices). Do not replace them with new copy. Retain original role, day and period selection; initialize live minutes and avoid unnecessary repeated DOM recreation.
- Recover original live-clock minute-aligned scheduling, visibility/page lifecycle and location refresh. Astronomical labels change automatically by solar altitude/time, independent of fixed Light/Dark mode.
- Recover archived calendar-runtime.js and upcoming-engine.js template and interactions: Today silk aura, week navigation, separate Myanmar lunar phase/number, lunar month and agenda date, appointment rows, calm empty state, relative-date upcoming list and scroll focus.
- Replace the archived preview store with read-only real data from the existing native room client. Today's agenda includes real family/shared and own private calendar events and incomplete own personal tasks due that date. Other members' private items and completed tasks are excluded. Shared Upcoming never includes private tasks/events. The native Calendar form opens at the selected date.
- Native desktop-pilot initial calendar range starts on Monday of the current week and ends today + 6 days: same authenticated request, no extra endpoint or write; retrieve missing weeks on demand and deduplicate covered/pending requests. No new personal/task API calls. Native non-pilot/mobile/guest range unchanged.
- Source/CSS of other approved surfaces retained. No Worker, D1 schema, permissions, Drive, R2, family data or backend changes. No mock family events.

## Validation before merge

- Source hashes for greeting library/engine match the approved archive.
- Four focused tests executed through isolated JavaScript evaluation (all passed): 360 bilingual selection, archived calendar/lunar/Today/agenda/Upcoming data binding, minute clock scheduling/lifecycle, parent visibility filters and covered reads.
- Actual Node full regression and offline Playwright UAT remain pending: MacBook execution environment disconnected. Updated fixture tests real left-column markup, astronomical phase changes, reduced motion, calendar/navigation/privacy and prior feature regression.
- Draft only. Merge only after actual full Node regression and browser test pass, then owner live visual UAT.
