# Joyfulnest cleanup report

This cleaned copy removes only files confirmed to be unrelated to the deployed runtime.

## Removed

- `.DS_Store` files: macOS Finder metadata.
- `memory-book-v3/`: an empty/stale experimental folder containing only `lab.css`; no live app or worker references found.
- `assets/fonts/assets/preview.html`: standalone font preview page, not linked by the app.
- `assets/fonts/assets/screenshot.png`: screenshot used only by the removed font preview page.

## Preserved intentionally

- `downloads/Joyfulnest-UAT.apk`: linked from the install section in `index.html`.
- `joyfulnest-family-portal-handoff/`: design/source handoff package; not part of the live runtime, but retained because it may be needed for future UI work.
- `docs/`, `tests/`, `.github/`, `android-uat/`, `worker/migrations/`, and all runtime HTML/CSS/JS/assets.
- The full font catalog: `app.js` builds its selectable memory-book font list dynamically from these files.

No application logic, routes, database migrations, worker handlers, tests, or live assets were changed.
