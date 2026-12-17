import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, LayoutDashboard, PhoneIncoming, PhoneOutgoing, Play } from 'lucide-react';
import { enterDemoAction } from '@/app/actions/auth';
import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import type { VoxStatic } from '@/components/vox/vox-screen';
import { DEFAULT_DEMO, DEMOS, DEMO_CALL, findDemo } from '@/lib/demo/script';
import { demoSpaceEnabled } from '@/lib/demo/space';
import { format } from '@/lib/i18n/format';
import { getI18n } from '@/lib/server/context';
import { DemoCallScreen } from './demo-call';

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
    { key: 'outbound' as const, title: d.outbound, text: d.outboundText, icon: PhoneOutgoing, calls: others.filter((x) => x.direction === 'outbound') },
    { key: 'inbound' as const, title: d.inbound, text: d.inboundText, icon: PhoneIncoming, calls: others.filter((x) => x.direction === 'inbound') },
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
            {columns.map(({ key, title, text, icon: Icon, calls }) => (
              <div key={key}>
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-[linear-gradient(135deg,#eef1ff,#f6eeff)] text-[#3457f5] ring-1 ring-[#e7e3fb]">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[18px] font-semibold text-bs-ink">{title}</h3>
                    <p className="text-[13.5px] text-bs-ink-2">{text}</p>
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
                          className={`bs-card bs-card-hover flex items-center gap-4 p-4 ${current ? 'ring-2 ring-[#3457f5]' : ''}`}
                        >
                          <ProspectAvatar face={x.prospect.face} size={52} />
                          <div className="min-w-0 flex-1">
                            <p className="text-[15.5px] font-semibold text-bs-ink">{x.title}</p>
                            <p className="mt-1 text-[13px] text-bs-ink-2">
                              {x.industry} · {t.enums.difficulty[x.difficulty]} · {format(d.minutes, { n: x.minutes })}
                            </p>
                            <p className="mt-1 truncate text-[13px] text-bs-ink-2">
                              {x.seller} · {x.prospect.name}, {x.prospect.company}
                            </p>
                          </div>
                          <span className={`bs-btn h-9 shrink-0 px-3.5 text-[13.5px] ${current ? 'bs-btn-primary' : 'bs-btn-secondary'}`}>
                            <Play className="size-3.5" aria-hidden="true" />
                            {current ? d.current : d.listen}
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

          <div className="bs-card mt-10 p-6">
            <h3 className="text-[17px] font-semibold text-bs-ink">{during.title}</h3>
            <p className="mt-1.5 text-[14.5px] leading-relaxed text-bs-ink-2">{during.text}</p>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <figure className="bs-card flex flex-col p-6">
              <h3 className="text-[17px] font-semibold text-bs-ink">{after.title}</h3>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-bs-ink-2">{after.text}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/demo/rapport.webp" alt={d.reportAlt} width={1440} height={1379} loading="lazy" className="mt-5 w-full rounded-xl border border-bs-line shadow-[0_24px_50px_-30px_rgb(52_87_245/0.35)]" />
              <figcaption className="mt-3 text-[12.5px] text-bs-ink-2">{d.sample}</figcaption>
            </figure>
            <figure className="bs-card flex flex-col p-6">
              <h3 className="text-[17px] font-semibold text-bs-ink">{weekly.title}</h3>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-bs-ink-2">{weekly.text}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/demo/tableau-de-bord.webp"
                alt={d.dashboardLabel}
                width={1184}
                height={864}
                loading="lazy"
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
