import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowRight, Banknote, Building2, Gauge as GaugeIcon, Percent, Repeat, Sparkles, UserMinus } from 'lucide-react';
import { Change } from '@/components/cockpit/change';
import {
  AreaSpark,
  AreaWave,
  Bars,
  bucketRanges,
  buckets,
  Bubbles,
  DotMatrix,
  DottedLine,
  FunnelFlow,
  Gauge,
  GlassRing,
  HEX_COLORS,
  HexHealth,
  PLAN_COLORS,
  PlanDonut,
  rolling,
  TrendLine,
} from '@/components/cockpit/charts';
import { card, CardTitle, enter, KpiCard, LiveBadge, ViewAll } from '@/components/cockpit/panel';
import { PeriodMenu } from '@/components/cockpit/period-menu';
import { platformReport } from '@/lib/billing/admin';
import { recentQuoteRequests } from '@/lib/billing/quotes';
import { cockpit, PERIODS, type Period, type RiskFactor } from '@/lib/billing/cockpit';
import { billingProviderFromEnv } from '@/lib/billing/stripe';
import { chartTips } from '@/lib/charts/tips';
import { getDb } from '@/lib/server/db';
import type { Family } from '@/lib/domain';
import { format, timeAgo } from '@/lib/i18n';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { robots: { index: false } };

type Props = { searchParams: Promise<{ period?: string; accounts?: string }> };

const DAY = 86_400_000;

// Étiquettes teintées (fond pastel, texte foncé de la même famille) : rouge, orange, vert, neutre.
const GOOD = 'bg-[#e7f6ef] text-[#12855a]';
const MID = 'bg-[#fdf1e7] text-[#a8481a]';
const LOW = 'bg-[#fdeced] text-[#c8304f]';
const RISK_TONE: Record<RiskFactor, string> = {
  past_due: LOW,
  inactive: LOW,
  declining: MID,
  quota: GOOD,
  none: 'bg-bs-soft text-bs-ink-2 ring-1 ring-bs-line',
};

function healthTone(score: number) {
  return score >= 80 ? GOOD : score >= 50 ? MID : LOW;
}

// Page de l'éditeur uniquement : pour tout autre compte, elle n'existe pas.
export default async function AdminPage({ searchParams }: Props) {
  const { auth } = await requireOnboarded();
  if (!auth.user.isPlatformAdmin) notFound();
  const { t, locale } = await getI18n();
  const a = t.admin;
  const params = await searchParams;
  const requested = Number(params.period);
  const days: Period = (PERIODS as readonly number[]).includes(requested) ? (requested as Period) : 30;
  const db = await getDb();
  const provider = billingProviderFromEnv();
  const now = new Date();
  const [prices, invoices] = provider
    ? await Promise.all([
        Promise.all([provider.prices('eur'), provider.prices('usd')])
          .then(([eur, usd]) => ({ eur, usd }))
          .catch(() => null),
        provider.paidInvoices(new Date(now.getTime() - 2 * days * DAY)).catch((err) => {
          console.error('[cockpit] factures', err instanceof Error ? err.message : err);
          return null;
        }),
      ])
    : [null, null];
  const [c, costs, quotes] = await Promise.all([cockpit(db, { days, now, prices, invoices }), platformReport(db, now), recentQuoteRequests(db)]);

  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  const n = (v: number) => new Intl.NumberFormat(tag).format(v);
  const pct = (v: number) => `${new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(v)} %`;
  // Dollars écrits à l'américaine ($99) dans les deux langues, comme sur les pages d'offres.
  const money = (cents: number, currency: string = c.mrr.currency) =>
    new Intl.NumberFormat(currency.toLowerCase() === 'usd' ? 'en-US' : tag, { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
  const short = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short' });
  const vs = `vs ${short.format(new Date(c.since.getTime() - days * DAY))} – ${short.format(new Date(c.since.getTime() - DAY))}`;
  const ago = (d: Date | null) => (d ? timeAgo(d, now, tag) : a.never);
  const periodPill = <PeriodMenu path="/admin" current={days} periods={PERIODS} labels={a.periods} short={t.dashboard.periodsShort} srLabel={a.period} compact />;
  const funnelValues = [c.funnel.signups, c.funnel.onboarded, c.funnel.called, c.funnel.paying];
  const funnelKeys = ['signups', 'onboarded', 'called', 'paying'] as const;
  const mrrSegments = (['standard', 'advanced', 'premium'] as const).map((key) => ({ key, value: c.mrr.byPlan[key] }));
  const maxScenario = Math.max(1, ...c.topScenarios.map((s) => s.n));
  const showAll = params.accounts === 'all';
  const accounts = showAll ? c.accounts : c.accounts.slice(0, 8);

  // Bulles des graphiques : la tranche de la période et sa valeur.
  const tip = chartTips(t, locale);
  const revenueTips = c.revenue
    ? bucketRanges(c.revenue.byDay.length, 12).map(([from, to]) => {
        const total = c.revenue!.byDay.slice(from, to + 1).reduce((x, y) => x + y, 0);
        return `${tip.days(c.since, from, to)}\n${money(total, c.revenue!.currency)}`;
      })
    : undefined;
  const funnelTips = funnelKeys.map(
    (key, i) =>
      `${a.funnelSteps[key]}\n${n(funnelValues[i])}${i > 0 && funnelValues[i - 1] ? `\n${format(t.charts.fromPrevious, { n: pct((funnelValues[i] / funnelValues[i - 1]) * 100) })}` : ''}`,
  );
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  return (
    <div className="grid gap-5 lg:gap-6">
      <div className="bs-enter">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink sm:text-[32px]">{a.title}</h1>
        <p className="mt-1 text-[15px] text-bs-ink-2">{a.subtitle}</p>
      </div>

      {/* Indicateurs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title={a.revenue}
          icon={Banknote}
          tone="violet"
          index={0}
          badge={<LiveBadge label={a.live} />}
          value={c.revenue ? money(c.revenue.total, c.revenue.currency) : <span className="text-bs-ink-2">{a.none}</span>}
          big
          delta={
            c.revenue ? (
              <Change value={c.revenue.total} previous={c.revenue.previous} label={vs} tag={tag} />
            ) : (
              <p className="text-[12px] text-bs-ink-2">{a.revenueNone}</p>
            )
          }
          bleed
        >
          <AreaSpark values={c.revenue ? buckets(c.revenue.byDay, 12) : []} label={a.revenueChart} tips={revenueTips} tone="violet" />
        </KpiCard>

        <KpiCard
          title={a.activeAccounts}
          icon={Building2}
          tone="blue"
          index={1}
          value={n(c.activeAccounts.value)}
          delta={<Change value={c.activeAccounts.value} previous={c.activeAccounts.previous} label={vs} tag={tag} />}
        >
          <DotMatrix values={c.callsGrid} label={a.activeChart} tone="blue" tip={(i, v) => `${tip.slice(c.since, now, i, c.callsGrid.length)}\n${tip.calls(v)}`} />
        </KpiCard>

        <KpiCard
          title={a.mrr}
          icon={Repeat}
          tone="green"
          index={2}
          value={money(c.mrr.value)}
          delta={<Change value={c.mrr.value} previous={c.mrr.previous} label={format(a.mrrHint, { n: c.mrr.subscribers })} tag={tag} />}
          bleed
        >
          <AreaWave
            values={c.mrr.series}
            label={a.mrrChart}
            tone="green"
            tip={(_, to) => `${format(t.charts.endOf, { date: tip.days(c.since, to, to) })}\n${a.mrr} ${money(c.mrr.series[to] ?? 0)}`}
          />
        </KpiCard>

        <KpiCard
          title={a.conversion}
          icon={Percent}
          tone="orange"
          index={3}
          value={c.conversion.value === null ? a.none : pct(c.conversion.value)}
          delta={<Change value={c.conversion.value} previous={c.conversion.previous} label={format(a.conversionHint, { n: c.conversion.signups })} points tag={tag} />}
        >
          <DottedLine
            values={c.conversion.signupsByDay}
            label={a.conversionChart}
            tone="orange"
            tip={(from, to, v) => `${tip.days(c.since, from, to)}\n${tip.many(t.charts.signups, v)}`}
          />
        </KpiCard>

        <KpiCard
          title={a.churn}
          icon={UserMinus}
          tone="pink"
          index={4}
          value={c.churn.value === null ? a.none : pct(c.churn.value)}
          delta={<p className="text-[12px] text-bs-ink-2">{format(a.churnHint, { n: c.churn.canceled })}</p>}
        >
          <Bars
            values={c.subscribersBars}
            label={a.churnChart}
            tone="pink"
            tip={(_, to, v) =>
              `${format(t.charts.endOf, { date: tip.day(new Date(c.since.getTime() + ((to + 1) * (now.getTime() - c.since.getTime())) / 7 - 1)) })}\n${tip.many(t.charts.subscribers, v)}`
            }
          />
        </KpiCard>

        <KpiCard
          title={a.score}
          icon={GaugeIcon}
          tone="violet"
          index={5}
          value={c.score.value === null ? a.none : c.score.value}
          delta={<Change value={c.score.value} previous={c.score.previous} label={format(a.scoreHint, { n: c.score.n })} points tag={tag} />}
        >
          <Gauge
            value={c.score.value}
            label={a.score}
            tip={c.score.value === null ? undefined : `${t.charts.scoreAvg}\n${tip.score(c.score.value)}\n${tip.many(t.charts.scoredCalls, c.score.n)}`}
          />
        </KpiCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1.45fr_1fr]">
        <section className={card} style={enter(6)}>
          <CardTitle action={periodPill}>{a.mrrByPlan}</CardTitle>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
            <div className="w-[46%] max-w-[200px] shrink-0">
              <PlanDonut segments={mrrSegments} center={money(c.mrr.value)} caption={a.mrrTotal} labels={t.enums.plan} format={(v) => money(v)} />
            </div>
            {c.mrr.value === 0 ? (
              <p className="text-[13.5px] text-bs-ink-2">{a.mrrEmpty}</p>
            ) : (
              <ul className="grid w-full flex-1 gap-3.5 text-[13px]">
                {mrrSegments.map((s) => (
                  <li key={s.key} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5">
                    <span aria-hidden="true" className="mt-1 size-2.5 rounded-full" style={{ background: PLAN_COLORS[s.key] }} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-bs-ink">{t.enums.plan[s.key]}</span>
                      <span className="mt-0.5 block text-[12px] text-bs-ink-2 tabular-nums">{money(s.value)}</span>
                    </span>
                    <span className="self-end text-[12.5px] font-semibold text-bs-ink tabular-nums">{pct(c.mrr.value ? (s.value / c.mrr.value) * 100 : 0)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {c.mrr.other > 0 && <p className="mt-3 text-[12.5px] text-bs-ink-2">{format(a.mrrOther, { amount: money(c.mrr.other, c.mrr.otherCurrency) })}</p>}
        </section>

        <section className={cn(card, 'flex flex-col')} style={enter(7)}>
          <CardTitle>{a.funnel}</CardTitle>
          <ol className="mt-4 grid grid-cols-4 text-center">
            {funnelKeys.map((key, i) => (
              <li key={key} className="grid min-w-0 justify-items-center gap-1.5 px-1">
                <p className="max-w-full truncate text-[12px] font-medium text-bs-ink-2">
                  {i + 1}. {a.funnelSteps[key]}
                </p>
                <p className="text-[22px] leading-none font-bold text-bs-ink tabular-nums">{n(funnelValues[i])}</p>
                <span className="mt-1 rounded-full bg-[#f4f0fe] px-2.5 py-0.5 text-[11.5px] font-semibold text-bs-violet tabular-nums">
                  {pct(i === 0 ? (funnelValues[0] ? 100 : 0) : funnelValues[i - 1] ? (funnelValues[i] / funnelValues[i - 1]) * 100 : 0)}
                </span>
              </li>
            ))}
          </ol>
          <FunnelFlow values={funnelValues} label={a.funnel} tips={funnelTips} />
          <p className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-bs-soft px-4 py-3 text-[13px] text-bs-ink-2 ring-1 ring-bs-line">
            {a.funnelRate}
            <span className="font-bold text-[#12855a] tabular-nums">{pct(c.funnel.signups ? (c.funnel.paying / c.funnel.signups) * 100 : 0)}</span>
          </p>
        </section>

        <section className={card} style={enter(8)}>
          <CardTitle>{a.health}</CardTitle>
          <div className="mt-2 grid justify-items-center">
            <HexHealth facets={c.facets.map((f) => ({ label: a.facets[f.key], value: f.value }))} center={c.health} caption={a.healthCenter} />
          </div>
          <ul className="mt-3 grid gap-2 text-[13px]">
            {c.facets.map((f, i) => (
              <li key={f.key} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2.5 text-bs-ink">
                  <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: HEX_COLORS[i % HEX_COLORS.length] }} />
                  <span className="truncate">{a.facets[f.key]}</span>
                </span>
                <span className="font-semibold text-bs-ink tabular-nums">{f.value}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1.07fr_1.27fr]">
        <section className={card} style={enter(9)}>
          <CardTitle action={periodPill}>{a.topScenarios}</CardTitle>
          {c.topScenarios.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{a.empty}</p>
          ) : (
            <>
              <p className="mt-3 text-right text-[11.5px] font-medium text-bs-ink-2">{a.calls}</p>
              <ul className="mt-1.5 grid gap-3.5">
                {c.topScenarios.map((s) => (
                  <li key={s.id} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_40px] items-center gap-3 text-[13px]">
                    <span className="truncate font-medium text-bs-ink" title={s.title}>
                      {s.title}
                    </span>
                    <span aria-hidden="true" className="h-1.5 rounded-full bg-[#f0f0f6]">
                      <span className="block h-full rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" style={{ width: `${(s.n / maxScenario) * 100}%` }} />
                    </span>
                    <span className="text-right font-semibold text-bs-ink tabular-nums">{n(s.n)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className={card} style={enter(10)}>
          <CardTitle>{a.families}</CardTitle>
          {c.families.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{a.empty}</p>
          ) : (
            <>
              <Bubbles items={c.families.map((f) => ({ label: t.enums.family[f.family as Family] ?? f.family, value: f.n }))} format={tip.calls} />
              <p className="sr-only">{c.families.map((f) => `${t.enums.family[f.family as Family] ?? f.family} : ${f.n}`).join(', ')}</p>
            </>
          )}
        </section>

        <section className={card} style={enter(11)}>
          <CardTitle>{a.activity}</CardTitle>
          {c.activity.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{a.activityEmpty}</p>
          ) : (
            <ul className="mt-2 divide-y divide-bs-line/80">
              {c.activity.slice(0, 5).map((e) => (
                <li key={e.id} className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-[13px]">
                  <span className="min-w-0 truncate text-bs-ink">
                    <span className="font-semibold">{e.organization ?? '—'}</span> · {a.actions[e.action as keyof typeof a.actions] ?? e.action}
                  </span>
                  <span className="shrink-0 text-[12px] text-bs-ink-2">{ago(e.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className={cn(card, 'relative flex min-h-[220px] overflow-hidden border-[#e7e3fb] bg-[linear-gradient(150deg,#eef1ff,#f6eeff_55%,#fdf0f8)]')}
          style={enter(12)}
        >
          <div className="relative z-10 flex min-w-0 flex-1 flex-col pr-2">
            <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-bs-ink">
              <span className="bs-chip" data-tone="violet">
                <Sparkles className="size-4" aria-hidden="true" />
              </span>
              {a.insight}
            </h2>
            <p className="mt-4 max-w-[34ch] text-[13.5px] leading-relaxed text-bs-ink">
              {c.insight.ready
                ? format(a.insightText, { k: c.insight.threshold, a: c.insight.engagedRate, b: c.insight.othersRate })
                : format(a.insightWaiting, { k: c.insight.threshold, min: c.insight.min, engaged: c.insight.engaged, others: c.insight.others })}
            </p>
            <a href="#risk-title" className="mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[13px] font-semibold text-bs-blue hover:underline">
              {a.insightLink}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </a>
          </div>
          <GlassRing className="h-auto w-[36%] max-w-[140px] shrink-0 self-center" />
        </section>
      </div>

      <section aria-labelledby="risk-title" className={cn(card, 'overflow-x-auto')} style={enter(12)}>
        <CardTitle id="risk-title" action={!showAll && c.accounts.length > accounts.length && <ViewAll href={`/admin?period=${days}&accounts=all#risk-title`}>{a.viewAll}</ViewAll>}>
          {a.risk}
        </CardTitle>
        {accounts.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-bs-ink-2">{a.riskEmpty}</p>
        ) : (
          <table className="mt-3 w-full min-w-[800px] text-[13px]">
            <thead className="text-left text-[11px] tracking-[0.04em] text-bs-ink-2 uppercase">
              <tr className="border-b border-bs-line">
                <th className="px-3 py-2.5 font-semibold">{a.cols.account}</th>
                <th className="py-2.5 font-semibold">{a.cols.health}</th>
                <th className="py-2.5 font-semibold">{a.cols.trend}</th>
                <th className="py-2.5 font-semibold">{a.cols.last}</th>
                <th className="py-2.5 font-semibold">{a.cols.usage}</th>
                <th className="py-2.5 font-semibold">{a.cols.mrr}</th>
                <th className="py-2.5 font-semibold">{a.cols.risk}</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((row) => {
                const recent = row.weekly[4] + row.weekly[5];
                const earlier = row.weekly[2] + row.weekly[3];
                return (
                  <tr key={row.id} className="border-b border-bs-line/70 last:border-b-0">
                    <td className="max-w-[240px] truncate px-3 py-3 font-medium text-bs-ink">
                      {row.name}
                      <span className="ml-2 text-[12px] font-normal text-bs-ink-2">{t.enums.plan[row.plan]}</span>
                    </td>
                    <td className="py-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums', healthTone(row.health))}>{row.health}</span>
                    </td>
                    <td className="py-3">
                      <TrendLine
                        values={rolling(row.daily, 7)}
                        tone={recent > earlier ? 'up' : recent < earlier ? 'down' : 'flat'}
                        tip={(i, v) => `${row.name} · ${tip.day(new Date(today - (row.daily.length - 1 - i) * DAY))}\n${format(t.charts.perDay, { n: tip.num.format(v) })}`}
                      />
                    </td>
                    <td className="py-3 text-bs-ink-2">{ago(row.lastActivity)}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className="h-1.5 w-20 rounded-full bg-[#f0f0f6]">
                          <span className="block h-full rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" style={{ width: `${row.usage}%` }} />
                        </span>
                        <span className="font-medium text-bs-ink tabular-nums">{row.usage} %</span>
                      </span>
                    </td>
                    <td className="py-3 text-bs-ink tabular-nums">{row.mrr ? money(row.mrr, row.currency) : a.none}</td>
                    <td className="py-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', RISK_TONE[row.risk])}>{a.risks[row.risk]}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="quotes-title" className={cn(card, 'overflow-x-auto')} style={enter(12)}>
        <CardTitle id="quotes-title">{a.quotes.title}</CardTitle>
        {quotes.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-bs-ink-2">{a.quotes.empty}</p>
        ) : (
          <table className="mt-3 w-full min-w-[720px] text-[13px]">
            <thead className="text-left text-[11px] tracking-[0.04em] text-bs-ink-2 uppercase">
              <tr className="border-b border-bs-line">
                <th className="px-3 py-2.5 font-semibold">{a.quotes.company}</th>
                <th className="py-2.5 font-semibold">{a.quotes.email}</th>
                <th className="py-2.5 font-semibold">{a.quotes.seats}</th>
                <th className="py-2.5 font-semibold">{a.quotes.message}</th>
                <th className="py-2.5 font-semibold">{a.quotes.date}</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((q) => (
                <tr key={q.id} className="border-b border-bs-line/70 align-top last:border-b-0">
                  <td className="max-w-[200px] truncate px-3 py-3 font-medium text-bs-ink">{q.company}</td>
                  <td className="py-3 text-bs-blue">
                    <a href={`mailto:${q.email}`} className="underline-offset-2 hover:underline">
                      {q.email}
                    </a>
                  </td>
                  <td className="py-3 text-bs-ink tabular-nums">{n(q.seats)}</td>
                  <td className="max-w-[320px] py-3 whitespace-pre-line text-bs-ink">{q.message || a.none}</td>
                  <td className="py-3 text-bs-ink-2">{ago(q.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className={cn(card, 'grid gap-4 sm:grid-cols-2 lg:grid-cols-4')} style={enter(12)} aria-label={a.costsTitle}>
        <p className="text-[15px] font-semibold text-bs-ink sm:col-span-2 lg:col-span-4">{a.costsTitle}</p>
        <p className="rounded-xl bg-bs-soft px-4 py-3 text-[12.5px] ring-1 ring-bs-line">
          <span className="block font-medium text-bs-ink-2">{a.voiceTitle}</span>
          <span className="mt-1 block text-[18px] font-bold text-bs-ink tabular-nums">
            {n(costs.usage.minutesThisMonth)} / {n(costs.usage.monthlyMinutes)}
          </span>
        </p>
        <p className="rounded-xl bg-bs-soft px-4 py-3 text-[12.5px] ring-1 ring-bs-line">
          <span className="block font-medium text-bs-ink-2">{a.analysesTitle}</span>
          <span className="mt-1 block text-[18px] font-bold text-bs-ink tabular-nums">
            {n(costs.usage.analysesToday)} / {n(costs.usage.dailyAnalyses)}
          </span>
        </p>
        <p className="rounded-xl bg-bs-soft px-4 py-3 text-[12.5px] ring-1 ring-bs-line">
          <span className="block font-medium text-bs-ink-2">{a.elevenCost}</span>
          <span className="mt-1 block text-[18px] font-bold text-bs-ink tabular-nums">{n(costs.providerCost)}</span>
        </p>
        <p className="rounded-xl bg-bs-soft px-4 py-3 text-[12.5px] ring-1 ring-bs-line">
          <span className="block font-medium text-bs-ink-2">{a.tokens}</span>
          <span className="mt-1 block text-[18px] font-bold text-bs-ink tabular-nums">
            {n(costs.analyses.inputTokens)} / {n(costs.analyses.outputTokens)}
          </span>
        </p>
      </section>
    </div>
  );
}
