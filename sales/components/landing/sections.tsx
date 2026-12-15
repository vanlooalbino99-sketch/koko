import Link from 'next/link';
import {
  ArrowRight,
  AudioLines,
  Database,
  Drama,
  FileText,
  PackageOpen,
  ShieldCheck,
  Trophy,
  Briefcase,
  Building2,
  ChartLine,
  Check,
  CirclePlay,
  GraduationCap,
  Headset,
  Lightbulb,
  Mic,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Target,
  UserRound,
  UsersRound,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { LegalLinks } from '@/components/legal/legal-page';
import type { Locale } from '@/lib/domain';
import { planLimits } from '@/lib/billing/plans';
import type { Dictionary } from '@/lib/i18n';
import { format } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import { LightLanguageSwitch } from './header';
import { BsWordmark } from './mark';

// Sections de l'accueil sous l'aperçu : public visé, simulation (composition de la seconde référence),
// fonctionnalités, étapes, FAQ, appel à l'action final et pied de page.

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

const AUDIENCE_ICONS: LucideIcon[] = [Target, Headset, Briefcase, UsersRound, Building2, GraduationCap];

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
                const Icon = AUDIENCE_ICONS[i] ?? Target;
                return (
                  <li
                    key={item}
                    className="flex shrink-0 items-center gap-2.5 font-display text-[19px] font-semibold tracking-[-0.01em] whitespace-nowrap text-[#2b2b45]"
                  >
                    <Icon className="size-[22px] text-[#5a5a78]" strokeWidth={2.2} aria-hidden="true" />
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

export function Simulation({ t }: { t: Dictionary }) {
  const s = t.landing.simulation;
  return (
    <section aria-labelledby="simulation-title" className="mx-auto max-w-[1280px] px-4 sm:px-6">
      <div className="bs-sim-panel relative overflow-hidden rounded-[32px] px-6 py-14 ring-1 ring-[#efe7fb] sm:px-12 lg:px-16 lg:py-20">
        <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <p className="bs-eyebrow">{s.eyebrow}</p>
            <h2 id="simulation-title" className="mt-4 font-display text-[clamp(32px,3.8vw,48px)] leading-[1.08] font-bold tracking-[-0.03em] text-bs-ink text-balance">
              {s.titleStart}
              <span className="bs-accent-text">{s.titleAccent}</span>
            </h2>
            <p className="mt-5 max-w-[520px] text-[17px] leading-relaxed text-bs-ink-2">{s.text}</p>
            <ul className="mt-7 grid gap-3">
              {s.points.map((point) => (
                <li key={point} className="flex items-start gap-3 text-[15.5px] font-medium text-bs-ink">
                  <span className="mt-0.5 grid size-[20px] shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,#7138e8,#d64dbb)]">
                    <Check className="size-3 text-white" strokeWidth={3} aria-hidden="true" />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
            <Link href="/demo" className="bs-btn bs-btn-primary bs-btn-lg mt-9">
              <CirclePlay className="size-5" aria-hidden="true" /> {s.cta}
            </Link>
          </div>

          <div className="relative flex flex-col gap-5 lg:pl-6" aria-hidden="true">
            <div className="bs-bubble max-w-[400px] self-start p-6 sm:w-[82%]">
              <p className="bs-accent-text w-fit font-display text-[20px] font-semibold">{s.prospectName}</p>
              <p className="mt-2 text-[16.5px] leading-snug text-bs-ink">{s.prospectLine}</p>
            </div>
            <div className="hidden items-end gap-1 pl-2 sm:flex">
              <span className="mb-1 size-3 rounded-full bg-[#a845d4]" />
              <span className="grid size-12 place-items-center rounded-full bg-[linear-gradient(135deg,#7138e8,#d64dbb)] shadow-[0_10px_24px_-8px_#a845d4]">
                <Sparkles className="size-6 text-white" />
              </span>
            </div>
            <div className="relative max-w-[410px] self-end sm:-mt-10 sm:w-[84%]">
              <span className="absolute -top-5 -right-4 grid size-14 place-items-center rounded-full bg-[linear-gradient(135deg,#3457f5,#7138e8)] ring-4 ring-white">
                <UserRound className="size-7 text-white" />
              </span>
              <div className="bs-bubble p-6 pr-10">
                <p className="bs-accent-text w-fit font-display text-[20px] font-semibold">{s.repName}</p>
                <p className="mt-2 text-[16.5px] leading-snug text-bs-ink">{s.repLine}</p>
              </div>
              <span className="mt-3 ml-auto flex w-fit items-center gap-2 rounded-full border border-[#e4d6f3] bg-white px-3 py-1.5 text-[12.5px] font-medium text-bs-ink">
                <span className="size-2.5 rounded-full bg-bs-red" />
                <span className="tabular-nums">0:24</span>
                <span className="h-3.5 w-px bg-bs-line" />
                {s.recording}
              </span>
            </div>
            <div className="bs-glass flex max-w-[340px] items-start gap-3 self-start p-4 sm:-mt-4 sm:ml-6">
              <span className="bs-chip" data-tone="orange">
                <Lightbulb className="size-4" />
              </span>
              <span>
                <span className="block text-[13px] font-semibold text-bs-ink">{s.hintTitle}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-bs-ink-2">{s.hint}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const FEATURE_ICONS: LucideIcon[] = [Mic, SlidersHorizontal, Sparkles, ChartLine, Zap, UsersRound];
const FEATURE_TONES = ['violet', 'blue', 'pink', 'green', 'orange', 'violet'] as const;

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
      <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {l.features.map((f, i) => {
          const Icon = FEATURE_ICONS[i] ?? Sparkles;
          return (
            <li key={f.title} className="bs-card bs-card-hover p-7">
              <span className="bs-chip size-12 rounded-[14px]" data-tone={FEATURE_TONES[i] ?? 'violet'}>
                <Icon className="size-[22px]" aria-hidden="true" />
              </span>
              <h3 className="mt-6 text-[18px] font-semibold tracking-[-0.01em] text-bs-ink">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-bs-ink-2">{f.text}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const CAPABILITY_ICONS: LucideIcon[] = [AudioLines, Drama, ShieldCheck, FileText, GraduationCap, Database, Trophy, Target];
const CAPABILITY_TONES = ['violet', 'blue', 'pink', 'orange', 'green', 'blue', 'orange', 'violet'] as const;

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
        <div className="bs-card mt-14 overflow-hidden p-0">
          <div className="hidden grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-6 border-b border-bs-line bg-white px-7 py-4 text-[12.5px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase sm:grid">
            <span>{l.capabilitiesFeature}</span>
            <span>{l.capabilitiesBenefit}</span>
          </div>
          <ul className="divide-y divide-bs-line bg-white">
            {l.capabilities.map((c, i) => {
              const Icon = CAPABILITY_ICONS[i] ?? Sparkles;
              return (
                <li key={c.title} className="grid items-center gap-2 px-7 py-5 transition-colors hover:bg-[#fafaff] sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:gap-6">
                  <span className="flex items-center gap-3.5">
                    <span className="bs-chip size-10 shrink-0 rounded-[12px]" data-tone={CAPABILITY_TONES[i] ?? 'violet'}>
                      <Icon className="size-[19px]" aria-hidden="true" />
                    </span>
                    <span className="text-[16.5px] font-semibold tracking-[-0.01em] text-bs-ink">{c.title}</span>
                    {c.soon && (
                      <span className="rounded-full bg-[#fff4e5] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#a8481a] ring-1 ring-[#ffe1bf]">
                        {l.capabilitiesSoon}
                      </span>
                    )}
                  </span>
                  <span className="pl-[54px] text-[15.5px] leading-relaxed text-bs-ink-2 sm:pl-0">{c.text}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="bs-gradient-border mt-6 grid gap-8 rounded-[24px] p-8 shadow-[0_30px_70px_-34px_rgb(113_56_232/0.45)] sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
          <div>
            <span className="flex flex-wrap items-center gap-3">
              <span className="grid size-12 place-items-center rounded-[14px] bg-[linear-gradient(135deg,#3457f5,#7138e8_60%,#d64dbb)] text-white shadow-[0_12px_24px_-12px_rgb(113_56_232/0.8)]">
                <PackageOpen className="size-[22px]" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-[#fff4e5] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#a8481a] ring-1 ring-[#ffe1bf]">{l.capabilitiesSoon}</span>
            </span>
            <h3 className="mt-6 font-display text-[clamp(24px,3vw,34px)] leading-[1.1] font-bold tracking-[-0.03em] text-bs-ink">{l.byopTitle}</h3>
            <p className="mt-3 text-[16px] leading-relaxed text-bs-ink-2">{l.byopText}</p>
          </div>
          <ol className="grid gap-3">
            {l.byopSteps.map((step, i) => (
              <li key={step} className="flex items-center gap-4 rounded-2xl bg-white px-5 py-4 ring-1 ring-bs-line">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#eef1ff] font-display text-[14px] font-bold text-bs-blue">{i + 1}</span>
                <span className="text-[15px] font-medium text-bs-ink">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function Steps({ t }: { t: Dictionary }) {
  const l = t.landing;
  return (
    <section id="comment-ca-marche" aria-labelledby="steps-title" className="scroll-mt-24 bg-bs-soft py-24 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <SectionHeading id="steps-title" eyebrow={l.stepsEyebrow} title={l.stepsTitle} />
        <ol className="relative mt-14 grid gap-5 md:grid-cols-3 md:gap-6">
          <span aria-hidden="true" className="absolute top-[52px] right-[16%] left-[16%] hidden border-t-2 border-dashed border-[#d9d4f3] md:block" />
          {l.steps.map((step, i) => (
            <li key={step.title} className="bs-card relative p-7">
              <span className="bs-gradient-text block w-fit font-display text-[44px] leading-none font-extrabold tracking-[-0.04em]">0{i + 1}</span>
              <h3 className="mt-5 text-[18px] font-semibold text-bs-ink">{step.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-bs-ink-2">{step.text}</p>
            </li>
          ))}
        </ol>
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
            <span className="bs-chip size-11 rounded-[12px]" data-tone="violet">
              <CirclePlay className="size-5" aria-hidden="true" />
            </span>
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

export function CtaBand({ t, signedIn }: { t: Dictionary; signedIn: boolean }) {
  const l = t.landing;
  return (
    <section aria-labelledby="cta-title" className="mx-auto max-w-[1280px] px-4 pb-24 sm:px-6">
      <div className="bs-cta-band relative overflow-hidden rounded-[32px] px-6 py-16 text-center sm:px-16 sm:py-20">
        <span aria-hidden="true" className="absolute -top-40 -left-24 size-[420px] rounded-full border border-white/15" />
        <span aria-hidden="true" className="absolute -right-32 -bottom-48 size-[520px] rounded-full border border-white/15" />
        <h2 id="cta-title" className="relative font-display text-[clamp(30px,4.4vw,54px)] leading-[1.06] font-bold tracking-[-0.03em] text-white text-balance">
          {l.ctaTitle}
        </h2>
        <p className="relative mx-auto mt-4 max-w-[560px] text-[18px] text-white/90 text-balance">
          {format(l.ctaText, { calls: planLimits('free').monthlyCalls ?? 0 })}
        </p>
        <div className="relative mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center sm:gap-4">
          <Link
            href={signedIn ? '/dashboard' : '/signup'}
            className="bs-btn bs-btn-lg bg-white text-bs-ink shadow-[0_18px_40px_-16px_rgb(23_23_43/0.6)] hover:-translate-y-px hover:bg-[#fbfaff]"
          >
            {signedIn ? t.nav.dashboard : l.ctaPrimary} <ArrowRight className="size-[18px]" aria-hidden="true" />
          </Link>
          <Link href="/demo" className="bs-btn bs-btn-lg border border-white/45 text-white hover:-translate-y-px hover:bg-white/10">
            <CirclePlay className="size-5" aria-hidden="true" /> {l.simulation.cta}
          </Link>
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
