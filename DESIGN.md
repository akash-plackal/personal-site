# Design system

This system describes the existing site. It standardizes CSS values and repeated rules without replacing the page designs, typography, navigation, or effects.

## Foundations

- **Type:** [`scale.css`](src/styles/shared/scale.css) owns the site's font families and sizes. Use Charter for prose and UI and the shared monospace stack for code. Use `base` (1rem) for both body and UI text instead of separate steps a pixel apart. `label` stays smaller; `compact` scales relative to its parent for inline code and counts. Copy, intros, and headings scale smoothly. Home and About share `display`; articles, More, and Photos share `title`; Writing and Topics use `archive-title`. Use one size per role, not separate mobile and desktop tokens. Components own their weight, line height, and layout. The About page's terminal output keeps its original compact size.
- **Corners:** Use `--radius-control` for controls, inline code, and simple image frames; `--radius-chip` for the rounder topic and contact chips; `--radius-panel` for cards and dialogs; and `--radius-pill` for fully rounded ends. Panel corners scale from 0.875rem to 1rem; other corners stay stable. The portrait, About keycap, and hover shapes keep their own geometry.
- **Color and motion:** Reuse the existing palette, hover fill/edge, and easing curves from [`tokens.css`](src/styles/shared/tokens.css). Durations and movement stay with the component that uses them.

## Shared patterns

| Pattern | Source | What stays local |
| --- | --- | --- |
| Sticky glass header and nav | [`glass-header.css`](src/styles/shared/glass-header.css) | Writing and Topics retain their existing header spacing, breakpoint, and hover colors. Articles keep their separate reading navigation. |
| Topic/contact chips | [`chips.css`](src/styles/shared/chips.css) | List spacing, entry animation, and hover treatment. |
| Writing and Topics page headings | [`archive.css`](src/styles/shared/archive.css) | Title width and intro spacing. |

Use `var()` for shared values in source CSS. The build substitutes the literal constants in `scale.css` so each HTML response ships only what it uses. Don't override values from that file on individual pages; use a page-level variable when a component has a deliberate variant.

Run `npm run build && npm run check` after styling changes. Compare against the existing page at desktop and mobile widths, including any hover, focus, or navigation effects you touched.
