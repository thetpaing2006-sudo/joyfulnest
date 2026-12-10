# Asset inventory

## Local assets included in the export

| File | Path | Dimensions | Purpose |
|---|---|---:|---|
| Desktop screenshot | `screenshots/family-memory-desktop.png` | 1280 × 1302 | Full-page desktop preview |
| Mobile screenshot | `screenshots/family-memory-mobile.png` | 390 × 1490 | Full-page mobile preview |

The source project does not contain local photo files. The preview intentionally uses remote Unsplash image URLs as mock album photography. Joyfulnest should replace these with its own Google Drive proxy or signed URLs.

## Remote photo assets used by mock data

All URLs are declared in `source/client/src/pages/Home.tsx` and use `images.unsplash.com` with `auto=format`, `fit=crop`, and quality parameters. They are used for the hero, album covers, and gallery photographs.

- `photo-1500534623283-312aade485b7` — hero and Coastline cover; landscape crop.
- `photo-1473116763249-2faaef81ccda` — Coastline gallery; landscape crop.
- `photo-1510414842594-a61c69b5ae57` — Coastline gallery; landscape crop.
- `photo-1507525428034-b723cf961d3e` — Coastline gallery; shore crop.
- `photo-1500530855697-b586d89ba3ee` — Coastline gallery; landscape crop.
- `photo-1529156069898-49953e39b3ac` — Garden cover and gallery; group photo.
- `photo-1527529482837-4698179dc6ce` — Garden gallery; celebration photo.
- `photo-1511632765486-a01980e01a18` — Garden gallery; group photo.
- `photo-1469571486292-0ba58a3f068b` — Garden gallery; outdoor group photo.

The query parameters define requested render widths of approximately 1000–1600px for page imagery and 96px for the project logo metadata URL. Actual delivered dimensions can vary by provider response.

## Logo and branding assets

The visual logo is CSS-built in `Home.tsx` and `index.css`: a 33px by 33px outlined rounded frame, rotated -5 degrees, with a saffron dot pseudo-element and a 15px Lucide Sparkles icon. The wordmark is rendered as text: `kinfolk`; the sublabel is `family memories`.

`source/app.config.ts` contains a durable HTTPS image reference for the project logo metadata. It is not used as the in-page wordmark.

## Icons

Icons come from `lucide-react`: Sparkles, ArrowRight, ArrowLeft, CalendarDays, ChevronRight, Image, Search, Users, and X. The current page uses 13–16px icons, with 15px for the logo mark.

## Fonts

Fonts are not stored locally. They are loaded with a Google Fonts `@import` in `source/client/src/index.css`: DM Sans and Playfair Display. If Joyfulnest requires offline or self-hosted rendering, obtain and license the font files separately and replace the import with `@font-face` declarations.
