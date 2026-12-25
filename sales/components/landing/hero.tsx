import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, Check, ChevronRight, Sparkles } from 'lucide-react';
import type { Locale } from '@/lib/domain';
import type { Dictionary } from '@/lib/i18n';
import { VerreIcon, type VerreName } from '@/components/verre/icon';
import { DashboardPreview, type ChartPeriod } from './dashboard-preview';
import { ImageVerre } from '@/components/apparence/image-verre';

// Accueil, partie haute : composition centrée de la capture de référence (badge, titre en dégradé sur deux
// lignes, deux boutons, trois garanties), objets de verre dans les marges, l'onde de voix en verre soufflé bord à
// bord, puis l'aperçu du tableau de bord posé devant elle.

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

export function Hero({ t, locale, signedIn }: { t: Dictionary; locale: Locale; signedIn: boolean }) {
  const l = t.landing;
  const startHref = signedIn ? '/dashboard' : '/signup';
  return (
    <section className="bs-hero-light relative overflow-hidden pb-20 sm:pb-28">
      <HeroTeams />

      <div className="relative mx-auto -mt-8 max-w-[1280px] px-4 sm:-mt-10 sm:px-6 xl:mt-0 xl:pt-[76px]">
        <Objet name="chart-column" size={132} rotate="-6deg" className="absolute top-[300px] left-[3%] hidden lg:block xl:top-[372px]" style={delay(620)} label={l.floating.analytics} />
        <Objet name="trending-up" size={138} rotate="4deg" className="absolute top-[270px] right-[3%] hidden lg:block xl:top-[340px]" style={delay(700)} label={l.floating.performance} />

        <div className="mx-auto max-w-[1120px] text-center">
          <a href="#fonctionnalites" className="bs-pill bs-enter" style={delay(0)}>
            <Sparkles className="size-4 text-bs-violet" aria-hidden="true" />
            {l.badge}
            <ChevronRight className="size-4 text-bs-violet" aria-hidden="true" />
          </a>
          <h1 className="mt-7 font-display text-[clamp(36px,5.6vw,74px)] leading-[1.05] xl:text-[clamp(60px,5vw,74px)] font-extrabold tracking-[-0.035em] text-balance" style={delay(80)}>
            <span className="bs-gradient-text bs-arrive-ligne mx-auto block w-fit pb-1" style={delay(80)}>{l.titleLine1}</span>
            <span className="bs-gradient-text bs-arrive-ligne mx-auto block w-fit pb-1" style={delay(200)}>{l.titleLine2}</span>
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

        {/* L'onde de voix, bord à bord : elle sort de l'écran des deux côtés, l'aperçu est posé devant sa lumière. */}
        <div aria-hidden="true" className="bs-onde bs-arrive-onde mt-2 sm:-mt-4 xl:-mt-[84px]">
          <ImageVerre src="/verre/v1/onde-1600.webp" srcSet="/verre/v1/onde-1600.webp 1600w, /verre/v1/onde-3200.webp 3200w" sizes="max(100vw, 1080px)" width={3200} height={1000} alt="" decoding="async" fetchPriority="high" />
        </div>

        <div id="produit" className="bs-scene relative mx-auto -mt-[clamp(24px,4.6vw,86px)] max-w-[1120px] scroll-mt-28">
          {/* À gauche, la plaque couvre la partie vide de la barre latérale ; à droite, l'étoile reste dans la marge. */}
          <PlaqueConversion className="absolute top-[560px] -left-[92px] z-10 hidden xl:block" style={delay(760)} l={l.floating} />
          <Objet name="sparkles" size={124} rotate="6deg" className="absolute top-[250px] -right-[92px] z-10 hidden xl:block" style={delay(840)} label={l.floating.ai} />
          <div className="bs-scene-plan">
            <div className="bs-preview-frame bs-enter" style={delay(420)} role="figure" aria-label={l.preview.label}>
              <DashboardPreview p={l.preview} periods={chartPeriods(locale)} sparks={SPARKS} />
            </div>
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

// Objets de verre soufflé posés dans les marges : immobiles, ils n'entrent qu'une fois avec le reste de la page.
function Objet({ name, size, rotate, label, className, style }: { name: VerreName; size: number; rotate: string; label: string; className?: string; style?: CSSProperties }) {
  return (
    <div className={className} aria-hidden="true" title={label}>
      <div className="bs-enter" style={style}>
        <div style={{ transform: `rotate(${rotate})` }}>
          <VerreIcon name={name} size={size} eager className="bs-objet" />
        </div>
      </div>
    </div>
  );
}

// Taux de closing : une plaque claire avec son anneau en tubes de verre (données d'exemple, comme l'aperçu).
function PlaqueConversion({ className, style, l }: { className?: string; style?: CSSProperties; l: Dictionary['landing']['floating'] }) {
  const c = 2 * Math.PI * 24;
  return (
    <div className={className} aria-hidden="true">
      <div className="bs-enter" style={style}>
        <div className="bs-plaque flex w-[228px] -rotate-[4deg] items-center gap-4 p-4">
          <svg viewBox="0 0 64 64" className="size-[60px] shrink-0 -rotate-90 overflow-visible">
            <circle cx="32" cy="32" r="24" fill="none" stroke="#ecebf6" strokeWidth="10" />
            <g className="bs-verre-fin" fill="none" strokeWidth="10" strokeLinecap="round">
              <circle cx="32" cy="32" r="24" stroke="#ff9e74" strokeDasharray={`${c * 0.2} ${c}`} strokeDashoffset={-c * 0.72} />
              <circle cx="32" cy="32" r="24" stroke="#5a35ff" strokeDasharray={`${c * 0.6} ${c}`} strokeDashoffset={-c * 0.03} />
            </g>
          </svg>
          <span>
            <span className="block text-[12px] font-medium text-bs-ink-2">{l.closing}</span>
            <span className="block text-[23px] leading-tight font-bold tracking-[-0.02em] text-bs-ink tabular-nums">{l.closingValue}</span>
            <span className="mt-0.5 block text-[11.5px] font-semibold text-[#12855a]">{l.closingDelta}</span>
          </span>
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
      {/* Taille liée à la largeur de l'écran : les visages restent au-dessus et à côté du titre, jamais dessous. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 hidden h-[min(25.7vw,460px)] overflow-hidden xl:block">
        <div className="bs-enter absolute inset-y-0 -left-[1.9vw] w-[min(28vw,520px)]" style={delay(60)}>
          <div className="bs-hero-team bs-hero-team-left size-full" />
        </div>
        <div className="bs-enter absolute inset-y-0 -right-[1.9vw] w-[min(28vw,520px)]" style={delay(120)}>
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
