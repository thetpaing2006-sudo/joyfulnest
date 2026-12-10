# Complete source manifest

This export contains the complete available project source and configuration needed to install, run, inspect, and recreate the current Family Photo Memory UI.

## Included

The `source/` folder includes all available non-generated project files: frontend source, React components, page code, CSS, route configuration, server starter code, database schema and migrations, shared code, tests, package manifests, lockfile, TypeScript/Vite/Drizzle/Vitest/Tailwind configuration, Dockerfile, app metadata, starter README, plan, TODO, and dotfiles such as `.gitignore`, `.dockerignore`, `.prettierignore`, and `.prettierrc`.

The package root includes the handoff documentation and the captured desktop/mobile screenshots.

## Intentionally excluded

Only these categories are excluded:

- `.env` and `.env.*`: may contain secrets, database URLs, or credentials.
- `node_modules/`: installed dependency cache; reproducible with `pnpm install` from `source/package.json` and `source/pnpm-lock.yaml`.
- `dist/`: generated build output; reproducible with `pnpm build`.
- `.git/`: repository history and remote configuration.
- `.manus-logs/`: session-specific logs that are not application source.
- `.manus-starter-init.json`: Manus-internal initialization metadata, not needed to run the project.

No API keys, passwords, authentication tokens, private credentials, or user data are included in this ZIP.
