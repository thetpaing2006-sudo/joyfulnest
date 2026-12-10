# Export manifest

Generated from the working Family Photo Memory preview project.

## Included

- Complete available source tree under `source/`.
- `package.json`, `pnpm-lock.yaml`, TypeScript/Vite/Drizzle/Vitest/Tailwind configuration, Dockerfile, and route manifest.
- Frontend components, CSS, page code, server starter code, database schema/migration files, shared types, and tests.
- Exact design and technical handoff documents.
- Desktop and mobile screenshots captured from the running preview.

## Excluded for safety and portability

- `.env` and `.env.*` files.
- `node_modules/` and generated `dist/` output.
- `.git/` history and remote credentials.
- Manus session logs and starter initialization metadata.
- API keys, passwords, authentication tokens, private credentials, and user data.

## Verification evidence

- `pnpm check` passed in the source project.
- `pnpm build` passed in the source project.
- Desktop screenshot: 1280 × 1302.
- Mobile screenshot: 390 × 1490.
- `/manus-routes.json` returned HTTP 200 JSON from the running preview.
