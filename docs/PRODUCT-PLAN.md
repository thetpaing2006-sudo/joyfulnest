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



## 7. Admin Console — centralized management scope

The Admin Console is the central, authenticated control panel for operating Joyfulnest. It must be designed as a coherent administration experience rather than a collection of unrelated settings pages. Its navigation should group controls by purpose, clearly distinguish platform-wide defaults from family-specific settings, and show controls only to roles authorized to use them. Every sensitive read or write must be enforced by the API; hiding a control in the frontend is not authorization.

### 7.1 Admin dashboard
- At-a-glance overview of family/member counts, pending invitations, recent administrative activity, storage usage, and service/backup status where those data sources exist.
- Clear alerts for failed uploads, storage thresholds, security events, pending requests, and operational issues.
- Useful quick links to the most-used administration areas.
- Do not display fabricated metrics; unavailable or not-yet-integrated indicators should be labelled accordingly.

### 7.2 Family, members, and invitations
- View and manage family profile details and family-level preferences.
- Invite members, resend or revoke invitations, and show invitation status and expiry.
- Add, deactivate, reactivate, and remove members with appropriate confirmation and safeguards.
- Assign roles and manage membership; provide a clear view of each member's access.
- Support guest access only to explicitly approved areas, with expiry and revocation.
- Protect ownership transfer and destructive membership changes with stronger confirmation and audit records.

### 7.3 Roles and permissions
- Manage Owner / Family Admin, Parent / Adult, Child, and Guest role assignments.
- Configure permissions by shared space, personal space, and action (view, create, edit, delete, approve, manage).
- Keep personal spaces private by default; sharing must be explicit and visible.
- Provide age-appropriate child access and narrowly scoped guest permissions.
- Enforce family membership, role, and resource-level permissions on every API request.
- Include a permission preview / effective-access view so an Admin can understand what a member can actually see and do.

### 7.4 Branding & Appearance
- **Theme presets:** ship with Joyfulnest Nature as the default plus curated alternatives such as Ocean Breeze, Lavender Dream, and Minimal Warm.
- **Custom theme editor:** allow authorized Admins to adjust semantic color tokens (primary, secondary, accent, page background, surface/card, text, border, success, warning, and danger) with contrast guidance.
- **Theme preview:** preview representative login, dashboard, cards, forms, navigation, and module screens before publishing.
- **Appearance modes:** retain Light, Dark, and System independently from the selected color theme. Define accessible Light and Dark token sets for every theme.
- **Typography:** separate Myanmar body and heading fonts and English UI and heading fonts; curated font registry, live bilingual preview, save/cancel/reset, safe fallbacks, and consistent application across all spaces.
- **Logo and brand assets:** manage approved logo variants and favicon/app icon assets while preserving original artwork; validate dimensions and transparency and preview before publishing.
- **Component styling:** centrally manage supported design tokens such as spacing, border radius, shadows, and button styles; avoid arbitrary per-page styling that breaks consistency.
- Theme and brand changes should be versioned or reversible, with a draft preview and explicit publish action.

### 7.5 Language & localization
- Set the default portal language (Myanmar or English).
- Allow each member to choose and persist their own language; member preference overrides the Admin default.
- Manage translation resources and identify missing translations without editing application code.
- Configure locale-sensitive date, time, number, and currency display defaults where appropriate.
- Keep language selection independent from theme, appearance mode, and typography settings.

### 7.6 Module and feature management
- Enable or disable supported modules and capabilities for the family, subject to product dependencies.
- Configure module visibility and access by role.
- Manage module-specific settings from dedicated settings pages without bypassing shared authorization.
- Use controlled feature flags for staged rollout and testing; never use a feature flag as a substitute for security permissions.
- Show unavailable future modules as planned rather than presenting non-functional controls.

### 7.7 Content, media, and storage
- Review reported content and handle moderation actions with an audit trail.
- Manage photo/video/file upload policies, supported types, maximum sizes, and the 15-minute video duration limit where enabled.
- View R2 storage usage and configured limits; provide warnings before limits are reached.
- Provide safe content removal and recovery/retention rules; deleting a record must also handle associated stored media according to policy.
- Keep private family media protected by authenticated, authorized access; never expose raw storage buckets publicly.

### 7.8 Notifications and communication
- Configure which event categories generate in-app notifications.
- Manage notification defaults and member-level preferences.
- Maintain bilingual notification templates and preview them before use.
- Provide delivery status and failure visibility for supported channels; do not expose private message contents unnecessarily.

### 7.9 Security, privacy, and audit
- Manage account security policies, invitation rules, session/device visibility, and sign-out/revocation controls as supported by the authentication design.
- Provide an administrative activity log showing who changed what and when, with sensitive values redacted.
- Record role changes, invitations, permission edits, theme/branding publication, exports, and destructive actions.
- Provide privacy controls for data export, retention, and deletion workflows, with clear warnings and authorization checks.
- Never display secrets, password hashes, tokens, or raw credentials in the Admin Console.
- Require stronger confirmation for high-impact actions; consider re-authentication for ownership transfer, bulk deletion, and security-sensitive changes.

### 7.10 Data, backup, and recovery
- Show D1 and R2 operational status and storage/record usage where available.
- Define automated backup schedules, retention, restore testing, and recovery-point expectations before real family data is stored.
- Provide an authorized backup/export and restore workflow only after it is implemented and tested.
- Log backup and restore actions and protect exported files with restricted access and expiry.
- Do not show a “Back up” or “Restore” control until the corresponding backend workflow is functional.

### 7.11 System operations and diagnostics
- Show application/API health, latest deployment/build identifier, and integration status where reliable signals are available.
- Provide a read-only diagnostics area for errors and failed jobs, with private data and secrets redacted.
- Configure maintenance notices and planned maintenance mode only when the backend can enforce the state consistently.
- Keep operational controls separate from family content management and restrict them to the appropriate administrator.

### 7.12 Admin Console UX and governance
- Responsive layout with clear categories, search, breadcrumbs, save/cancel patterns, and unsaved-change warnings.
- Every setting must explain its scope: platform default, family-wide setting, or individual member preference.
- Use draft → preview → publish for high-impact global changes; use explicit confirmation for destructive actions.
- Show the current value, who last changed it, and when, where appropriate.
- Support reset-to-default without silently overwriting unrelated settings.
- Include accessible keyboard operation, visible focus, readable contrast, and complete Myanmar/English translations.
- Use safe defaults and graceful fallback when a setting or asset fails to load.

### 7.13 Administration boundaries
- The initial deployment is a private family portal. Avoid adding SaaS billing, tenant marketplace, public user registration, or multi-organization controls unless the product direction changes.
- Distinguish platform/operator administration from Family Admin permissions if the deployment later serves multiple families. A Family Admin must never gain access to another family's data.
- Keep administrative settings in D1 (or the appropriate secure configuration store), not browser local storage. Local storage may be used only for non-authoritative UI drafts or personal display preferences.
- Secrets belong in Cloudflare secret management and must never be stored as ordinary settings or returned to the browser.

## 8. Admin Console delivery sequence

### Phase 1 — Admin foundation
- Authenticated Admin Console shell and role-protected navigation.
- Family profile, member list, invitation foundation, and role assignment foundation.
- Global language defaults and member language preference foundation.
- Branding & Appearance foundation: Joyfulnest Nature default, Light/Dark/System modes, theme token architecture, and typography settings with bilingual live preview.
- Admin activity log foundation and secure settings API.
- Initial dashboard with only trustworthy, available status indicators.

### Phase 2 — Family operations
- Complete member and invitation lifecycle.
- Role and resource-level permission management with effective-access preview.
- Family-level module visibility and configuration.
- Content reporting/moderation foundation and media/storage usage view.

### Phase 3 — Experience management
- Curated theme presets and custom theme editor with preview/publish/revert.
- Logo/brand asset management and localization/translation completeness tools.
- Notification categories, bilingual templates, and member preference management.

### Phase 4 — Safety and operations
- Security/session administration and expanded audit log.
- Data export, retention, deletion, backup, and restore workflows after testing.
- System health, diagnostics, maintenance notices, and operational controls.

## 9. Security and privacy requirements

- Never commit API keys, tokens, passwords, database credentials, or private family data.
- Store secrets in Cloudflare's secret management, not in source code.
- Public repository visibility is temporary during development; switch to private before launch if desired.
- A stable or obscure URL is not an access-control mechanism.
- Require authentication for private family content.
- Enforce authorization on the server for every protected operation.
- Validate uploads, file types, sizes, and ownership.
- Plan backups and recovery before storing important family data.
- Do not onboard real family data until the security baseline has been tested.

## 10. Immediate next steps

1. Confirm the logo asset in the repository.
2. Establish the frontend structure and design tokens from the logo, including Light and Dark palettes and centralized typography.
3. Build the responsive login landing page and evaluate the initial font pairing in Preview.
4. Create the authenticated dashboard and Admin Portal shell, including protected global typography settings.
5. Implement and test authentication and authorization before enabling private family data.
