import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LayoutDashboard, Play } from 'lucide-react';
import { enterDemoAction } from '@/app/actions/auth';
import { VerreIcon } from '@/components/verre/icon';
import { PortraitVoix } from '@/components/verre/portrait-voix';
import type { VoxStatic } from '@/components/vox/vox-screen';
import { DEFAULT_DEMO, DEMOS, DEMO_CALL, findDemo } from '@/lib/demo/script';
import { demoSpaceEnabled } from '@/lib/demo/space';
import { format } from '@/lib/i18n/format';
import { getI18n } from '@/lib/server/context';
import { DemoCallScreen } from './demo-call';
import { ImageVerre } from '@/components/apparence/image-verre';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.demo.metaTitle, description: t.demo.metaDescription };
}

// Démo publique, sans compte : l'écran d'appel rejoue un appel écrit à l'avance (voix de synthèse, annoncé comme
// tel), choisi parmi onze (le plombier, 5 sortants, 5 entrants), puis la page montre le rapport et le tableau de
// bord, avec des données d'exemple.
export default async function DemoPage({ searchParams }: { searchParams: Promise<{ call?: string | string[] }> }) {
  const { t, locale } = await getI18n();
  const d = t.demo;
  const asked = (await searchParams).call;
  const call = findDemo(locale, typeof asked === 'string' ? asked : null) ?? DEMO_CALL[locale];
  const inbound = call.direction === 'inbound';
  const data: VoxStatic = {
    appName: t.common.appName,
    nav: [],
    more: [],
    recents: [],
    user: { name: call.seller, plan: d.badge },
    scenario: {
      id: `demo-${call.slug}`,
      family: inbound ? 'inbound' : 'cold_call',
      familyLabel: `${t.enums.direction[call.direction]} · ${call.industry}`,
      language: locale,
      estimatedMinutes: call.minutes,
      objective: call.objective,
      context: call.context,
      chips: [t.enums.difficulty[call.difficulty], t.enums.direction[call.direction]],
      prospect: call.prospect,
      offer: call.offer,
      memo: { steps: call.steps.length ? call.steps : t.call.outline.cold_call, criteria: call.criteria },
      inbound,
    },
    voiceName: null,
    remaining: null,
    blocked: null,
    locale,
    labels: t.call,
    links: { home: '/', live: '/demo', scenario: '/', family: '/demo', newSession: '/signup', quit: '/' },
    demo: { badge: d.badge },
  };

  const others = DEMOS[locale].filter((x) => x.slug !== DEFAULT_DEMO);
  const columns = [
    { key: 'outbound' as const, title: d.outbound, text: d.outboundText, icon: 'phone-outgoing' as const, calls: others.filter((x) => x.direction === 'outbound') },
    { key: 'inbound' as const, title: d.inbound, text: d.inboundText, icon: 'phone-incoming' as const, calls: others.filter((x) => x.direction === 'inbound') },
  ];

  const [during, after, weekly] = d.tour;
  return (
    <>
      <div id="call">
        <DemoCallScreen key={call.slug} data={data} call={call} lang={locale} text={d} />
      </div>

      <section aria-labelledby="gallery-title" className="bs-light bs-app-light border-t border-bs-line bg-white px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 id="gallery-title" className="font-display text-[clamp(28px,3.4vw,40px)] leading-[1.1] font-bold tracking-[-0.03em] text-bs-ink">
            {d.galleryTitle}
          </h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-bs-ink-2">{d.galleryText}</p>
          <div className="mt-10 grid gap-8 lg:grid-cols-2">
            {columns.map(({ key, title, text, icon, calls }) => (
              <div key={key} className="min-w-0">
                <div className="flex items-center gap-3">
                  <VerreIcon name={icon} size={72} className="-my-1.5 -ml-2" />
                  <div>
                    <h3 className="font-display text-[24px] leading-tight font-bold tracking-[-0.03em] text-bs-ink">{title}</h3>
                    <p className="mt-0.5 text-[14px] text-bs-ink-2">{text}</p>
                  </div>
                </div>
                <ul className="mt-5 space-y-3">
                  {calls.map((x) => {
                    const current = x.slug === call.slug;
                    return (
                      <li key={x.slug}>
                        <Link
                          href={`/demo?call=${x.slug}#call`}
                          aria-current={current ? 'true' : undefined}
                          className={`bs-card bs-card-hover flex items-center gap-3 p-3 pr-4 ${current ? 'ring-2 ring-[#3457f5]' : ''}`}
                        >
                          <PortraitVoix face={x.prospect.face} seed={x.prospect.name} size={88} className="max-sm:-my-1 max-sm:-ml-1" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[15.5px] font-semibold text-bs-ink">{x.title}</p>
                            <p className="mt-1 text-[13px] text-bs-ink-2">
                              {x.industry} · {t.enums.difficulty[x.difficulty]} · {format(d.minutes, { n: x.minutes })}
                            </p>
                            <p className="mt-1 truncate text-[13px] text-bs-ink-2">
                              {x.seller} · {x.prospect.name}, {x.prospect.company}
                            </p>
                          </div>
                          {/* Sur téléphone, le bouton n'est plus qu'une flèche ; son mot reste lu par les lecteurs d'écran. */}
                          <span className={`bs-btn h-9 shrink-0 text-[13.5px] max-sm:w-9 max-sm:px-0 sm:px-3.5 ${current ? 'bs-btn-primary' : 'bs-btn-secondary'}`}>
                            <Play className="size-3.5" aria-hidden="true" />
                            <span className="max-sm:sr-only">{current ? d.current : d.listen}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="tour-title" className="bs-light bs-app-light border-t border-bs-line bg-bs-soft px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <h2 id="tour-title" className="font-display text-[clamp(28px,3.4vw,40px)] leading-[1.1] font-bold tracking-[-0.03em] text-bs-ink">
            {d.tourTitle}
          </h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-relaxed text-bs-ink-2">{d.tourText}</p>

          <div className="bs-card relative mt-10 min-h-[300px] overflow-hidden p-6 sm:min-h-[210px] sm:p-8">
            <h3 className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">{during.title}</h3>
            <p className="mt-2 max-w-[44ch] text-[15.5px] leading-relaxed text-bs-ink-2">{during.text}</p>
            <ImageVerre
              src="/verre/v1/souffle-1200.webp"
              srcSet="/verre/v1/souffle-1200.webp 1200w, /verre/v1/souffle-2400.webp 2400w"
              sizes="(min-width: 640px) 760px, 480px"
              alt=""
              width={2400}
              height={900}
              loading="lazy"
              decoding="async"
              className="pointer-events-none absolute right-0 -bottom-10 w-[480px] max-w-none sm:w-[760px] sm:[mask-image:linear-gradient(90deg,transparent_30%,#000_58%)]"
            />
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <figure className="bs-card flex flex-col p-6">
              <h3 className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">{after.title}</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-bs-ink-2">{after.text}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/demo/rapport.webp" alt={d.reportAlt} width={1280} height={1536} loading="lazy" className="mt-5 w-full rounded-xl border border-bs-line shadow-[0_24px_50px_-30px_rgb(52_87_245/0.35)]" />
              <figcaption className="mt-3 text-[12.5px] text-bs-ink-2">{d.sample}</figcaption>
            </figure>
            <figure className="bs-card flex flex-col p-6">
              <h3 className="font-display text-[24px] font-bold tracking-[-0.03em] text-bs-ink">{weekly.title}</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-bs-ink-2">{weekly.text}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/demo/tableau-de-bord.webp"
                alt={d.dashboardLabel}
                width={1280}
                height={1536}
                loading="lazy"
                className="mt-5 w-full rounded-xl border border-bs-line shadow-[0_24px_50px_-30px_rgb(52_87_245/0.35)]"
              />
              <figcaption className="mt-3 text-[12.5px] text-bs-ink-2">{d.sample}</figcaption>
            </figure>
          </div>

          {demoSpaceEnabled() && (
            <form action={enterDemoAction} className="mt-4 flex flex-col items-start gap-4 rounded-[20px] bg-[linear-gradient(120deg,#eef1ff,#f6eeff_55%,#fdf0f8)] p-6 ring-1 ring-[#e7e3fb] sm:flex-row sm:items-center sm:justify-between">
              <p className="flex max-w-2xl items-center gap-3 text-[15.5px] leading-relaxed text-bs-ink">
                <VerreIcon name="layout-dashboard" size={72} className="-my-3 -ml-2" />
                {d.exploreText}
              </p>
              <button className="bs-btn bs-btn-primary h-11 max-w-full shrink-0 px-5 text-[14.5px]">
                <LayoutDashboard className="size-4" aria-hidden="true" />
                {d.explore}
              </button>
            </form>
          )}

          <div className="bs-card mt-12 flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-center gap-4">
              <VerreIcon name="phone-call" size={96} className="-my-3 -ml-3 max-sm:hidden" />
              <div>
                <h2 className="font-display text-[32px] leading-[1.05] font-bold tracking-[-0.04em] text-bs-ink sm:text-[40px]">{d.ctaTitle}</h2>
                <p className="mt-2 text-[16px] text-bs-ink-2">{d.ctaText}</p>
              </div>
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
