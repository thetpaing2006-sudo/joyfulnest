# Responsive design specification

The responsive rules below are copied from the current implementation in `source/client/src/index.css`.

## Base container

Desktop and tablet containers use `width: min(1180px, calc(100% - 48px))`, which gives 24px horizontal breathing room below 1180px and caps the content at 1180px on wide screens. At the mobile breakpoint, the container becomes `min(100% - 30px, 1180px)`, giving 15px horizontal space.

## Breakpoints

### Desktop: above 860px

The album area uses a two-column layout: `minmax(0, 1fr) 250px`, with a 30px gap. The album card uses a 205px cover column, a flexible content column, and a 38px action column. The hero has a 366px minimum height and 46px by 48px padding. The gallery uses CSS columns with `columns: 3 220px` and a 13px gap.

### Tablet: 620px–860px

The album list and family aside collapse to one column. The family aside changes from a strong top rule to a lighter divider and the member list becomes a wrapping flex row. The detail header collapses to one column. Detail stats become three equal columns with a top divider; each stat is shown as a label followed by a strong value.

### Mobile: 320px–620px

The header hides the “All memories” text link and keeps the brand plus member chip. The hero becomes 475px tall with 28px by 24px padding and uses a vertical image overlay so the copy remains readable. The hero H1 is 45px.

Album cards become two columns: a 104px cover and flexible text. The cover becomes 116px tall, the action arrow is hidden, title drops to 19px, metadata to 9px, and story text to 11px. The search field takes the full available width. The gallery uses `columns: 2 130px` with a 9px gap. Family member items wrap across the available width.

## Mobile modal behavior

The photo modal changes from a side-by-side two-column dialog to a single vertical block. The modal has a 15px outer backdrop gap, the image area is 48vh tall, and the copy sits below with 22px by 20px padding. The modal itself can scroll within the available viewport.

## Image behavior

Hero imagery uses a full-bleed background image with a gradient overlay. On mobile, the gradient changes from a horizontal fade to a vertical fade. Album covers use `object-fit: cover` and fixed card heights. Gallery images are auto-height images in a CSS-column masonry layout. Lightbox images use `object-fit: contain` so no photograph is cropped in the detail view.

## Navigation and scroll

There is no separate mobile drawer. The mobile header keeps only the member chip. “Browse memories” scrolls to `#albums` with smooth behavior. Opening an album, closing an album, and selecting a different view call `window.scrollTo({ top: 0, behavior: "smooth" })`.

## Responsive typography and spacing

Display type uses CSS `clamp()` for hero and detail headings. The desktop content margin is 52px top and 76px bottom; on mobile it is 38px top. Hero padding changes from 46px 48px to 28px 24px. Gallery, album-card, and photo-tile gaps reduce on mobile to preserve usable image size without losing the editorial rhythm.
