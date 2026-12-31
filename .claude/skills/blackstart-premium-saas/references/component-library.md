# Component library

## Where things are (sales/)

| Path | Content |
|---|---|
| `app/page.tsx` | Public landing (light design), assembled from `components/landing/*` |
| `app/bs-light.css` | Tokens (`@theme`), `.bs-light`, `.bs-app-light` and the `bs-*` component classes |
| `components/landing/header.tsx` | Sticky header, centred nav, `LightLanguageSwitch` (POST form to `/api/locale`) |
| `components/landing/menus.tsx` | Client menus: Resources dropdown and mobile menu (outside click + Escape close) |
| `app/bs-verre.css` | Blown glass: chart filters (`bs-verre`, `bs-verre-fin`), tubes, beads, waves, plates |
| `components/verre/defs.tsx` | The shared SVG filters and gradients (`#verre`, `#verre-fin`, `#verre-marque`), mounted once in `app/layout.tsx`; `VerreCadre` |
| `components/verre/icon.tsx` | `VerreIcon name size`: 87 icons rendered in 3D, from 24px up. Under 24px (buttons, links, inputs) keep the lucide line icon |
| `components/verre/portrait-voix.tsx` | `PortraitVoix`: a prospect's photo inside the glass ring of their voice (same ring everywhere for the same person) |
| `components/verre/anneau.tsx`, `bille.tsx`, `competences.tsx` | `VoixAnneau` (ring drawn in SVG), `Bille` (bead on a chart point), skill bars in glass tubes |
| `components/vox/voice-ring.tsx`, `lib/verre-canvas.ts` | Live ring of the call room, drawn on a canvas and led by the real voice levels |
| `components/landing/hero.tsx` | Badge, 2-line gradient h1, CTAs, trust row, glass objects, voice wave, sample chart data |
| `components/landing/features.tsx` | Feature cards of the landing, each with its own small glass picture |
| `components/landing/dashboard-preview.tsx` | Interactive preview: KPI cards + sparklines, period switch, hover/keyboard tooltip, skills rings, recent table, insights |
| `components/landing/chart-math.ts` | `smoothPath`, `areaPath`, `project` for SVG charts |
| `components/landing/sections.tsx` | Audience strip, simulation (chat bubbles), features, steps, FAQ, CTA band, footer |
| `components/landing/pricing.tsx` | Plan cards read from `lib/billing/plans.ts` |
| `components/landing/mark.tsx` | `BsMark` (B monogram) and `BsWordmark` |
| `components/shell/auth-frame.tsx` | Light auth layout (form card + gradient panel) |
| `components/ui/` | `button`, `card`, `badge`, `input`, `field`, `label`, `kpi` (shadcn-style, cva variants, light) |
| `components/shell/app-shell.tsx` | App shell like the landing's dashboard preview: white sidebar (`Wordmark`, `NavLinks` with violet active pill, `PlanCard`, `AccountMenu`), translucent top bar (search ⌘K, `TopActions` or an `actions` override), content on `#F8F8FC` |
| `components/shell/settings-shell.tsx` | Settings inside the same `AppShell`: page title, `SettingsNav` card, `SettingsPanel` section card; header keeps the visible language switch |
| `components/cockpit/panel.tsx` | `card`, `enter(i)` stagger, `CardTitle`, `KpiCard` (title, glass icon, value, delta, chart), `LiveBadge`, `ViewAll` |
| `components/cockpit/charts.tsx` | Light SVG charts with `TONES`: `AreaSpark`, `AreaWave`, `DotMatrix`, `DottedLine`, `Bars`, `Gauge`, `Donut`, `FunnelFlow`, `HexHealth`, `Bubbles`, `TrendLine`, `GlassRing` (all static after a short entrance) |
| `components/charts/chart-tips.tsx` | One global tooltip for any `[data-tip]` element (white card, ink text) |
| `components/report/charts.tsx` | Report charts in brand colours (score dial, radar, score over time, tier donut, trophy) |
| `components/vox/vox-screen.tsx` | Live call room and public demo, light: white sidebar and performance rail, `vox-frame` visualizer, `vox-gradient` actions |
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
- Glass on a chart: put `bs-verre` (bars, rings, ≥ 10px) or `bs-verre-fin` (lines, 4 to 7px) on the `<g>` that holds the
  marks. A line can be flat (equal scores, empty account): add `<VerreCadre width={W} height={H} />` in that group, because a
  filter zone is computed from what it lights and a line without height would vanish. Never filter text or axes.
- Progress bar: `<span class="bs-tube"><span style="--v:62%;--a:#…;--b:#…" /></span>`, sizes `bs-tube-fin`, `bs-tube-large`,
  brand fill with `data-plein="marque"`. Bead: `bs-bille` with `--b`. Plate over a picture: `bs-plaque`.
- Inputs (`fieldClass` in `components/ui/input.tsx`): 44px, radius 12, white fill, 1px `#DCDCE8` border,
  violet focus ring 20 %. Labels 13px/600 ink. Errors in `--bs-red` with an icon, never colour alone.
- Tabs / segmented controls: white rail with `ring-1 ring-bs-line`, active item `bg-[#f1ecfe] text-bs-violet`
  (same as the sidebar's active link). Status badges are tinted pills (green done, blue running, red failed).
- Dropdowns / modals: white, radius 14 / 20, `--bs-shadow-md` / `--bs-shadow-lg`, 8px item padding,
  overlay `rgb(23 23 43 / .35)` + 4px blur. Close on Escape, trap focus.

## Screen recipes (every route is light now; keep these when changing a screen)

| Screen | Route | Must have |
|---|---|---|
| Auth | `(auth)/login`, `signup` | Split layout: form card left, gradient panel with product proof right |
| Onboarding | `onboarding` | 3-step progress, one question per step, big selectable cards |
| Dashboard | `(app)/dashboard` | Welcome banner with the glass wave (`bs-accueil`), 4 KPI panels with sparkline, performance chart, skills, recent simulations, coaching insights |
| AI simulation | `(focus)/scenarios/[id]/call` | Prospect portrait inside the live voice ring, prospect card (role, difficulty, budget, objections), central speak control 96px, live transcript, live hints rail, hang-up red, timer |
| Prospect config | `(app)/scenarios/new`, `[id]/edit` | Sectioned form: persona, behaviour, language level, objections, voice; live preview card |
| Coaching report | `(focus)/simulations/[id]` | Score ring, skill bars, timeline of moments, next exercise CTA |
| Analytics | dashboard export + charts | Period menu, trend chart, skill radar, comparisons |
| History | `(app)/simulations` | Filterable table, status badges, score, duration |
| Billing | `(settings)/billing` | Current plan card, usage meter, plan grid from `plans.ts` |
| Profile / Settings | `(settings)/settings/*` | Left settings nav, sectioned cards, save bar |
| Team / Admin | `(settings)/team`, `(app)/admin` | Seat table, invites, org KPIs |
| Notifications | (to build) | Dropdown from the bell + full list page; needs a real table before shipping |

Do not ship a screen that fakes data it does not have: show an empty state with a clear next action.

## Levels and progression (`components/niveaux/`, 2026-12-23)

Four levels, in this order: Beginner (Débutant) → Intermediate → Pro (« Professionnel » in French) → Expert (gold
crown, the top). Always show a level with its official image (`LevelImage`, files in `public/niveaux/v1`, cropped so
the four weigh the same; bump `v1` if one changes), never an emoji or a Lucide icon.

- `BlackStartLevelBadge` : `variant="pill"` for tables and reports (`LevelBadge` in `components/report/level.tsx`
  wraps it for a call score), `variant="card"` for image + name + description + progress.
- `BlackStartLevelCard`, `BlackStartLevelTimeline`, `BlackStartAchievements`, `BlackStartProgressBar`,
  `BlackStartLevelUpModal` (opens only when the server rank is above the highest rank already shown in this browser).
- Data: `lib/analysis/career.ts` (pure, tested in `tests/career.test.ts`) and `lib/dashboard/career.ts` (queries).
  XP = sum of call scores; a level needs its XP and the average of the last 5 scored calls; a reached level stays.
  No table stores levels: everything is recomputed from `simulations.overall_score`.
