# Joyfulnest — Product & Implementation Plan

## 1. Product vision

Joyfulnest is a family portal: a shared digital home for family coordination, memories, everyday activities, and individual family-member spaces. "Rooms" are navigation metaphors for digital workspaces, not a physical house or 3D floor plan.

The portal opens on a login landing page. After successful authentication, a member enters the family workspace they are authorized to access.

## 2. Experience principles

- Warm, welcoming, clean, and premium visual language.
- Brand colors should be derived from the approved Joyfulnest logo once that asset is available in this repository.
- Responsive desktop and mobile layouts.
- Clear separation between shared spaces and personal spaces.
- Simple navigation; avoid making the Finance module dominate the overall portal.
- Permission-aware UI, backed by API authorization rather than frontend-only hiding.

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

1. Add the Joyfulnest logo asset to this repository when available.
2. Establish the frontend structure and design tokens from the logo.
3. Build the responsive login landing page.
4. Create the authenticated dashboard shell.
5. Implement and test authentication and authorization before enabling private family data.
