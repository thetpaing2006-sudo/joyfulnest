# Global appearance

Open `/admin-console.html#branding` after signing in. Dark palette previews are non-persistent until **Save platform dark palette** is clicked.

The current default remains Forest & Gold. A saved palette is read via `GET /api/platform/appearance` and applies only when a first-party Joyfulnest screen is in dark mode. The embedded external Family Finance application maintains its own appearance. Each family member's Light/Dark preference remains local.

Publishing requires the active, authenticated owner identified by the existing one-time `initial_owner_created` audit event. If the platform operator needs to designate a different existing owner, set Cloudflare Worker `GLOBAL_ADMIN_USER_ID` to that account's user ID; the explicit value replaces the bootstrap fallback. No ordinary family owner or family admin is authorized solely by role. Only the appearance API is connected; other Global Admin modules remain previews.

The existing D1 `app_settings` table stores one allowlisted palette ID in platform scope, and `audit_logs` records each change atomically. No database migration or manual seed is required. Mutations require a same-origin request and a valid active session. 
