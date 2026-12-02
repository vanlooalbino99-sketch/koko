# Component library

## Where things are (sales/)

| Path | Content |
|---|---|
| `app/page.tsx` | Public landing (light design), assembled from `components/landing/*` |
| `app/bs-light.css` | Tokens (`@theme`), `.bs-light`, `.bs-app-light` and the `bs-*` component classes |
| `components/landing/header.tsx` | Sticky header, centred nav, `LightLanguageSwitch` (POST form to `/api/locale`) |
| `components/landing/menus.tsx` | Client menus: Resources dropdown and mobile menu (outside click + Escape close) |
| `components/landing/hero.tsx` | Badge, 2-line gradient h1, CTAs, trust row, glass tiles, sample chart data |
| `components/landing/dashboard-preview.tsx` | Interactive preview: KPI cards + sparklines, period switch, hover/keyboard tooltip, skills rings, recent table, insights |
| `components/landing/chart-math.ts` | `smoothPath`, `areaPath`, `project` for SVG charts |
| `components/landing/sections.tsx` | Audience strip, simulation (chat bubbles), features, steps, FAQ, CTA band, footer |
| `components/landing/pricing.tsx` | Plan cards read from `lib/billing/plans.ts` |
| `components/landing/mark.tsx` | `BsMark` (B monogram) and `BsWordmark` |
| `components/shell/auth-frame.tsx` | Light auth layout (form card + gradient panel), first app screens migrated |
| `components/ui/` | `button`, `card`, `badge`, `input`, `field`, `label`, `kpi` (shadcn-style, cva variants) |
| `components/shell/` | App shell (sidebar, top actions, account menu, language switch, skeletons) |
| `components/charts/` | `score-trend`, `skill-radar` (SVG, no chart lib) |
| `lib/i18n/{fr,en}.ts` | All copy. `Dictionary` type is derived from `fr.ts` |
| `lib/billing/plans.ts` | Real plan names, prices and limits: pricing UI must read from here |

Charts are hand-written SVG today (no Recharts dependency). Keep that unless a screen needs interactivity
SVG cannot give cheaply; if Recharts is added, wrap it once in `components/charts/` and theme it with tokens.

## Classes (light scope)

- Buttons: `bs-btn bs-btn-primary` (gradient), `bs-btn bs-btn-secondary` (white + border),
  `bs-btn bs-btn-ghost` (text). Sizes: default 44px, `bs-btn-lg` 56px. Always an icon gap of 8px.
- Surfaces: `bs-card` (white, line border, sm shadow, radius 20), `bs-card-hover` (lift on hover),
  `bs-panel` (dashboard card, radius 14, padding 16).
- Chips: `bs-chip` + `data-tone="violet|green|blue|orange|pink"` for 32px tinted icon squares.
- Text: `bs-gradient-text` (headline gradient, use on block-level lines), `bs-eyebrow`, `bs-lead`.
- Badges: `bs-pill` (announcement), `bs-delta` + `data-dir="up|down"`.
- Glass: `bs-glass` for floating tiles.
- Inputs (to add when migrating forms): 44px, radius 14, `--bs-bg-soft` fill, 1px line border, focus ring
  blue 35 %. Labels 13px/600 ink. Errors in `--bs-red` with an icon, never colour alone.
- Dropdowns / modals: white, radius 14 / 20, `--bs-shadow-md` / `--bs-shadow-lg`, 8px item padding,
  overlay `rgb(23 23 43 / .35)` + 4px blur. Close on Escape, trap focus.

## Screen recipes (apply when migrating each route to light)

| Screen | Route | Must have |
|---|---|---|
| Auth | `(auth)/login`, `signup` | Split layout: form card left, gradient panel with product proof right |
| Onboarding | `onboarding` | 3-step progress, one question per step, big selectable cards |
| Dashboard | `(app)/dashboard` | Welcome row, 4 KPI panels with sparkline, performance chart, skills, recent simulations, coaching insights |
| AI simulation | `(focus)/scenarios/[id]/call` | Prospect card (avatar, role, difficulty, budget, objections), central speak control 96px, live transcript, live hints rail, hang-up red, timer |
| Prospect config | `(app)/scenarios/new`, `[id]/edit` | Sectioned form: persona, behaviour, language level, objections, voice; live preview card |
| Coaching report | `(focus)/simulations/[id]` | Score ring, skill bars, timeline of moments, next exercise CTA |
| Analytics | dashboard export + charts | Period menu, trend chart, skill radar, comparisons |
| History | `(app)/simulations` | Filterable table, status badges, score, duration |
| Billing | `(settings)/billing` | Current plan card, usage meter, plan grid from `plans.ts` |
| Profile / Settings | `(settings)/settings/*` | Left settings nav, sectioned cards, save bar |
| Team / Admin | `(settings)/team`, `(app)/admin` | Seat table, invites, org KPIs |
| Notifications | (to build) | Dropdown from the bell + full list page; needs a real table before shipping |

Do not ship a screen that fakes data it does not have: show an empty state with a clear next action.
