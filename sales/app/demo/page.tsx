import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LayoutDashboard } from 'lucide-react';
import { enterDemoAction } from '@/app/actions/auth';
import type { VoxStatic } from '@/components/vox/vox-screen';
import { DEMO_CALL } from '@/lib/demo/script';
import { demoSpaceEnabled } from '@/lib/demo/space';
import type { Difficulty } from '@/lib/domain';
import { CATALOG } from '@/lib/scenarios/catalog';
import { getI18n } from '@/lib/server/context';
import { DemoCallScreen } from './demo-call';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.demo.metaTitle, description: t.demo.metaDescription };
}

// Démo publique, sans compte : l'écran d'appel rejoue un appel à froid écrit à l'avance (voix de synthèse,
// annoncé comme tel), puis la page montre le rapport et le tableau de bord, avec des données d'exemple.
export default async function DemoPage() {
  const { t, locale } = await getI18n();
  const d = t.demo;
  const call = DEMO_CALL[locale];
  const entry = CATALOG.find((e) => e.slug === `cold-call-ai-receptionist-${locale}`)!;
  const { meta, content } = entry;
  const data: VoxStatic = {
    appName: t.common.appName,
    nav: [],
    more: [],
    recents: [],
    user: { name: call.seller, plan: d.badge },
    scenario: {
      id: 'demo',
      family: meta.family,
      familyLabel: t.enums.family[meta.family],
      language: locale,
      estimatedMinutes: meta.estimatedMinutes,
      objective: content.objective,
      context: content.context,
      chips: [
        t.enums.difficulty[meta.difficulty as Difficulty],
        t.enums.personality[content.prospect.personality],
        t.enums.decisionPower[content.prospect.decisionPower],
      ],
      prospect: {
        name: content.prospect.name,
        role: content.prospect.role,
        company: content.prospect.company,
        publicProfile: content.prospect.publicProfile,
      },
      offer: { name: content.offer.name, price: content.offer.price },
      memo: { steps: t.call.outline[meta.family], criteria: content.successCriteria },
    },
    voiceName: null,
    remaining: null,
    blocked: null,
    locale,
    labels: t.call,
    links: { home: '/', live: '/demo', scenario: '/', family: '/demo', newSession: '/signup', quit: '/' },
    demo: { badge: d.badge },
  };

  const [during, after, weekly] = d.tour;
  return (
    <>
      <DemoCallScreen data={data} call={call} lang={locale} text={d} />

      <section aria-labelledby="tour-title" className="bs-light bs-app-light border-t border-bs-line bg-bs-soft px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 id="tour-title" className="font-display text-[clamp(28px,3.4vw,40px)] leading-[1.1] font-bold tracking-[-0.03em] text-bs-ink">
            {d.tourTitle}
          </h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-bs-ink-2">{d.tourText}</p>

          <div className="bs-card mt-10 p-6">
            <h3 className="text-[17px] font-semibold text-bs-ink">{during.title}</h3>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-bs-ink-2">{during.text}</p>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <figure className="bs-card flex flex-col p-6">
              <h3 className="text-[17px] font-semibold text-bs-ink">{after.title}</h3>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-bs-ink-2">{after.text}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/demo/rapport.webp" alt={d.reportAlt} width={1440} height={1374} loading="lazy" className="mt-5 w-full rounded-xl border border-bs-line shadow-[0_24px_50px_-30px_rgb(52_87_245/0.35)]" />
              <figcaption className="mt-3 text-[12.5px] text-bs-ink-2">{d.sample}</figcaption>
            </figure>
            <figure className="bs-card flex flex-col p-6">
              <h3 className="text-[17px] font-semibold text-bs-ink">{weekly.title}</h3>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-bs-ink-2">{weekly.text}</p>
              <video
                src="/demo/tableau-de-bord.mp4"
                poster="/demo/tableau-de-bord.jpg"
                aria-label={d.dashboardLabel}
                width={1168}
                height={864}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                className="mt-5 w-full rounded-xl border border-bs-line shadow-[0_24px_50px_-30px_rgb(52_87_245/0.35)]"
              />
              <figcaption className="mt-3 text-[12.5px] text-bs-ink-2">{d.sample}</figcaption>
            </figure>
          </div>

          {demoSpaceEnabled() && (
            <form action={enterDemoAction} className="mt-4 flex flex-col items-start gap-4 rounded-[20px] bg-[linear-gradient(120deg,#eef1ff,#f6eeff_55%,#fdf0f8)] p-6 ring-1 ring-[#e7e3fb] sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-2xl text-[14.5px] leading-relaxed text-bs-ink">{d.exploreText}</p>
              <button className="bs-btn bs-btn-primary h-11 shrink-0 px-5 text-[14.5px]">
                <LayoutDashboard className="size-4" aria-hidden="true" />
                {d.explore}
              </button>
            </form>
          )}

          <div className="bs-card mt-12 flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="font-display text-[26px] leading-tight font-bold tracking-[-0.025em] text-bs-ink">{d.ctaTitle}</h2>
              <p className="mt-1.5 text-[15px] text-bs-ink-2">{d.ctaText}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/" className="bs-btn bs-btn-secondary h-11 px-5 text-[14.5px]">
                {d.home}
              </Link>
              <Link
                href="/signup"
                className="bs-btn bs-btn-primary h-11 px-5 text-[14.5px]"
              >
                {d.cta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
