# Visual quality checklist

Run after every UI change, on real screenshots (not on the code). Fix and re-shoot until all pass.

## Composition
- [ ] Header, hero and preview are centred on the same axis; container edges line up section to section.
- [ ] Hero rhythm matches layout-rules.md (badge → h1 → lead → buttons → trust row → preview).
- [ ] The dashboard preview starts above the fold at 1440 × 900 and is the visual anchor of the page.
- [ ] Floating tiles sit in the margins, never over text or buttons.

## Type and colour
- [ ] h1 lines break where intended; gradient runs navy → orange on each line.
- [ ] Body and secondary text are dark (`#17172B` / `#4A4A5E`); no light-grey paragraphs.
- [ ] Contrast ≥ 4.5:1 for text, ≥ 3:1 for icons and borders that carry meaning.
- [ ] Only design-system colours; no stray hex values.

## Surfaces
- [ ] Cards share radius, border and shadow per role; nothing looks "default browser".
- [ ] Background light is soft (no banding, no hard blob edges), page stays mostly white.
- [ ] Charts have aligned axes, readable ticks, consistent series colours.

## Behaviour
- [ ] Entrance runs once; nothing keeps moving after 1.5 s. Reduced motion shows the final state.
- [ ] Hover and focus states exist on every interactive element; focus ring visible on keyboard.
- [ ] All links go somewhere real (`/signup`, `/login`, `/demo`, anchors); no dead `#`.
- [ ] FR and EN both render without overflow (French strings run ~20 % longer).

## Responsive
- [ ] 1440, 1024, 768, 390 screenshots reviewed; no horizontal scroll; CTAs reachable.

## Engineering
- [ ] `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` pass in `sales/`.
- [ ] No secret or API key in client components; no fake "production-ready" backend claims.
- [ ] Copy lives in `lib/i18n/fr.ts` and `en.ts`.
