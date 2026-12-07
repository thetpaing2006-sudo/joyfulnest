# Joyfulnest — Product & Implementation Plan

## 1. Product vision

Joyfulnest is a family portal: a shared digital home for family coordination, memories, everyday activities, and individual family-member spaces. "Rooms" are navigation metaphors for digital workspaces, not a physical house or 3D floor plan.

The portal opens on a login landing page. After successful authentication, a member enters the family workspace they are authorized to access.

## 2. Experience principles

- Warm, welcoming, clean, and premium visual language.
- Brand colors should be derived from the approved Joyfulnest logo in `assets/brand/joyfulnest-logo.png`.
- Responsive desktop and mobile layouts.
- Clear separation between shared spaces and personal spaces.
- Simple navigation; avoid making the Finance module dominate the overall portal.
- Permission-aware UI, backed by API authorization rather than frontend-only hiding.
- Support Light, Dark, and System appearance modes from the beginning.
- Provide a Myanmar / English language switch from the first release, covering the login experience and all portal spaces.
- Centralize all interface text in translation resources; avoid hardcoded user-facing strings so both languages remain consistent.
- Remember each member's selected language across visits, with an Admin Portal option for the default language.
- Use a centralized design system for typography, colors, spacing, and component styles so visual settings can be changed consistently.

### Brand and typography foundation

- Preserve the approved Joyfulnest logo artwork and its original lettering; do not recreate or auto-remove parts of the logo.
- Initial palette direction: sage green, terracotta, and warm gold, refined from the actual logo asset.
- Initial font pairing for preview and evaluation:
  - **DM Serif Display** for selected brand/editorial headings.
  - **Inter** for interface text, navigation, forms, buttons, and numeric/finance data.
  - **Noto Sans Myanmar** for Myanmar-language text, with suitable system fallbacks.
- Keep font families, weights, and typography tokens centralized rather than hardcoding them in individual pages or components.
- Treat the initial font pairing as a preview default, not a permanent lock-in.
- Provide an authenticated Admin Portal typography setting so an authorized Family Admin can select the portal fonts without editing code. The setting must include live preview, separate Myanmar body and heading font choices, separate English UI and heading font choices, a reset-to-default option, and a clear Save action. A saved change applies consistently across the login experience and all authorized portal spaces.
- Build a curated font registry from the licensed font files stored under `assets/fonts/`. Each option must use its exact repository file path, a human-readable family label, script coverage, available weight/style metadata, and license/source attribution where known. Do not load every font file on every page; register and load only the selected fonts and preview candidates.
- Persist the selected global typography configuration in the application settings store (D1), not browser local storage. Read the active configuration at runtime and apply it through centralized CSS custom properties / generated `@font-face` declarations. Keep a safe built-in fallback if a selected font fails to load.
- Restrict changes to the authorized Family Admin role and enforce this permission on the server-side settings API. Ordinary family members may use the selected fonts but cannot change the global typography configuration.
- Theme, font, and language preferences must not reduce text readability or accessibility; maintain suitable contrast, font sizing, and line height in both Light and Dark modes.
- Use Noto Sans Myanmar for Myanmar text and the selected Latin UI font for English, with script-aware font fallbacks.

## 3. Information architecture

### Shared Spaces
- **Family Hub:** private family feed for photos, short videos, long videos, and memories. Video uploads should support clips up to 15 minutes, subject to storage and streaming architecture validation.
- **Family Living Room:** shared family conversations and updates.
- **Things to Do & Schedule:** shared calendar, events, and tasks.
- **Family Whiteboard:** shared notes and ideas.
- **Dining & Kitchen:** meal plans, meal requests, parent/cook approval or rescheduling, grocery lists, recipes, and preparation checklists.
- **Family Finance:** a distinct module within Joyfulnest. Preserve the separate Sayin product and its infrastructure.

### Personal Spaces
- **Parent Room**
- **Child Rooms**
- Private notes, personal tasks, schedules, journals, and hobbies. Personal content is private by default and shared only through explicit permissions.

### Additional capabilities (later phases)
- My Day
- Family Memories timeline
- Family Chores & Rewards
- Family Trip Planner
- Special Days & Celebrations
- Family Learning Corner
- Wishlist & Ideas
- Personal Journal
- Family Notifications & Activity Feed
- Custom Rooms and Mini Apps

## 4. Roles and access model

Initial role concepts:
- **Owner / Family Admin:** manages family settings, invitations, roles, and shared-space configuration.
- **Parent / Adult Member:** access based on family permissions and assigned responsibilities.
- **Child Member:** age-appropriate access configured by the family.
- **Guest:** explicitly limited, read-only access to approved areas only.

These are product-level role concepts, not a finalized authorization implementation. Every API endpoint that reads or changes family data must verify the authenticated member, family membership, role, and resource-level permission on the server.

## 5. Technical architecture

Use dedicated Joyfulnest resources:
- Cloudflare Pages project for the frontend.
- Dedicated Cloudflare Worker for API endpoints.
- Dedicated D1 database for application records.
- Dedicated R2 bucket for uploaded media and files.

Do not reuse Sayin's Pages project, Worker, D1 database, R2 bucket, credentials, or deployment configuration.

Production should have one stable Pages production URL. Avoid unnecessary preview deployments. If a development environment is introduced, isolate its database and storage from production.

## 6. Delivery roadmap

### Phase 1 — Core platform
- Brand foundation and responsive design system.
- Light, Dark, and System appearance modes.
- Myanmar / English language switching with persistent member preference and centralized translations.
- Centralized typography tokens, curated Myanmar font library, and Admin Portal font selection with live preview and persistent global settings.
- Login landing page.
- Authentication and invite-only access foundation.
- Family dashboard and member profiles.
- Shared / Personal navigation.
- Notification and activity-feed foundation.
- Server-side family and permission model.

### Phase 2 — Essential family spaces
- Family Hub.
- Family Finance module entry point and integration boundary.
- Parent Room and Child Rooms.

### Phase 3 — Daily family coordination
- Dining & Kitchen.
- Shared schedule and Things to Do.
- Family Whiteboard.

### Phase 4 — Family life features
- Memories timeline.
- Chores & Rewards.
- Wishlist & Ideas.
- Learning Corner.
- Trip Planner and special days.

### Phase 5 — Extensibility
- Custom Rooms.
- Mini Apps.
- Advanced sharing and permission controls.

### Admin foundation (introduced with the core platform)
- Authenticated Admin Portal shell with role-protected settings.
- Global typography settings: select Myanmar body/heading fonts and English UI/heading fonts from the curated repository font library.
- Live sample preview in Myanmar and English before saving.
- Save, cancel, and reset-to-default actions; persist settings in D1 and apply consistently throughout the portal.
- Font registry metadata includes file path, family name, supported scripts, available styles/weights, and license/source attribution where known.

## 7. Security and privacy requirements

- Never commit API keys, tokens, passwords, database credentials, or private family data.
- Store secrets in Cloudflare's secret management, not in source code.
- Public repository visibility is temporary during development; switch to private before launch if desired.
- A stable or obscure URL is not an access-control mechanism.
- Require authentication for private family content.
- Enforce authorization on the server for every protected operation.
- Validate uploads, file types, sizes, and ownership.
- Plan backups and recovery before storing important family data.
- Do not onboard real family data until the security baseline has been tested.

## 8. Immediate next steps

1. Confirm the logo asset in the repository.
2. Establish the frontend structure and design tokens from the logo, including Light and Dark palettes and centralized typography.
3. Build the responsive login landing page and evaluate the initial font pairing in Preview.
4. Create the authenticated dashboard and Admin Portal shell, including protected global typography settings.
5. Implement and test authentication and authorization before enabling private family data.
