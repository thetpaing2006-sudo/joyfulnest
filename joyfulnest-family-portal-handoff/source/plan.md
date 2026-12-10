# Family Photo Memory preview plan

## Product shape
This first pass is a visual preview only. It uses mock data and demonstrates how a family member will browse shared albums before Google Drive, email/password auth, and D1 integration are added.

## Design direction
Three candidate directions were considered:

- Sunlit editorial album — 0.42
- Quiet museum archive — 0.06
- Playful scrapbook — 0.08

The selected direction is **sunlit editorial album**.

- **Design movement:** Contemporary editorial photography with warm paper tones and restrained archive details.
- **Core principles:** Let photographs lead; make stories feel personal; use calm hierarchy; keep browsing light and tactile.
- **Color philosophy:** Cream and ink make the portal feel like a family archive. Saffron marks moments worth opening. Moss green adds a quiet natural accent.
- **Layout paradigm:** An editorial landing page with an asymmetric hero, a horizontal album rail, and a generous detail view instead of a dashboard grid.
- **Signature elements:** Saffron “memory” markers, small handwritten-style metadata labels, and soft rounded photo frames with fine borders.
- **Interaction philosophy:** Every album card opens into a story. Photo actions stay close to the image and never compete with the caption.
- **Animation:** Use short fade and lift transitions for cards, gentle scale on the photo viewer, and no looping motion that distracts from the images.
- **Typography system:** A clean sans-serif for navigation and metadata, paired with a warm serif for album titles and stories.
- **Brand essence:** A private family archive that makes shared memories easy to revisit. Personal, calm, welcoming.
- **Brand voice:** Headlines should sound intimate and direct. Example lines: “The moments we keep coming back to.” and “Open a memory, stay for the story.”
- **Wordmark & logo:** A small outlined frame with a sun mark, paired with the “kinfolk” wordmark in lowercase.
- **Signature brand color:** Saffron `#e6a04a`.

## Implementation
- `client/src/pages/Home.tsx` contains the mock family home and album detail interactions.
- `client/src/index.css` contains the palette, typography, responsive layout, photo treatment, and modal styles.
- `client/public/manus-routes.json` declares the preview route.
- The mock data shape mirrors the later D1 fields: album title, story, dates, cover photo, photo caption, and display order.

The preview intentionally does not make external OAuth calls, write to D1, or expose Google Drive credentials.
