# Joyfulnest iOS / Android Readiness

## Product target

The web portal remains the first client. The Cloudflare Worker + D1 backend is the shared source of truth for the web portal and future native clients. The native app must not introduce a second family database or central media store.

## Client strategy

Evaluate Expo / React Native when native implementation begins. Reuse:
- API endpoint contracts and validation rules.
- Shared data models and normalization rules.
- Manus design tokens, typography decisions, iconography, and interaction specifications.
- Family, member, role, and privacy rules.

Do not assume the current DOM, CSS, or browser components can be directly reused as native UI. Rebuild native screens using the same design system and interaction behavior.

## Authentication boundary

The existing web portal uses secure HttpOnly session cookies. Native apps must not rely on browser cookies or store long-lived secrets in JavaScript storage.

Planned mobile auth contract (not implemented yet):
- Google Sign-In and Apple Sign-In authenticate an identity with the provider.
- Provider identities map to an internal Joyfulnest user using an immutable provider subject, not an email-only lookup.
- New account creation and family invitation acceptance follow the existing invite-only family rules.
- The API exchanges the provider proof for a short-lived Joyfulnest access token and rotating refresh token.
- Access token is sent in the Authorization header.
- Refresh token is stored only in iOS Keychain / Android Keystore, rotated on use, and revocable per device.
- Logout revokes the current device session.
- Web cookie sessions and native token sessions resolve to the same internal user and server-side family authorization model.

Potential endpoint family:
- `POST /api/mobile/auth/exchange`
- `POST /api/mobile/auth/refresh`
- `POST /api/mobile/auth/logout`
- `GET /api/mobile/auth/me`

These are design targets, not active endpoints. They must be implemented and security-tested before the first native build.

## Google identity vs Google Drive

Google sign-in is an identity provider only. It must not silently connect, select, or grant access to a family's Google Drive. The Family Owner's Drive storage connection remains a separate OAuth consent flow with Drive-specific scopes and its own connection status.

Apple Sign-In should be available alongside Google Sign-In for the iOS release where App Store rules require an equivalent privacy-preserving login option.

## Native capabilities to plan for

- Deep links and verified universal/app links for invitations and auth callbacks.
- Push notifications using APNs and Firebase Cloud Messaging, with notification preferences and family-scoped delivery.
- Camera and photo-library picker permissions requested only when needed.
- Resumable upload sessions for photos and videos; pause/resume after app backgrounding or network loss.
- Private video streaming and playback without making Drive files public.
- Secure local cache that is encrypted where appropriate and can be cleared on logout or family membership removal.
- Safe-area insets, keyboard avoidance, accessible touch targets, dynamic text, and reduced-motion support.
- Per-device session listing and remote revocation.

## Web foundation in this branch

- PWA manifest added for an installable mobile web experience.
- `viewport-fit=cover` and Apple mobile-web-app metadata added.
- Shared API client isolates browser fetch/session details from the app's UI code.
- Family data remains server-scoped; clients do not choose arbitrary family IDs for access.
- The existing resumable Drive upload API remains the foundation for native media upload.

## Release gates

Before publishing:
1. Implement and test native token issuance, refresh rotation, logout, and device revocation.
2. Implement Google and Apple identity linking with verified provider tokens and CSRF/state protections.
3. Test family/role isolation and revoked membership across every native endpoint.
4. Verify background upload, interrupted network recovery, video playback, and private signed media expiry.
5. Test push notification consent, privacy-safe previews, and notification deep links.
6. Complete accessibility, iOS/Android device QA, privacy disclosures, and store review requirements.
