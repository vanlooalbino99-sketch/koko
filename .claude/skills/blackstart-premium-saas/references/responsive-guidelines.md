# Responsive guidelines

Desktop keeps the reference composition; smaller screens keep the hierarchy, not the layout.

| Width | Header | Hero | Dashboard preview | Grids |
|---|---|---|---|---|
| ≥ 1280 | Full nav centred | 2-line h1 at 72–76px, tiles visible | Sidebar + 4 KPIs + 2 rows | 3 columns |
| 1024–1279 | Full nav, tighter gaps | h1 ~64px, tiles visible but pulled in | Sidebar 180px, 4 KPIs | 3 columns |
| 768–1023 | Menu button | h1 ~52px, tiles hidden | Sidebar hidden, 2 × 2 KPIs, charts stacked | 2 columns |
| < 768 | Menu button, CTA kept | h1 40–44px, lines may wrap naturally, buttons full width stacked, trust row wraps (no separators) | No sidebar, 2 × 2 KPIs, one chart, tables hidden | 1 column |

Rules
- No horizontal scroll at 360px. Check `document.documentElement.scrollWidth === innerWidth`.
- Touch targets ≥ 44px. Primary CTA visible without scrolling on a 390 × 844 phone.
- Use `clamp()` for display type; never shrink body text below 15px on mobile.
- Decorative elements (`aria-hidden`) can disappear; content never does.
- Images and previews scale with `max-width: 100%`; the dashboard preview keeps its radius and shadow.
- Test at 1440, 1024, 768 and 390 with Playwright full-page screenshots.
