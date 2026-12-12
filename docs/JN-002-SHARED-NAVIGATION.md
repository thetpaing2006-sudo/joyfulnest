# JN-002 — Shared navigation
Baseline: cbbb12b44d6375fb2a6d916a5c28a4c344410147. Scope: authenticated family header only.
Before: duplicate desktop Home and Settings rules; generic auth buttons can widen when unread count is appended; guest screenshot showed clipping.
Expected: common responsive header, 40px desktop / 44px compact bell, separate unread badge (99+ visual, exact accessible count), intrinsically sized Family Selector, wrap rather than clip. Existing navigation actions, role permissions, theme, mobile dock, room breadcrumbs and waiting lobby behavior unchanged.
Actual: removed six page-specific inline rules, placed shared rules in portal-navigation.css, added scoped notification badge/reset in registration.js and cache-busted both assets. No backend/data change.
Verification: registration.js syntax passed; source contract added to existing CI. Browser engine missing locally, so actual rendered desktop/mobile, focus, badge and room navigation UAT remains pending. No preview DB used.
Acceptance: 375/390/768/900/1023/1024/1440px, English/Myanmar, light/dark, owner and guest. Verify notification opening/closing and unread reset, Family Selector selection, no horizontal overflow, existing Home return in room pages. Record user acceptance separately.
