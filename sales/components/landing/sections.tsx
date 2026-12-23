import Link from 'next/link';
import { ArrowRight, CirclePlay, Plus } from 'lucide-react';
import { LegalLinks } from '@/components/legal/legal-page';
import { VoixAnneau } from '@/components/verre/anneau';
import { PubVideo } from '@/components/pub/pub-video';
import { VerreIcon, type VerreName } from '@/components/verre/icon';
import type { Locale } from '@/lib/domain';
import { planLimits } from '@/lib/billing/plans';
import type { Dictionary } from '@/lib/i18n';
import { format } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import { FeatureGrid } from './features';
import { LightLanguageSwitch } from './header';
import { BsWordmark } from './mark';

// Sections de l'accueil sous l'aperçu : public visé, simulation (le prospect et sa voix en verre soufflé),
// fonctionnalités (components/landing/features.tsx), étapes, FAQ, appel à l'action final et pied de page.

function SectionHeading({ eyebrow, title, subtitle, id, className }: { eyebrow: string; title: React.ReactNode; subtitle?: string; id: string; className?: string }) {
  return (
    <div className={cn('mx-auto max-w-[760px] text-center', className)}>
      <p className="bs-eyebrow">{eyebrow}</p>
      <h2 id={id} className="mt-4 font-display text-[clamp(30px,4vw,48px)] leading-[1.08] font-bold tracking-[-0.03em] text-bs-ink text-balance">
        {title}
      </h2>
      {subtitle && <p className="mx-auto mt-4 max-w-[600px] text-[17px] leading-relaxed text-bs-ink-2 text-pretty">{subtitle}</p>}
    </div>
  );
}

const AUDIENCE_ICONS: VerreName[] = ['target', 'headset', 'briefcase', 'users-round', 'building', 'graduation-cap'];

// Bande du public visé : elle défile vers la gauche sans fin (demande d'albino, 7 décembre). La liste est répétée
// quatre fois pour que le défilement boucle sans trou, quelle que soit la largeur ; seule la première est lue par
// les lecteurs d'écran. Pause au survol ; liste immobile et centrée si l'utilisateur réduit les animations
// (styles .bs-marquee dans app/bs-light.css).
const AUDIENCE_COPIES = 4;

export function Audience({ t }: { t: Dictionary }) {
  const l = t.landing;
  return (
    <section aria-label={l.audienceLead} className="mx-auto max-w-[1280px] px-4 pt-4 pb-20 sm:px-6">
      <p className="text-center text-[14.5px] font-medium text-bs-ink-2">{l.audienceLead}</p>
      <div className="bs-marquee mt-7">
        <div className="bs-marquee-track">
          {Array.from({ length: AUDIENCE_COPIES }, (_, copy) => (
            <ul key={copy} className="bs-marquee-row" aria-hidden={copy > 0 ? true : undefined}>
              {l.audience.map((item, i) => {
                return (
                  <li
                    key={item}
                    className="flex shrink-0 items-center gap-2.5 font-display text-[20px] font-semibold tracking-[-0.015em] whitespace-nowrap text-bs-ink"
                  >
                    <VerreIcon name={AUDIENCE_ICONS[i] ?? 'target'} size={42} eager />
                    {item}
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}

// Portrait du prospect de l'exemple (photo générée, public/faces/hd1).
const SOPHIE = 1036;

// L'appel : le prospect au centre, sa voix en couronne de verre autour de lui, et la conversation posée dessus.
// Pub BlackStart en 10 secondes (vidéos d'albino refaites en français et en anglais, public/pub/v1).
export function Pub({ t, locale }: { t: Dictionary; locale: string }) {
  const l = t.landing.pub;
  const lang = locale === 'en' ? 'en' : 'fr';
  return (
    <section aria-labelledby="pub-title" className="mx-auto max-w-[1280px] px-4 pt-16 sm:px-6 lg:pt-24">
      <SectionHeading
        id="pub-title"
        eyebrow={l.eyebrow}
        title={
          <>
            {l.titleStart}
            <span className="bs-accent-text">{l.titleAccent}</span>
          </>
        }
        subtitle={l.text}
      />
      {/* Format large sur ordinateur et tablette, carré sur téléphone (textes lisibles). Une vidéo cachée n'est jamais
          téléchargée : elle n'entre pas dans l'écran. */}
      <div className="bs-card mx-auto mt-12 hidden max-w-[1120px] overflow-hidden rounded-[28px] p-0 sm:block">
        <PubVideo src={`/pub/v1/pub-large-${lang}.mp4`} poster={`/pub/v1/pub-large-${lang}.jpg`} width={1280} height={720} label={l.label} play={l.play} replay={l.replay} />
      </div>
      <div className="bs-card mx-auto mt-10 max-w-[480px] overflow-hidden rounded-[24px] p-0 sm:hidden">
        <PubVideo src={`/pub/v1/pub-carre-${lang}.mp4`} poster={`/pub/v1/pub-carre-${lang}.jpg`} width={720} height={720} label={l.label} play={l.play} replay={l.replay} />
      </div>
    </section>
  );
}

export function Simulation({ t }: { t: Dictionary }) {
  const s = t.landing.simulation;
  return (
    <section aria-labelledby="simulation-title" className="mx-auto max-w-[1280px] px-4 pt-6 sm:px-6 lg:pt-14">
      <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-10">
        <div>
          <p className="bs-eyebrow">{s.eyebrow}</p>
          <h2 id="simulation-title" className="mt-4 font-display text-[clamp(34px,4.4vw,58px)] leading-[1.03] font-bold tracking-[-0.038em] text-bs-ink text-balance">
            {s.titleStart}
            <span className="bs-accent-text">{s.titleAccent}</span>
          </h2>
          <p className="mt-6 max-w-[500px] text-[17.5px] leading-relaxed text-bs-ink-2 text-pretty">{s.text}</p>
          <ul className="mt-8 max-w-[500px] divide-y divide-bs-line border-y border-bs-line">
            {s.points.map((point, i) => (
              <li key={point} className="flex items-center gap-4 py-3.5 text-[16px] font-medium text-bs-ink">
                <VerreIcon name={(['drama', 'gauge', 'message-square-quote'] as const)[i % 3]} size={44} className="-ml-1" />
                {point}
              </li>
            ))}
          </ul>
          <Link href="/demo" className="bs-btn bs-btn-primary bs-btn-lg mt-9">
            <CirclePlay className="size-5" aria-hidden="true" /> {s.cta}
          </Link>
        </div>

        {/* Sur téléphone, les bulles passent au-dessus et au-dessous du portrait : le visage reste entier. */}
        <div className="relative mx-auto w-full max-w-[640px] pt-16 pb-24 sm:p-0" aria-hidden="true">
          <div className="relative aspect-square w-full">
            <VoixAnneau bars={84} inner={0.62} depart={0.6} className="absolute inset-0 size-full" />
            <span className="absolute inset-[21.5%]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/faces/hd1/${SOPHIE}.webp`}
                width={480}
                height={480}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-full rounded-full object-cover shadow-[0_0_0_7px_#fff,0_40px_70px_-30px_rgb(60_36_170/0.55)]"
              />
            </span>
            <span className="bs-plaque absolute top-[66%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap text-bs-ink sm:top-[73%]">
              <span className="size-2.5 rounded-full bg-bs-red" />
              <span className="tabular-nums">0:24</span>
              <span className="h-3.5 w-px bg-bs-line" />
              {s.recording}
            </span>
          </div>
          <span className="bs-plaque absolute top-0 right-0 sm:top-[3%] block w-[62%] max-w-[300px] rounded-br-md p-4 sm:p-5 lg:-right-2">
            <span className="block text-[13px] font-semibold text-[#5a2fd0]">{s.prospectName}</span>
            <span className="mt-1 block text-[15px] leading-snug text-bs-ink sm:text-[16.5px]">{s.prospectLine}</span>
          </span>
          <span className="bs-plaque absolute bottom-0 left-0 block sm:bottom-[1%] w-[66%] max-w-[330px] rounded-bl-md bg-[linear-gradient(135deg,#3b52ff,#6a35ff)] p-4 text-white sm:p-5 lg:-left-4">
            <span className="block text-[13px] font-semibold text-white/85">{s.repName}</span>
            <span className="mt-1 block text-[15px] leading-snug sm:text-[16.5px]">{s.repLine}</span>
          </span>
          <span className="bs-plaque absolute right-0 bottom-[17%] hidden max-w-[238px] items-start gap-2.5 p-3.5 pr-4 sm:flex lg:-right-3">
            <VerreIcon name="lightbulb" size={40} className="-mt-0.5 -ml-1" />
            <span>
              <span className="block text-[13px] font-semibold text-bs-ink">{s.hintTitle}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-bs-ink-2">{s.hint}</span>
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}

export function Features({ t }: { t: Dictionary }) {
  const l = t.landing;
  return (
    <section id="fonctionnalites" aria-labelledby="features-title" className="mx-auto max-w-[1280px] scroll-mt-24 px-4 py-24 sm:px-6 sm:py-32">
      <SectionHeading
        id="features-title"
        eyebrow={l.featuresEyebrow}
        title={
          <>
            {l.featuresTitleStart}
            <span className="bs-accent-text">{l.featuresTitleAccent}</span>
          </>
        }
        subtitle={l.featuresSubtitle}
      />
      <FeatureGrid l={l} />
    </section>
  );
}

const CAPABILITY_ICONS: VerreName[] = ['audio-lines', 'drama', 'shield-check', 'file-text', 'graduation-cap', 'database', 'trophy', 'target'];

// Fonctionnalités et leur intérêt commercial (tableau demandé par albino le 15/12/2026), puis « Bring Your Own
// Product ». Ce qui n'est pas encore dans l'application porte la mention « Bientôt ».
export function Capabilities({ t }: { t: Dictionary }) {
  const l = t.landing;
  return (
    <section id="avantages" aria-labelledby="capabilities-title" className="bg-bs-soft py-24 sm:py-32">
      <div className="mx-auto max-w-[1280px] scroll-mt-24 px-4 sm:px-6">
        <SectionHeading
          id="capabilities-title"
          eyebrow={l.capabilitiesEyebrow}
          title={
            <>
              {l.capabilitiesTitleStart}
              <span className="bs-accent-text">{l.capabilitiesTitleAccent}</span>
            </>
          }
          subtitle={l.capabilitiesSubtitle}
        />
        <div className="bs-card mt-14 overflow-hidden rounded-[28px] p-0">
          <div className="hidden grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-6 border-b border-bs-line bg-white px-7 py-4 text-[12.5px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase sm:grid">
            <span>{l.capabilitiesFeature}</span>
            <span>{l.capabilitiesBenefit}</span>
          </div>
          <ul className="divide-y divide-bs-line bg-white">
            {l.capabilities.map((c, i) => {
              return (
                <li key={c.title} className="grid items-center gap-1 px-5 py-3.5 transition-colors hover:bg-[#fafaff] sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:gap-6 sm:px-7">
                  <span className="flex items-center gap-4">
                    <VerreIcon name={CAPABILITY_ICONS[i] ?? 'sparkles'} size={54} />
                    <span className="font-display text-[18.5px] font-semibold tracking-[-0.015em] text-bs-ink">{c.title}</span>
                    {c.soon && (
                      <span className="rounded-full bg-[#e6f0ff] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0b3a8f] ring-1 ring-[#cfe0ff]">
                        {l.capabilitiesSoon}
                      </span>
                    )}
                  </span>
                  <span className="pl-[70px] text-[16px] leading-relaxed text-bs-ink-2 sm:pl-0">{c.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="bs-card relative mt-6 grid gap-8 overflow-hidden rounded-[28px] p-7 sm:p-10 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-10 lg:pl-8">
          <VerreIcon name="package-open" size={190} className="bs-objet -my-4 -ml-3 lg:my-0 lg:ml-0" />
          <div>
            <span className="rounded-full bg-[#e6f0ff] px-2.5 py-1 text-[12px] font-semibold text-[#0b3a8f] ring-1 ring-[#cfe0ff]">{l.capabilitiesSoon}</span>
            <h3 className="mt-4 font-display text-[clamp(26px,3vw,38px)] leading-[1.06] font-bold tracking-[-0.035em] text-bs-ink">{l.byopTitle}</h3>
            <p className="mt-3 text-[16px] leading-relaxed text-bs-ink-2 text-pretty">{l.byopText}</p>
          </div>
          <ol className="relative grid gap-3 lg:pl-2">
            {l.byopSteps.map((step, i) => (
              <li key={step} className="flex items-center gap-4 rounded-2xl bg-bs-soft px-5 py-4 ring-1 ring-bs-line">
                <span className="font-display text-[26px] leading-none font-bold tracking-[-0.04em] tabular-nums" style={{ color: ['#3b52ff', '#8a35f0', '#d63fb6'][i % 3] }}>
                  {i + 1}
                </span>
                <span className="text-[15px] font-medium text-bs-ink">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

const STEP_ICONS: VerreName[] = ['user-round-search', 'mic', 'graduation-cap'];

// Trois étapes enfilées sur un même tube de verre : le souffle entre bleu, il ressort pêche.
export function Steps({ t }: { t: Dictionary }) {
  const l = t.landing;
  return (
    <section id="comment-ca-marche" aria-labelledby="steps-title" className="scroll-mt-24 overflow-hidden bg-bs-soft pt-6 pb-24 sm:pb-32">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <SectionHeading id="steps-title" eyebrow={l.stepsEyebrow} title={l.stepsTitle} />
        <div className="relative mt-12">
          <svg viewBox="0 0 1600 200" aria-hidden="true" className="pointer-events-none absolute top-0 left-1/2 hidden h-[200px] w-[1600px] -translate-x-1/2 overflow-visible md:block">
            <g className="bs-verre">
              <path d="M-20 150 C120 150 190 100 385 100 S650 34 800 100 S1080 166 1215 100 S1480 50 1620 62" fill="none" stroke="url(#verre-marque)" strokeWidth="16" strokeLinecap="round" />
            </g>
          </svg>
          <ol className="relative grid gap-12 md:grid-cols-3 md:gap-8">
            {l.steps.map((step, i) => (
              <li key={step.title} className="mx-auto max-w-[340px] text-center">
                <span className="mx-auto grid size-[200px] place-items-center rounded-full bg-white shadow-[inset_0_0_0_1px_#ececf3,0_40px_70px_-40px_rgb(60_36_170/0.5)]">
                  <VerreIcon name={STEP_ICONS[i] ?? 'sparkles'} size={148} />
                </span>
                <h3 className="mt-7 font-display text-[24px] leading-tight font-semibold tracking-[-0.025em] text-bs-ink">
                  <span className="mr-2 text-[#8a35f0] tabular-nums">{i + 1}.</span>
                  {step.title}
                </h3>
                <p className="mt-2 text-[16px] leading-relaxed text-bs-ink-2 text-pretty">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function Faq({ t }: { t: Dictionary }) {
  const l = t.landing;
  const trial = planLimits('free');
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto max-w-[1280px] scroll-mt-24 px-4 py-24 sm:px-6 sm:py-32">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
        <div>
          <p className="bs-eyebrow">{l.faqEyebrow}</p>
          <h2 id="faq-title" className="mt-4 font-display text-[clamp(30px,4vw,48px)] leading-[1.08] font-bold tracking-[-0.03em] text-bs-ink">
            {l.faqTitle}
          </h2>
          <Link href="/demo" className="bs-card bs-card-hover mt-8 flex items-center gap-4 p-5">
            <VerreIcon name="circle-play" size={56} />
            <span className="flex-1">
              <span className="block text-[15.5px] font-semibold text-bs-ink">{l.nav.demo}</span>
              <span className="mt-0.5 block text-[14px] text-bs-ink-2">{l.nav.demoText}</span>
            </span>
            <ArrowRight className="size-5 text-bs-violet" aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-3">
          {l.faq.map((item) => (
            <details key={item.q} className="bs-faq bs-card group px-6 py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16.5px] font-semibold text-bs-ink">
                {item.q}
                <span className="bs-faq-icon grid size-8 shrink-0 place-items-center rounded-full bg-bs-soft text-bs-violet ring-1 ring-bs-line">
                  <Plus className="size-4" aria-hidden="true" />
                </span>
              </summary>
              <p className="pb-5 text-[15.5px] leading-relaxed text-bs-ink-2">
                {format(item.a, { calls: trial.monthlyCalls ?? 0, minutes: trial.maxCallMinutes, scenarios: trial.privateScenarios ?? 0 })}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

// Appel final : l'onde de verre part basse sous le texte et monte vers la droite.
export function CtaBand({ t, signedIn }: { t: Dictionary; signedIn: boolean }) {
  const l = t.landing;
  return (
    <section aria-labelledby="cta-title" className="mx-auto max-w-[1360px] px-4 pb-24 sm:px-6">
      <div className="relative overflow-hidden rounded-[36px] bg-white shadow-[inset_0_0_0_1px_#ececf3,0_60px_120px_-70px_rgb(70_40_200/0.55)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/verre/v1/souffle-1200.webp"
          srcSet="/verre/v1/souffle-1200.webp 1200w, /verre/v1/souffle-2400.webp 2400w"
          sizes="(min-width: 1360px) 1310px, max(100vw, 900px)"
          width={2400}
          height={900}
          alt=""
          loading="lazy"
          decoding="async"
          className="pointer-events-none absolute right-0 bottom-0 w-[max(100%,740px)] max-w-none sm:w-[max(100%,900px)]"
        />
        <div className="relative px-6 pt-12 pb-[250px] sm:px-14 sm:pt-16 sm:pb-[300px] lg:max-w-[760px] lg:pb-[310px]">
          <h2 id="cta-title" className="font-display text-[clamp(36px,5vw,68px)] leading-[1] font-bold tracking-[-0.045em] text-bs-ink text-balance">
            {l.ctaTitle}
          </h2>
          <p className="mt-5 max-w-[480px] text-[18px] leading-relaxed text-bs-ink-2 text-pretty">{format(l.ctaText, { calls: planLimits('free').monthlyCalls ?? 0 })}</p>
          <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
            <Link href={signedIn ? '/dashboard' : '/signup'} className="bs-btn bs-btn-primary bs-btn-lg">
              {signedIn ? t.nav.dashboard : l.ctaPrimary} <ArrowRight className="size-[18px]" aria-hidden="true" />
            </Link>
            <Link href="/demo" className="bs-btn bs-btn-secondary bs-btn-lg">
              <CirclePlay className="size-5" aria-hidden="true" /> {l.simulation.cta}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter({ t, locale, signedIn }: { t: Dictionary; locale: Locale; signedIn: boolean }) {
  const l = t.landing;
  const f = l.footer;
  const columns = [
    {
      title: f.product,
      links: [
        { href: '#fonctionnalites', label: l.nav.features },
        { href: '#tarifs', label: l.nav.pricing },
        { href: '/demo', label: l.nav.demo },
      ],
    },
    {
      title: f.resources,
      links: [
        { href: '#comment-ca-marche', label: l.nav.how },
        { href: '#faq', label: l.nav.faq },
        signedIn ? { href: '/dashboard', label: t.nav.dashboard } : { href: '/login', label: l.login },
      ],
    },
  ];
  return (
    <footer id="entreprise" className="scroll-mt-24 border-t border-bs-line bg-bs-soft">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.3fr_0.8fr_0.8fr_1.3fr]">
        <div>
          <BsWordmark product={t.common.appName} />
          <p className="mt-4 max-w-[300px] text-[14.5px] leading-relaxed text-bs-ink-2">{f.tagline}</p>
          <LightLanguageSwitch locale={locale} label={t.common.language} className="mt-6 w-fit" />
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <p className="text-[13px] font-bold tracking-[0.06em] text-bs-ink uppercase">{col.title}</p>
            <ul className="mt-4 grid gap-3">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-[14.5px] text-bs-ink-2 transition-colors hover:text-bs-blue">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div>
          <p className="text-[13px] font-bold tracking-[0.06em] text-bs-ink uppercase">{f.company}</p>
          <p className="mt-4 text-[14.5px] leading-relaxed text-bs-ink-2">{f.about}</p>
        </div>
      </div>
      <div className="border-t border-bs-line">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-6 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p className="text-[13px] text-bs-ink-2">{f.rights}</p>
          <LegalLinks t={t} />
        </div>
      </div>
    </footer>
  );
}
