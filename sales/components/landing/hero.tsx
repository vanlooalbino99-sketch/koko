import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, Check, ChevronRight, Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';
import { DashboardPreview, type ChartPeriod } from './dashboard-preview';

// Accueil, partie haute : composition centrée de la capture de référence (badge, titre en dégradé sur deux
// lignes, deux boutons, trois garanties), tuiles en verre posées dans les marges, puis l'aperçu du tableau de bord.

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

export function Hero({ t, locale, signedIn }: { t: Dictionary; locale: Locale; signedIn: boolean }) {
  const l = t.landing;
  const startHref = signedIn ? '/dashboard' : '/signup';
  return (
    <section className="bs-hero-light relative overflow-hidden pb-20 sm:pb-28">
      {/* Arcs très fins autour de l'aperçu, comme sur la référence. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden xl:block">
        <span className="bs-arc" style={{ top: 560, width: 1560, height: 1560 }} />
        <span className="bs-arc" style={{ top: 420, width: 2160, height: 2160 }} />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-b from-transparent to-white" />
      <HeroTeams />

      <div className="relative mx-auto -mt-8 max-w-[1280px] px-4 sm:-mt-10 sm:px-6 xl:mt-0 xl:pt-[76px]">
        <TileBars className="absolute top-[322px] left-[5%] hidden lg:block xl:top-[392px]" style={delay(620)} label={l.floating.analytics} />
        <TileTrend className="absolute top-[282px] right-[5%] hidden lg:block xl:top-[352px]" style={delay(700)} label={l.floating.performance} />
        <Twinkle className="absolute top-[280px] left-[13%] hidden lg:block xl:top-[350px]" />
        <Twinkle className="absolute top-[398px] right-[15%] hidden scale-75 lg:block xl:top-[468px]" />

        <div className="mx-auto max-w-[1120px] text-center">
          <a href="#fonctionnalites" className="bs-pill bs-enter" style={delay(0)}>
            <Sparkles className="size-4 text-bs-violet" aria-hidden="true" />
            {l.badge}
            <ChevronRight className="size-4 text-bs-violet" aria-hidden="true" />
          </a>
          <h1 className="bs-enter mt-7 font-display text-[clamp(36px,5.6vw,74px)] leading-[1.05] font-extrabold tracking-[-0.035em] text-balance" style={delay(80)}>
            <span className="bs-gradient-text mx-auto block w-fit pb-1">{l.titleLine1}</span>
            <span className="bs-gradient-text mx-auto block w-fit pb-1">{l.titleLine2}</span>
          </h1>
          <p className="bs-enter mx-auto mt-6 max-w-[640px] text-[17.5px] leading-[1.6] text-bs-ink-2 text-pretty sm:text-[20px]" style={delay(160)}>
            {l.subtitle}
          </p>
          <div className="bs-enter mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-5" style={delay(240)}>
            <Link href={startHref} className="bs-btn bs-btn-primary bs-btn-lg">
              {signedIn ? t.nav.dashboard : l.ctaPrimary} <ArrowRight className="size-[18px]" aria-hidden="true" />
            </Link>
            <Link href="/demo" className="bs-btn bs-btn-secondary bs-btn-lg">
              {l.ctaSecondary} <ArrowRight className="size-[18px]" aria-hidden="true" />
            </Link>
          </div>
          <ul className="bs-enter mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 lg:gap-x-0" style={delay(320)}>
            {l.benefits.map((b) => (
              <li key={b} className="flex items-center gap-2.5 text-[15px] font-medium text-bs-ink-2 lg:px-7 lg:[&:not(:first-child)]:border-l lg:[&:not(:first-child)]:border-[#dcdce8]">
                <span className="grid size-[19px] shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#3457f5,#7138e8)] shadow-[0_3px_8px_-3px_#3457f5]">
                  <Check className="size-3 text-white" strokeWidth={3} aria-hidden="true" />
                </span>
                {b}
              </li>
            ))}
          </ul>
        </div>

        <div id="produit" className="relative mx-auto mt-14 max-w-[1080px] scroll-mt-28 sm:mt-[72px]">
          {/* À gauche, la carte couvre la partie vide de la barre latérale ; à droite, la tuile reste dans la marge. */}
          <TileConversion className="absolute top-[540px] -left-[96px] z-10 hidden xl:block" style={delay(760)} l={l.floating} />
          <TileAi className="absolute top-[96px] -right-[64px] z-10 hidden xl:block" style={delay(840)} label={l.floating.ai} />
          <div className="bs-preview-frame bs-enter" style={delay(420)} role="figure" aria-label={l.preview.label}>
            <DashboardPreview p={l.preview} periods={chartPeriods(locale)} sparks={SPARKS} />
          </div>
        </div>
      </div>
    </section>
  );
}

// Données d'exemple de l'aperçu, fixes pour que la page soit identique à chaque visite.
const SPARKS = [
  [22, 26, 24, 30, 28, 33, 31, 36, 38, 35, 42, 48],
  [24, 25, 27, 26, 28, 27, 29, 30, 29, 31, 32, 32.4],
  [70, 72, 71, 74, 73, 76, 75, 78, 79, 80, 81, 82],
  [6, 7, 6.5, 8, 9, 8.5, 10, 11, 10.5, 12, 13.5, 14.6],
];

function chartPeriods(locale: Locale): ChartPeriod[] {
  const fmt = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const end = Date.UTC(2026, 11, 1);
  const day = 86_400_000;
  const series = (count: number, stepDays: number, value: (i: number) => number, prev: (i: number) => number) =>
    Array.from({ length: count }, (_, i) => ({
      label: fmt.format(new Date(end - (count - 1 - i) * stepDays * day)),
      value: Math.min(97, Math.round(value(i))),
      prev: Math.round(prev(i)),
    }));
  const week = [71, 74, 72, 78, 76, 83, 86];
  const weekPrev = [66, 69, 68, 70, 71, 72, 74];
  return [
    { points: series(7, 1, (i) => week[i], (i) => weekPrev[i]) },
    { points: series(30, 1, (i) => 64 + i * 0.72 + 4 * Math.sin(i * 0.55) + 2 * Math.sin(i * 1.7), (i) => 60 + i * 0.45 + 3 * Math.sin(i * 0.5 + 1)) },
    { points: series(13, 7, (i) => 58 + i * 2.1 + 3 * Math.sin(i * 0.9), (i) => 55 + i * 1.3 + 2 * Math.sin(i * 0.7 + 0.5)) },
  ];
}

// Tuiles en verre : immobiles, elles n'entrent qu'une fois avec le reste de la page.
type TileProps = { className?: string; style?: CSSProperties; label: string };

function Tile({ className, style, label, rotate, children }: TileProps & { rotate: string; children: React.ReactNode }) {
  return (
    <div className={className} aria-hidden="true" title={label}>
      <div className="bs-enter" style={style}>
        <div className="bs-glass grid size-[88px] place-items-center" style={{ transform: `rotate(${rotate})` }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function TileBars(props: TileProps) {
  return (
    <Tile {...props} rotate="-8deg">
      <svg viewBox="0 0 40 40" className="size-10">
        <defs>
          <linearGradient id="tile-bars" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#9b6bff" />
            <stop offset="1" stopColor="#4f46e5" />
          </linearGradient>
        </defs>
        <rect x="6" y="20" width="7" height="14" rx="2.5" fill="url(#tile-bars)" opacity="0.75" />
        <rect x="16.5" y="13" width="7" height="21" rx="2.5" fill="url(#tile-bars)" opacity="0.88" />
        <rect x="27" y="6" width="7" height="28" rx="2.5" fill="url(#tile-bars)" />
      </svg>
    </Tile>
  );
}

function TileTrend(props: TileProps) {
  return (
    <Tile {...props} rotate="7deg">
      <svg viewBox="0 0 40 40" className="size-10" fill="none">
        <defs>
          <linearGradient id="tile-trend" x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="#3457f5" />
            <stop offset="1" stopColor="#7138e8" />
          </linearGradient>
        </defs>
        <path d="M5 29 15.5 18.5l6.5 6.5L35 12" stroke="url(#tile-trend)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M26 11.5h9.5V21" stroke="url(#tile-trend)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Tile>
  );
}

function TileAi(props: TileProps) {
  return (
    <Tile {...props} rotate="-6deg">
      <svg viewBox="0 0 40 40" className="size-10">
        <defs>
          <linearGradient id="tile-ai" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#7138e8" />
            <stop offset="1" stopColor="#d64dbb" />
          </linearGradient>
        </defs>
        <path d="M17 6c1.1 6.4 3.6 8.9 10 10-6.4 1.1-8.9 3.6-10 10-1.1-6.4-3.6-8.9-10-10 6.4-1.1 8.9-3.6 10-10Z" fill="url(#tile-ai)" />
        <path d="M30 22c.6 3.4 1.9 4.7 5.3 5.3-3.4.6-4.7 1.9-5.3 5.3-.6-3.4-1.9-4.7-5.3-5.3 3.4-.6 4.7-1.9 5.3-5.3Z" fill="url(#tile-ai)" opacity="0.7" />
      </svg>
    </Tile>
  );
}

function TileConversion({ className, style, l }: { className?: string; style?: CSSProperties; l: Dictionary['landing']['floating'] }) {
  return (
    <div className={className} aria-hidden="true">
      <div className="bs-enter" style={style}>
        <div className="bs-glass w-[196px] -rotate-[5deg] p-4">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 36 36" className="size-11 shrink-0 -rotate-90">
              <circle cx="18" cy="18" r="14" fill="none" stroke="#ede9fb" strokeWidth="7" />
              <circle cx="18" cy="18" r="14" fill="none" stroke="#7138e8" strokeWidth="7" strokeDasharray={`${2 * Math.PI * 14 * 0.676} ${2 * Math.PI * 14}`} />
              <circle
                cx="18"
                cy="18"
                r="14"
                fill="none"
                stroke="#f28a55"
                strokeWidth="7"
                strokeDasharray={`${2 * Math.PI * 14 * 0.324} ${2 * Math.PI * 14}`}
                strokeDashoffset={-2 * Math.PI * 14 * 0.676}
              />
            </svg>
            <span>
              <span className="block text-[11.5px] font-medium text-bs-ink-2">{l.closing}</span>
              <span className="block text-[20px] leading-tight font-bold text-bs-ink tabular-nums">{l.closingValue}</span>
            </span>
          </div>
          <span className="mt-2 block text-[11.5px] font-semibold text-bs-green">{l.closingDelta}</span>
        </div>
      </div>
    </div>
  );
}

// Photos d'équipes commerciales (générées pour Blackstart, aucune marque visible) fondues dans le fond clair.
// Grand écran : un groupe en haut à gauche et un en haut à droite, visages au-dessus et autour du titre comme sur
// la référence. Téléphone et tablette : une bande de photos au-dessus du badge. Images de fond CSS, chargées
// seulement par la mise en page affichée. Décor seulement (aria-hidden) : le texte porte tout le sens.
function HeroTeams() {
  return (
    <>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 hidden h-[460px] xl:block">
        <div className="bs-enter absolute inset-y-0 left-0 w-[min(35vw,560px)]" style={delay(60)}>
          <div className="bs-hero-team bs-hero-team-left size-full" />
        </div>
        <div className="bs-enter absolute inset-y-0 right-0 w-[min(35vw,560px)]" style={delay(120)}>
          <div className="bs-hero-team bs-hero-team-right size-full" />
        </div>
      </div>
      {/* Voile clair derrière le texte : titre et sous-titre restent parfaitement lisibles au-dessus des photos. */}
      <div aria-hidden="true" className="bs-hero-veil pointer-events-none absolute inset-x-0 top-0 hidden h-[720px] xl:block" />
      <div aria-hidden="true" className="bs-enter pointer-events-none relative h-[210px] sm:h-[270px] xl:hidden">
        <div className="bs-hero-team bs-hero-team-left bs-hero-band-left absolute inset-y-0 left-0 w-[56%]" />
        <div className="bs-hero-team bs-hero-team-right bs-hero-band-right absolute inset-y-0 right-0 w-[56%]" />
      </div>
    </>
  );
}

// Petite étoile scintillante (fixe), comme les éclats de lumière de la référence.
function Twinkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} width="22" height="22" aria-hidden="true">
      <path d="M12 1c.7 6 4.9 10.3 11 11-6.1.7-10.3 4.9-11 11-.7-6.1-4.9-10.3-11-11C7.1 11.3 11.3 7 12 1Z" fill="#fff" style={{ filter: 'drop-shadow(0 0 6px rgb(168 139 255 / .9))' }} />
    </svg>
  );
}
