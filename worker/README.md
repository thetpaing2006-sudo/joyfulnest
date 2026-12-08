# Joyfulnest API — authentication foundation

This Worker is the first backend foundation for the private Joyfulnest family portal.

## Included routes

- `GET /api/health` — non-sensitive health response.
- `POST /api/auth/bootstrap` — one-time first-family/owner setup. Requires the `BOOTSTRAP_TOKEN` Worker secret and succeeds only while the users table is empty.
- `POST /api/auth/login` — email/password login.
- `GET /api/auth/me` — current session identity.
- `POST /api/auth/logout` — revoke the current session.

## Security characteristics

- Passwords are derived with PBKDF2-HMAC-SHA-256 (100,000 iterations, the maximum the Workers WebCrypto API allows) and per-user random salts.
- Session tokens are random, stored only as SHA-256 hashes in D1, and delivered in Secure, HttpOnly, SameSite=Strict cookies.
- Mutating requests require the exact configured `APP_ORIGIN`.
- Login errors do not disclose whether an email exists.
- The first Owner is created only through a one-time, secret-protected bootstrap route.
- No public registration endpoint exists.

## Provisioning checklist

1. Create a dedicated Cloudflare D1 database named `joyfulnest-db`.
2. Apply `schema.sql` to that database.
3. Copy the D1 database ID into `wrangler.toml`.
4. Set the Worker secret `BOOTSTRAP_TOKEN` to a long random value. Do not commit it.
5. Confirm `APP_ORIGIN` exactly matches the deployed Pages origin (scheme + host, no trailing slash).
6. Deploy the Worker, then configure a Cloudflare Pages Service Binding named `API` pointing to the `joyfulnest-api` Worker. The repository includes `functions/api/[[path]].js` as a same-origin proxy, so browser requests remain under the Pages origin. Do not enable wildcard CORS.
7. Set `APP_ORIGIN` to the exact Pages production origin. Test bootstrap once, then remove/rotate the `BOOTSTRAP_TOKEN` secret immediately after the first Owner is created.
8. Test login, `/api/auth/me`, logout, expired sessions, and unauthorized requests before connecting the frontend.

## Important

This is an initial authentication foundation, not a complete production identity platform. Before onboarding real family data, add login throttling / abuse protection, password reset and recovery, invitation acceptance, session management UI, multi-family account selection if needed, and comprehensive authorization checks for every protected data route. Configure scheduled cleanup for expired sessions and add automated security tests.
