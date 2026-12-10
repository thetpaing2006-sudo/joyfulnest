# Joyfulnest Family Portal UI handoff

This package exports the current Family Photo Memory Portal preview without changing its design. It is intended to help another developer recreate the same UI inside Joyfulnest Family Portal.

## Package contents

- `source/` — complete available frontend/backend starter source and configuration, excluding secrets, dependencies, build output, Git history, and Manus session files.
- `DESIGN_SYSTEM.md` — exact colors, typography, spacing, radii, shadows, icons, and states.
- `COMPONENT_STRUCTURE.md` — page hierarchy, component relationships, data shapes, and props.
- `RESPONSIVE_DESIGN.md` — desktop, tablet, and mobile rules.
- `ASSET_INVENTORY.md` — image URLs, icon inventory, font loading, and screenshots.
- `TECH_STACK.md` — framework, dependencies, commands, configuration, and architecture boundary.
- `screenshots/family-memory-desktop.png` — full-page desktop screenshot.
- `screenshots/family-memory-mobile.png` — full-page mobile screenshot.

## Run the exported source

```bash
cd source
pnpm install
pnpm dev
```

Open the local preview on port 3000. To validate the same source:

```bash
pnpm check
pnpm build
```

## What is included in the current preview

The page contains the family-wide collection view, album cards, cover images, album story text, year filters, search, family member preview switching, album detail gallery, photo captions, lightbox/photo detail, and Previous/Next navigation. The design is responsive across desktop, tablet, and mobile breakpoints.

## What is intentionally not included

The mock preview does not connect to Google Drive, D1, email/password authentication, or a production family permission system. It uses mock arrays in `source/client/src/pages/Home.tsx` and remote Unsplash URLs for temporary preview photography. Joyfulnest should replace those URLs with its own Drive proxy or signed asset URLs and implement its own auth, family permissions, database, and Drive OAuth credentials.

## Architecture boundary

No API keys, passwords, auth tokens, private credentials, or user data are included. Backend starter files are included only as available source context. The design handoff is separate from Joyfulnest's production authentication, family permissions, database, and Google Drive integration.
