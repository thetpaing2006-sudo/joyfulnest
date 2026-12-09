# Joyfulnest Memory Book V3 — Design Engine

V3 is a clean, isolated redesign of the photobook composition layer. It is intentionally separate from the production album, Google Drive, authentication, and V2 binding workflows.

## Current scope

- `layout-engine.js` is a pure, deterministic composition planner.
- The planner evaluates multiple page templates for each consecutive photo group.
- A dynamic-programming pass chooses a globally balanced sequence instead of selecting a layout by a simple repeating counter.
- Layout scoring considers image aspect ratios, caption length, photo count per page, and consecutive layout-family repetition.
- Every source photo is placed exactly once and in its existing album order.
- The result contains geometry only; no photo bytes, Drive IDs, OAuth credentials, or URLs are stored.
- Built-in theme tokens and Myanmar/English font registries are provided for the future renderer.

## Composition families

- Hero: one feature photograph with generous editorial spacing.
- Pair: balanced side-by-side or stacked photographs.
- Triptych: one featured photograph with two supporting photographs.
- Grid: four photographs with equal visual weight.
- Mosaic: asymmetric four-photo composition.

The planner returns normalized page coordinates in points at 432 × 576 by default. The renderer must preserve source aspect ratios for `contain` placements and crop only placements explicitly marked `cover`.

## Next implementation stages

1. Add a browser-only V3 design lab that reads one album through the existing family-scoped, read-only album source endpoint.
2. Load private thumbnails through the existing authenticated media endpoint, measure natural dimensions, and pass metadata into the planner.
3. Render a live page preview with the selected theme, Myanmar/English font controls, real paper textures, captions, and page navigation.
4. Compare the generated 15-photo test album against the current V2 output and refine the composition weights.
5. Only after visual acceptance, adapt the approved V3 plan to the existing book manifest and Bind/View Album Book workflow.
6. Remove obsolete Studio/PDF code only after V3 is fully integrated and the old flow has been proven unnecessary.

## Safety / rollout

- V2 and current album workflows remain unchanged.
- This branch does not alter the Production `main` branch.
- No album or Drive data is mutated by the planner.
- Do not delete V2 or existing Drive PDFs during the V3 build.
- The V3 planner is not yet connected to the Studio or Bind workflow; this is an isolated first milestone.


## Preview-only AI caption experiment

- The V3 Design Lab can request up to 20 blank-photo captions per UTC day through the Preview Worker using Cloudflare Workers AI model `@cf/moondream/moondream3.1-9B-A2B`.
- The test uses the existing authenticated production album read endpoints to verify album membership and read the private thumbnail; the photo is then processed by Cloudflare Workers AI.
- Captions are held in the browser session only. They are not written to the family database or Google Drive, and existing user captions are never replaced.
- The endpoint is available only when `PREVIEW_READ_ONLY=1`; production deployments return 404. The daily test counter uses the Preview edge cache as a best-effort guard; Cloudflare's Workers AI daily allowance remains the account-level quota.
- Before the first request, the Design Lab displays a privacy confirmation explaining that selected private photos are sent to Cloudflare Workers AI for processing.
- The Admin Console feature toggle, durable cross-region quota accounting, and paid-user billing controls are not part of this initial experiment and must be implemented before any production release.
