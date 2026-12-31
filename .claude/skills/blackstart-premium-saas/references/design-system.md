# Design system

Implemented in `sales/app/bs-light.css` (imported by `app/globals.css`). Colours are Tailwind theme tokens, so
use utilities such as `text-bs-ink`, `text-bs-ink-2`, `bg-bs-soft`, `border-bs-line`, `text-bs-violet`, and
`font-display` (Outfit) for headings. A light page wraps its root in `.bs-light`; an existing app screen built on
`components/ui` also adds `.bs-app-light`, which maps the app variables (`--background`, `--primary`…) to these
tokens. Do not invent new hex values.

## Colour tokens

| Token | Value | Use |
|---|---|---|
| `--bs-blue` | `#3457F5` | Primary actions, links, active nav, charts series 1 |
| `--bs-violet` | `#7138E8` | Gradient middle, AI features, series 2 |
| `--bs-pink` | `#D64DBB` | Gradient end, highlights, series 3 |
| `--bs-orange` | `#F28A55` | Warm accent, warnings-lite, series 4 |
| `--bs-green` | `#16A36A` | Positive deltas, success |
| `--bs-red` | `#E5484D` | Negative deltas, hang-up, destructive |
| `--bs-bg` | `#FFFFFF` | Page and card surface |
| `--bs-bg-soft` | `#F8F8FC` | Section bands, sidebar, inputs |
| `--bs-ink` | `#17172B` | Headings and body text |
| `--bs-ink-2` | `#4A4A5E` | Secondary text (owner wants dark text) |
| `--bs-ink-3` | `#77778A` | Meta only: axis ticks, timestamps, ≤ 12px helper |
| `--bs-line` | `#ECECF3` | Borders, separators, chart grid |
| `--bs-navy` | `#1B1F8F` | Start of the headline gradient |

Tints: use `color-mix(in srgb, var(--bs-blue) 10%, white)` for icon chips (10 %), selected rows (6 %),
focus rings (35 %). Each KPI icon chip takes one accent: violet, green, blue, orange (in that order).

### Blown glass (« verre soufflé », owner's request, 2026-12-22)

The idea in one line: *a voice is a breath, and breath is what blows glass*. Surfaces stay calm and white; the richness
lives in a few glass objects (icons, waves, charts). Everything is still. Files: `app/bs-verre.css`, `components/verre/*`,
`lib/verre.ts`, images in `public/verre/v1` (rendered in 3D, cached one year: a new set goes in `v2`).

- **Glass gradient** (icons, waves, brand charts): `#2457FF 0 · #4A35FF .22 · #A030FF .46 · #F547F0 .68 · #FF86B0 .86 · #FFBE86 1`.
  `verreColor(t)` returns the colour at `t`.
- **Chart series**, in this fixed order (colour-blind safe on white, checked): `#4A35FF`, `#F28A4E`, `#D63FC6`, `#0F9F70`,
  `#2F9BF0`. Orange and light blue are under 3:1 on white: keep a visible label next to them.
- **Levels** (Beginner to Pro): `#D63FC6`, `#4A35FF`, `#2F9BF0`, `#F28A4E`, always with the level's name.
- **Light**: from the top left, everywhere (SVG filters, CSS tubes, canvas capsules, 3D renders).
- **One face = one voice**: a prospect's portrait always sits in the glass ring of their voice (`PortraitVoix`).
- The renders are white turned to alpha: only place them on white or very light surfaces.

### Gradients

- **Headline**: `linear-gradient(90deg, #1B1F8F 0%, #3457F5 32%, #7138E8 56%, #D64DBB 80%, #F28A55 100%)`,
  clipped to text, applied **per line** (each line is its own block) so both lines run navy → orange.
- **Primary button**: `linear-gradient(100deg, #3457F5, #5B3DF0 60%, #7138E8)`.
- **Background light**: three blurred radial blobs on white: lilac/pink low-left
  (`#E9C7F5` → transparent), peach far low-left (`#FFD9C2`), periwinkle right (`#B9C3FF`), plus two faint
  concentric 1px arcs (`#ECECF3` at 60 %) centred under the hero.
- **Chart fills**: series colour at 22 % fading to 0 % downward.

## Typography

Font: Geist Sans (already loaded as `--font-geist-sans`), Geist Mono for figures that tick.

| Role | Size / line-height | Weight | Tracking |
|---|---|---|---|
| Display (hero h1) | clamp(40px, 6.2vw, 76px) / 1.05 | 800 | -0.035em |
| H2 section | clamp(30px, 3.6vw, 44px) / 1.1 | 750 | -0.03em |
| H3 card title | 18px / 1.35 | 650 | -0.01em |
| Lead | 19–20px / 1.55 | 450 | 0 |
| Body | 15–16px / 1.6 | 450 | 0 |
| UI label | 14px | 550 | 0 |
| Dashboard small | 12–13px | 500 | 0 |
| KPI figure | 22–28px | 700 | -0.02em, tabular-nums |

## Spacing (4px base)

4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 48 · 64 · 80 · 96 · 128. Section padding 96–128px desktop, 64px mobile.
Card padding 20–24px (dashboard cards 16px). Gaps between cards 16px (dashboard) / 24px (marketing).

## Radius

| Element | Radius |
|---|---|
| Page frame / dashboard preview | 28px |
| Marketing cards, pricing | 20px |
| Dashboard cards, inputs, dropdowns | 14px |
| Buttons | 12px (pill only for badges) |
| Icon chips | 10px |
| Badges | 999px |

## Shadows

- `--bs-shadow-sm`: `0 1px 2px rgb(23 23 43 / 0.05)` (cards at rest, with 1px `--bs-line` border)
- `--bs-shadow-md`: `0 12px 32px -12px rgb(23 23 43 / 0.14)` (card hover, dropdowns)
- `--bs-shadow-lg`: `0 40px 100px -30px rgb(52 87 245 / 0.28), 0 18px 40px -20px rgb(23 23 43 / 0.18)` (dashboard preview, modals)
- `--bs-shadow-cta`: `0 14px 30px -12px rgb(52 87 245 / 0.65)` (primary button)
- Clear plate over a picture (`bs-plaque`): white 80 to 94 % + `backdrop-filter: blur(16px)`, 1px white border, coloured soft shadow.

## Motion

- Entrance: class `bs-enter` (opacity 0 → 1, translateY 12px → 0), 650 ms, `cubic-bezier(.2,.7,.2,1)`, stagger
  with `style={{ '--d': '80ms' }}`. Runs once. Chart lines may draw once (`bs-draw-once` + `pathLength={1}`,
  never combined with `vector-effect: non-scaling-stroke`), fills fade once (`bs-fade-once`).
  (The older dark-cockpit animations `bs-rise`, `bs-float`, `bs-twinkle`… were removed: use `bs-enter`,
  `bs-fade-once` and `bs-draw-once` only.)
- Hover: buttons lift 1px + brighter shadow (150 ms); cards gain `--bs-shadow-md` and lift 2px (200 ms).
- Two movements led by the user, not loops: the landing preview straightens while the page scrolls (`bs-scene`, CSS
  `animation-timeline: view()`), and the call room ring follows the voices (`components/vox/voice-ring.tsx`).
- **Never** infinite animations (no floating tiles, pulsing, shimmer loops). Skeletons may pulse only while loading.
  Only exceptions, the owner's own requests (2026-12-07): the dashboard dot wave (`ParticleWave`) undulates slowly
  and twinkles continuously like its first version (it stops off screen), and the landing audience strip
  (`.bs-marquee`) scrolls left without end, pausing on hover. Both stay still under reduced motion.
- `@media (prefers-reduced-motion: reduce)` removes transforms and transitions.

## Breakpoints

`sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536` (Tailwind defaults). Design at 1440, verify at 390.
