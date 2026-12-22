# V8-008A.2 — local approved Living Room layout bridge

Parent: 2fb6461005c7f98aa908c0262c61fe0f68365316
Approved design: c26de51f2621e8a0d619315367a4f6059e10bc96

This is the first **local-only** candidate, not a finished Living Room release.
Activate only on localhost, 127.0.0.1 or [::1], at >=1200px, with both
`?jnv8=2&jnliving=1`, an active non-guest identity, and the native Hub route visible.
No production hostname is enabled.

## Integration

- Direct archived layout and navigation CSS, with unchanged SHA-256 source assets.
- Approved contextual back, editorial stream and 280px family context rail from V7.20/V7.21.
- Actual current family name, original room artwork, approved typography and Light/Slate Night tokens.
- Scope the design cascade to a ShadowRoot; slot the original live native feed column into it. Native feed, composer, input, comments, media and handlers retain their DOM identities, API ownership and existing lifecycle.
- Native controls remain for theme/language, feed refresh, composing, interactions and media. This first slice deliberately does not replace the native header, composer/post/gallery presentation. No visual-parity claim for those components.
- Restore original column placement on exit, viewport fallback, lost eligibility or session change. No new API requests, pollers, credentials, storage, sample records or writes. A stylesheet load failure leaves the native view in place.
- Use “Family space” for the scope label; individual native card audience labels remain accurate, including guest-shared posts. Do not falsely label every visible post “family only”.
- Do not enable edit, per-photo interaction, multi-family mock filters or device photo pilot. Existing capability gates are untouched.

## Verification

- Scratch tree extracted from the exact parent commit; no changes to Desktop worktree by the patch author.
- Existing full local test suite: 419/419 PASS; with three new targeted source/gate tests, 422/422 PASS.
- Syntax checks passed. Additional offline browser UAT is provided below; Chrome launch in coding sandbox failed before any assertions, so browser PASS and owner visual approval remain pending.
- Run via MacBook Terminal in the isolated V8-008 worktree:

```zsh
node --test tests/v8-approved-living-room-gate.test.cjs
NODE_PATH="$HOME/Desktop/Joyfulnest-Workspace/Integration/V8-UAT-Tools/node_modules" node tests/jn-v8-008a-living-room-browser.cjs
```

Offline synthetic (no production/API access) visual fixture:

```zsh
node tests/jn-v8-008a-living-room-browser.cjs --serve
```

Open http://127.0.0.1:8788/?jnv8=2&jnliving=1 in Chrome.
This is intentionally a layout fixture, not a live authentication or upload test.
Native feed controls in the fixture are synthetic. Stop the fixture with Ctrl+C.
Do not push until browser acceptance and consolidated V8-008 work are complete.
No migration, Cloudflare deployment, D1 reads/writes or GitHub Actions in this slice.
