# Technical stack

## Runtime and framework

- React 19.2.1 with TypeScript 5.9.3.
- Vite 7.3.7 for frontend development and build.
- Express 4.22.3 with the web-db-user starter server entrypoint.
- tRPC 11.25.2 and React Query 5.90.2 are present in the starter for typed API work; the current Photo Memory preview does not call a feature router.
- Wouter 3.3.5 is used for client routing.
- Tailwind CSS 4.1.14 with `@tailwindcss/vite`, plus `tw-animate-css`; the main page uses a custom CSS design system in `client/src/index.css`.
- Lucide React 0.453.0 provides icons.
- Framer Motion is installed in the starter but is not required by the current page; current page transitions are CSS keyframes.

## Database and server starter

The project was initialized with server and database capabilities. Drizzle ORM 0.45.4, Drizzle Kit 0.31.11, and mysql2 3.24.6 are installed. The checked-in starter schema contains the base users table. The current preview uses local mock arrays and has not added Family, Album, Photo, Drive connection, or email/password tables.

## Auth boundary

The starter contains Manus OAuth support under `source/server/_core/`. This preview does not present a login screen. For Joyfulnest, replace that provider with the independently owned email/password session flow requested in the handoff brief. Do not copy secrets or tokens. See the original starter files under `source/server/_core/` only as implementation context.

## Commands

```bash
pnpm install
pnpm dev       # development server on port 3000
pnpm check     # TypeScript diagnostics
pnpm build     # Vite client + Express server build
pnpm start     # production server from dist
pnpm test      # Vitest suite
```

The exact dependency versions are pinned in `source/package.json` and `source/pnpm-lock.yaml`. Configuration files include `vite.config.ts`, `tsconfig.json`, `vitest.config.ts`, `drizzle.config.ts`, `components.json`, `pnpm-workspace.yaml`, `Dockerfile`, and `app.config.ts`.

## Files that drive the current UI

- `source/client/src/pages/Home.tsx` — mock data, state, page components, album/detail/lightbox/member interactions.
- `source/client/src/index.css` — exact design tokens, typography, layout, responsive rules, animation, and states.
- `source/client/src/App.tsx` — route and provider shell.
- `source/client/src/main.tsx` — React root, tRPC client, React Query, and global CSS import.
- `source/client/public/manus-routes.json` — route manifest.

## Secrets and excluded files

The export excludes `.env`, `.env.*`, `node_modules`, `dist`, `.git`, Manus session logs, and starter initialization metadata. No API key, password, authentication token, private credential, or user data is included.
