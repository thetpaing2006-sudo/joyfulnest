# Joyfulnest

Joyfulnest is a private, family-centered digital portal that brings shared family activities and personal spaces together in one place.

## Product principles

- Joyfulnest is the umbrella platform; Family Finance is one module within it.
- Sayin is a separate product and is not part of this repository or infrastructure.
- Shared family spaces and personal spaces are distinct, with permissions enforced by the backend.
- The experience should be warm, calm, modern, accessible, and responsive.
- Keep recurring infrastructure costs low while allowing the platform to grow.

## Planned architecture

- **Frontend:** Cloudflare Pages
- **API:** Dedicated Cloudflare Worker
- **Database:** Dedicated Cloudflare D1 database
- **File storage:** Dedicated Cloudflare R2 bucket
- **Authentication:** Invite-only family access, secure sessions, and server-side authorization

All Joyfulnest resources must be separate from Sayin and other projects. Never commit secrets, credentials, tokens, or real family data to this repository. Store runtime secrets in Cloudflare secrets.

## Product areas

### Shared Spaces
- Family Hub — family photos, videos, memories, and feed
- Family Living Room
- Things to Do & Schedule
- Family Whiteboard
- Dining & Kitchen
- Family Finance

### Personal Spaces
- Parent Room
- Individual Child Rooms
- Personal notes, tasks, schedules, journals, and hobbies

### Future capabilities
- Family Memories timeline
- Family Chores & Rewards
- Family Trip Planner
- Special Days & Celebrations
- Family Learning Corner
- Wishlist & Ideas
- Custom Rooms and Mini Apps

## Delivery phases

1. Core platform: authentication foundation, family dashboard, profiles, navigation, and notifications foundation.
2. Family Hub, Family Finance, and Personal Rooms.
3. Dining & Kitchen, Schedule, and Whiteboard.
4. Memories, Chores, Wishlist, and Learning.
5. Custom Rooms, Mini Apps, and advanced permissions.

## Security baseline

- Public source code does not mean public family data.
- Do not put secrets or credentials in source files.
- Require authentication and enforce access permissions on the API.
- Keep production data isolated from development data.
- Do not use real family information until authentication, authorization, and backup procedures have been reviewed.

See [docs/PRODUCT-PLAN.md](docs/PRODUCT-PLAN.md) for the initial product and implementation plan.
