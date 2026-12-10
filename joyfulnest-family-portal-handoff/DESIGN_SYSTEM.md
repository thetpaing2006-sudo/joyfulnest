# Family Photo Memory Portal design system

This document records the values implemented in `source/client/src/index.css`. The source is preserved exactly in `source/`.

## Design direction

The implementation uses a sunlit editorial album direction: warm paper surfaces, ink-colored typography, saffron memory markers, and large photography. The design is intentionally calm and story-led rather than dashboard-like.

## Color tokens

| Token | Exact value | RGB equivalent | Usage |
|---|---|---:|---|
| `--ink` | `#26332f` | `rgb(38, 51, 47)` | Primary text, dark buttons, borders on brand mark |
| `--muted-ink` | `#718079` | `rgb(113, 128, 121)` | Secondary text, metadata, helper copy |
| `--paper` | `#f7f4ee` | `rgb(247, 244, 238)` | Page background |
| `--paper-deep` | `#eee9de` | `rgb(238, 233, 222)` | Soft controls, hover surfaces, image fallback |
| `--cream` | `#fffdf8` | `rgb(255, 253, 248)` | Cards, inputs, modal surfaces |
| `--saffron` | `#e6a04a` | `rgb(230, 160, 74)` | Signature brand accent and album markers |
| `--saffron-dark` | `#c97d26` | `rgb(201, 125, 38)` | Accent text and primary theme token |
| `--moss` | `#71826b` | `rgb(113, 130, 107)` | Kicker labels and natural accent |
| `--line` | `#dfdbd1` | `rgb(223, 219, 209)` | Card, input, divider, and control borders |
| family note | `#e8eee3` | `rgb(232, 238, 227)` | Shared/private information panel |
| avatar sage | `#7b9481` | `rgb(123, 148, 129)` | Maya avatar |
| avatar coral | `#cf8170` | `rgb(207, 129, 112)` | Aung avatar |
| avatar mustard | `#c59646` | `rgb(197, 150, 70)` | Nora avatar |
| avatar plum | `#876e7a` | `rgb(135, 110, 122)` | David avatar |

The CSS also maps these tokens into Tailwind theme variables. The starter's default `oklch` variables remain only in untouched theme scaffolding; the page UI uses the custom tokens above.

## Typography

Google Fonts are loaded in `source/client/src/index.css` with `DM Sans` weights 400, 500, 600, and 700, plus `Playfair Display` weights 500, 600, and 700. System fallbacks are `ui-sans-serif, system-ui, sans-serif` for body and `Georgia, serif` for display headings.

- Body: DM Sans, 16px browser default, normal line height, ink.
- Hero H1: Playfair Display, `clamp(38px, 5vw, 63px)`, `line-height: .98`, `letter-spacing: -.06em`, weight 600.
- Detail H1: Playfair Display, `clamp(39px, 6vw, 69px)`, `line-height: .96`, `letter-spacing: -.06em`, weight 600.
- Section H2: Playfair Display, 35px, `line-height: 1.05`, `letter-spacing: -.05em`, weight 600.
- Album H3: Playfair Display, 25px, `letter-spacing: -.04em`, weight 600; mobile 19px.
- Modal H2: Playfair Display, 29px, `line-height: 1.05`, `letter-spacing: -.045em`, weight 600.
- Hero/body copy: 15px with `line-height: 1.7` in the hero; album story 13px with `line-height: 1.55`.
- Metadata: 11px; search/filter/control labels are 12–13px.
- Kicker/eyebrow: 11px, uppercase, weight 700, letter spacing `.14em` to `.16em`.
- Brand wordmark: 18px, weight 700, `letter-spacing: -.04em`.
- H4–H6 are not used by the current UI.

## Spacing, radii, borders, and shadows

- Main desktop width: `min(1180px, calc(100% - 48px))`.
- Mobile width: `min(100% - 30px, 1180px)`.
- Header vertical padding: 26px desktop, 18px mobile.
- Hero top margin: 10px; hero padding: 46px 48px desktop, 28px 24px mobile.
- Main content top margin: 52px desktop, 38px mobile; bottom margin 76px.
- Album list gap: 17px; gallery column gap: 13px desktop and 9px mobile.
- Standard card radius: 18px; hero radius: 25px; photo tile radius: 13px desktop and 10px mobile; pill controls: 99px.
- Border: `1px solid var(--line)` for cards, fields, pills, and dividers.
- Focus/ring token: `var(--saffron)`.
- Card shadow: `0 18px 50px rgba(48, 45, 34, 0.08)`.
- Primary button shadow: `0 7px 16px rgba(38,51,47,.15)`; hover shadow `0 10px 22px rgba(38,51,47,.2)`.
- Modal backdrop: `rgba(31,35,30,.72)` with `blur(10px)`.

## Components and states

Primary buttons use ink background and cream text, then lift 2px on hover. Quiet buttons use translucent cream with a line border and become more opaque on hover. Filter pills are transparent by default and become ink-filled with cream text when active. Album cards lift 3px, become cream-filled, and strengthen their border on hover. Album images scale to `1.045` on card hover and photo tiles scale to `1.04` with saturation increase. Disabled Previous/Next buttons remain native disabled controls.

Inputs are cream-filled, pill-shaped, border-only controls. The search input has no inner border or outline and uses a 14px search icon. The photo lightbox closes from its close button or backdrop click. The member switcher uses a cream pill in the header and a modal option list.

## Icon library

Icons come from `lucide-react` and use thin strokes. The implemented icons are `Sparkles`, `ArrowRight`, `ArrowLeft`, `CalendarDays`, `ChevronRight`, `Image`, `Search`, `Users`, and `X`. Default sizes range from 13px to 16px except the 15px logo mark.
