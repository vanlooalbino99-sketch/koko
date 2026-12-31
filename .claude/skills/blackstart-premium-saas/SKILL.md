---
name: blackstart-premium-saas
description: Design system and build rules for BLACKSTART AI CLOSER PRO (sales/ app). Use whenever you create or redesign a BlackStart page, component, landing section, dashboard or any frontend change in this repo.
---

# BlackStart premium SaaS

BLACKSTART AI CLOSER PRO is an AI sales-training platform: realistic AI prospect calls (voice), Claude
analysis and coaching, performance tracking. The app lives in `sales/` (Next.js 15 App Router, React 19,
TypeScript, Tailwind CSS 4, Lucide icons, Postgres via drizzle, Claude API, ElevenLabs voice). It is deployed
on Render, service `blackstart-sales`, auto-deployed from branch `claude/sales-intelligence`.

The visual language comes from a bright, premium SaaS reference shot (white canvas, pastel light, blue to
violet to pink to orange gradients, a large dashboard preview under a centred hero). The reference is a
**composition source only**: never show its brand, logo, name or business copy. Everything is BlackStart.

Its material is **blown glass** (2026-12-22): calm white surfaces, and a few rich glass objects rendered in 3D (icons, voice
wave, portrait rings, chart tubes). The recipe is in design-system.md; reuse `components/verre/*` instead of drawing new effects.

## Read before you build

| File | When |
|---|---|
| [references/design-system.md](references/design-system.md) | Always: tokens, type, spacing, radii, shadows, motion |
| [references/layout-rules.md](references/layout-rules.md) | Any page: the measured reference composition, containers, header, hero, preview |
| [references/component-library.md](references/component-library.md) | Before writing a component: what exists, what to reuse, variants |
| [references/responsive-guidelines.md](references/responsive-guidelines.md) | Every page, before you call it done |
| [references/visual-quality-checklist.md](references/visual-quality-checklist.md) | Last step: screenshot review |

## Non-negotiables

1. **Inspect first.** Read the route and its components, `lib/i18n/fr.ts` + `en.ts`, and `app/globals.css`
   before changing anything. Reuse what exists; never rebuild a working feature to restyle it.
2. **Bright, not dark.** White and `#F8F8FC` surfaces, pastel light in the background. No all-dark screen.
   The whole product is light: landing, auth, onboarding, the app shell (sidebar, dashboard, scenarios,
   history, settings, billing, team, admin cockpit), the coaching report, the live call room and the demo.
   `:root` holds the light tokens; every screen root also carries `.bs-light bs-app-light` (see
   design-system.md). Never reintroduce a dark screen or a dark-only class.
3. **Dark text.** The owner wants text in deep ink on light backgrounds: body `#17172B`, secondary
   `#4A4A5E` minimum. `#77778A` is only for tiny meta text (timestamps, axis ticks). Never light grey body copy.
4. **Motion is short.** One entrance (fade + 12px rise, 500 to 700 ms, staggered) and hover states. No
   looping, floating or shimmering animation that keeps running: the owner rejected permanent motion.
   **Two exceptions, asked by the owner (2026-12-07):** the dot wave of the dashboard « Minutes d'entraînement »
   card (`components/cockpit/particle-wave.tsx`) undulates slowly and twinkles without stopping, exactly like
   its first version; and the landing audience strip « Pensé pour celles et ceux qui vendent au téléphone »
   (`Audience` in `components/landing/sections.tsx`, `.bs-marquee` in `app/bs-light.css`) scrolls left without
   end (40 px/s, faded edges, pause on hover). Keep both; they stay still under reduced motion (e2e checks them).
   Everything respects `prefers-reduced-motion`. No voice or narration added to UI features.
5. **Every string goes through i18n** (`t.landing…`, `t.dashboard…`) in both `fr.ts` and `en.ts`. French is the
   default locale. No hard-coded copy in components.
6. **Real data, honest UI.** In-app screens read real data from `lib/*/service.ts`. A marketing preview can use
   sample data, but must say so in its `aria-label` and must never pretend a backend exists.
7. **Secrets stay server-side** (`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `STRIPE_*`, `DATABASE_URL`):
   only read them in `lib/server/*`, route handlers and server actions.
8. **Ship through a branch + PR** into `claude/sales-intelligence`; a push there deploys to production.

## Workflow

1. Inspect repo and the page you are touching; list what is missing.
2. Write a short plan (sections, components, i18n keys).
3. Build progressively: tokens → primitives → sections → page. Small files, one component per concern.
4. `npm run lint && npm run typecheck && npm test` in `sales/`, then `npm run build`; end-to-end journeys with
   `BS_CHROMIUM=<chrome-headless-shell path> npm run test:e2e` (they click landing links by name: update them
   when you rename a CTA).
5. Run the app and take Playwright screenshots at 1440, 1024, 768 and 390 px wide (`scripts` below).
6. Compare against layout-rules.md and the checklist, fix, re-shoot. Compiling is not done.

```bash
cd sales && npm run build && ALLOW_LOCAL_DB=1 PORT=3100 npm start &   # PGlite local DB, no DATABASE_URL needed
node -e "const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();for(const w of [1440,1024,768,390]){const p=await b.newPage({viewport:{width:w,height:900}});await p.goto('http://localhost:3100/');await p.waitForTimeout(900);await p.screenshot({path:'/tmp/lp-'+w+'.png',fullPage:true});}await b.close();})()"
```

## Interfaces this system covers

Landing · Auth (login/signup) · Onboarding · Dashboard · AI Simulation (call room) · AI prospect
configuration (scenario editor) · AI coaching / report · Performance analytics · Simulation history ·
Skills assessment · Billing · Profile · Account settings · Notifications · Admin. Route map and the
per-screen recipe are in component-library.md. The call room is the flagship screen: prospect card,
large speak control, live transcript, live coaching hints, clear hang-up.
