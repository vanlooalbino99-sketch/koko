# Layout rules (measured from the reference, 1440px canvas)

## Page frame

- Content container: `max-width: 1280px`, side padding 24px (mobile 16px). Header uses the same container.
- The whole landing sits on white with pastel light; no visible frame border.

## Header (≈ 88px tall)

- Left: BlackStart mark (28px) + wordmark "BlackStart" 22px/700.
- Centre: Product · Features · Pricing · Resources (chevron) · Company, 15px/500 `--bs-ink`, gap 40px,
  truly centred on the page (grid `1fr auto 1fr`).
- Right: "Log in" text link, then primary gradient button 44px tall, radius 12, padding 0 20px.
- Below 1024px: links collapse into a menu button opening a sheet (`<details>` works without JS).

## Hero (centred column, max 880px for text)

Vertical rhythm from the header bottom: 72px → badge → 28px → h1 (2 lines) → 24px → lead (2 lines, max
600px) → 40px → buttons → 40px → trust row → 64px → dashboard preview.

- Badge: pill, 36px tall, `--bs-blue` 8 % tint, 1px blue 18 % border, sparkle icon + text 14px/600 violet + chevron.
- H1: two lines that each carry the full navy → orange gradient. Line break chosen by hand, never by width.
- Buttons: 56px tall, 12px radius. Primary = gradient + arrow, ~216px wide. Secondary = white, 1px
  `--bs-line` border, ink text + arrow. 20px gap.
- Trust row: three items with a filled blue check circle (18px), 15px/500 ink-2, separated by 1px × 20px
  vertical rules, gap 36px.

## Team photos (asked by the owner, 2026-12-13)

- Two generated photos of smiling sales teams (no brand anywhere), files `public/hero/v1/equipe-{gauche,droite}-{640,1000,1400}.webp`
  (a new set goes in `v2`: the folder is cached one year, immutable). Component `HeroTeams` in `components/landing/hero.tsx`,
  classes `.bs-hero-team*` / `.bs-hero-veil` in `app/bs-light.css`. They are CSS backgrounds so only the visible layout downloads.
- From 1280px: one group top-left and one top-right, boxes `min(28vw, 520px)` × `min(25.7vw, 460px)`, pushed 1.9vw outward,
  so the faces stay above and beside the title and never under it, at every width; masked to fade toward the centre and the
  bottom; a soft light veil keeps the title and lead readable. The title is `clamp(60px, 5vw, 74px)` there: check 1280, 1440,
  1536 and 1920 when either changes.
- Below 1280px: a 210/270px photo band above the badge (the two photos overlap in the middle with masks, no seam),
  the badge sits on its faded bottom edge.
- Static: they only take part in the one-time entrance. Decorative: `aria-hidden`, no text inside.

## Glass around the hero

- The voice wave (`bs-onde`, `public/verre/v1/onde-{1600,3200}.webp`) runs edge to edge under the buttons; the dashboard
  preview stands in front of it, slightly tilted, and straightens while the page scrolls.
- Glass objects in the margins only, 124 to 138px, a few degrees of rotation, `aria-hidden`: chart left, trend right,
  sparkles beside the preview, and one clear plate with the closing rate. Hidden below 1024px. They never float.

## Dashboard preview

- Width ≈ 1060px (≈ 74 % of canvas), centred, radius 28, white, `--bs-shadow-lg`, 1px white/80 border
  plus an 8px soft outer ring (`rgb(255 255 255 / .6)`), cropped by the section bottom with a fade to white.
- Inside: sidebar 208px (`--bs-bg-soft` not needed, white with right border), nav items 40px, active item
  violet 10 % tint with violet text; main area padding 28px.
- Welcome row: "Welcome back, Alex 👋"-style title 18px/700 + subtitle 13px ink-2; date range pill at right.
- KPI row: 4 equal cards, gap 16, radius 14, 1px line border. Inside: label 12px, figure 22px/700, icon
  chip top-right (32px, tinted), delta "↑ 12.5 % vs last week" (green), sparkline 40px tall with gradient fill.
- Second row: 2fr / 1fr. Left "Sales performance overview" line chart with y-axis ticks, hover-like tooltip
  pinned on one point; right donut/radar "Sales skills analysis" with legend + percentages.
- Third row (visible on larger screens): "Recent simulations" table and "AI coaching insights" list.

## Sections after the hero

Same container. Each section: eyebrow (12px/700 uppercase violet), H2, 1-line lead, content. Alternate
white and `--bs-bg-soft` bands. Order: logos/proof strip → features (3 × 2 grid of cards with icon chips) →
how it works (3 numbered steps) → product deep-dive (call room preview) → pricing → final CTA band
(gradient panel, white text) → footer (4 columns + legal row).
