import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, CircleAlert, ClipboardList, Clock, Coins, Gauge as GaugeIcon, Mic, PhoneCall, Play, SlidersHorizontal, Sparkles, Target, Trophy } from 'lucide-react';
import { Change } from '@/components/cockpit/change';
import { ParticleWave } from '@/components/cockpit/particle-wave';
import {
  AreaWave,
  Bars,
  bucketRanges,
  Bubbles,
  Donut,
  DotMatrix,
  DottedLine,
  FunnelFlow,
  Gauge,
  GlassRing,
  HEX_COLORS,
  HexHealth,
  SERIES_COLORS,
  TrendLine,
} from '@/components/cockpit/charts';
import { card, CardTitle, enter, KpiCard, LiveBadge, ViewAll } from '@/components/cockpit/panel';
import { PeriodMenu } from '@/components/cockpit/period-menu';
import { AiIntelligence } from '@/components/intelligence/ai-intelligence';
import { GenerateButton } from '@/components/scenarios/generate-button';
import { ScenarioCard } from '@/components/scenarios/scenario-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { creditStatus } from '@/lib/billing/credits';
import { aiIntelligence } from '@/lib/dashboard/intelligence';
import { getDashboard } from '@/lib/dashboard/service';
import { PERIODS, periodOf, trainingPulse, type SkillRow } from '@/lib/dashboard/pulse';
import { chartTips } from '@/lib/charts/tips';
import { getDb } from '@/lib/server/db';
import { can, SKILLS, type Difficulty, type Family, type Skill } from '@/lib/domain';
import { format, formatDate, timeAgo } from '@/lib/i18n';
import { cardProspects, recommendScenarios } from '@/lib/scenarios/service';
import { listPersonalScenarios } from '@/lib/scenarios/personalized';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { syncPendingSimulations } from '@/lib/simulations/service';
import { listMyMissions } from '@/lib/team/service';
import { cn } from '@/lib/utils';
import { voiceProviderFromEnv } from '@/lib/voice/provider';
import { LevelBadge } from '@/components/report/level';
import { levelOf } from '@/lib/analysis/levels';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.nav.overview };
}

type Props = { searchParams: Promise<{ period?: string }> };

const DAY = 86_400_000;

// Étiquettes teintées du tableau (fond pastel, texte foncé de la même famille, lisible sur blanc).
const GOOD = 'bg-[#e7f6ef] text-[#12855a]';
const MID = 'bg-[#fdf1e7] text-[#a8481a]';
const LOW = 'bg-[#fdeced] text-[#c8304f]';
const STATE_TONE: Record<SkillRow['state'], string> = { weak: LOW, progress: MID, mastered: GOOD };

function scoreTone(score: number) {
  return score >= 75 ? GOOD : score >= 50 ? MID : LOW;
}

// Pastille d'une simulation récente selon son statut.
function statusTone(status: string) {
  return status === 'completed' ? 'green' : status === 'failed' || status === 'cancelled' ? 'pink' : 'blue';
}

export default async function DashboardPage({ searchParams }: Props) {
  const { auth, profile } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const days = periodOf((await searchParams).period);
  const db = await getDb();
  const provider = voiceProviderFromEnv();
  // Appels restés sans transcription (onglet fermé pendant l'appel) : rattrapés avant d'afficher les chiffres.
  if (provider) await syncPendingSimulations(db, provider, auth).catch(() => undefined);
  const now = new Date();
  const [data, pulse, credits, picks, missions, intel, personal] = await Promise.all([
    getDashboard(db, auth),
    trainingPulse(db, auth, { days, now }),
    creditStatus(db, auth.organization, now),
    recommendScenarios(db, auth, profile, locale),
    listMyMissions(db, auth),
    aiIntelligence(db, auth, { locale, experience: profile.experience as Difficulty, now }),
    listPersonalScenarios(db, auth),
  ]);
  // Exercice pour la compétence la plus faible : le scénario du catalogue qui la travaille le plus, à son niveau.
  const [practice] = pulse.weakest
    ? await recommendScenarios(db, auth, { goals: [pulse.weakest.skill], experience: profile.experience }, locale, 1)
    : [];
  // Six scénarios « Créés pour vous » au plus : les derniers générés, puis la série du profil.
  const personalShown = personal.slice(0, 6);
  const prospects = await cardProspects(db, [...picks.map((p) => p.scenario), ...personalShown]);
  // Missions à faire d'abord, puis les dernières remplies.
  const shownMissions = [...missions.filter((m) => m.status !== 'done'), ...missions.filter((m) => m.status === 'done').slice(0, 3)];

  const d = t.dashboard;
  const firstName = auth.user.name.split(' ')[0];
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  const n = (v: number) => new Intl.NumberFormat(tag).format(v);
  const pct = (v: number) => `${new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(v)} %`;
  const short = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  // « vs 26 août – 24 sept. » : la période précédente, de même longueur.
  const vs = `vs ${short.format(new Date(pulse.since.getTime() - days * DAY))} – ${short.format(new Date(pulse.since.getTime() - DAY))}`;
  const goals = new Set(profile.goals);
  const periodPill = <PeriodMenu path="/dashboard" current={days} periods={PERIODS} labels={d.periods} short={d.periodsShort} srLabel={d.period} compact />;

  const funnelKeys = ['started', 'completed', 'scored', 'nextStep'] as const;
  const funnelValues = funnelKeys.map((k) => pulse.funnel[k]);
  const familyTotal = pulse.families.reduce((s, f) => s + f.minutes, 0);
  const familySegments = pulse.families.map((f, i) => ({
    label: t.enums.family[f.family as Family] ?? f.family,
    value: f.minutes,
    color: SERIES_COLORS[i % SERIES_COLORS.length],
  }));
  const maxScenario = Math.max(1, ...pulse.topScenarios.map((s) => s.n));
  const maxEvaluations = Math.max(1, ...pulse.skills.map((s) => s.n));
  // Nid d'abeille à cinq tuiles comme la maquette : d'abord les objectifs notés, puis les compétences les plus évaluées.
  const facets = [...pulse.skills]
    .sort((a, b) => Number(goals.has(b.skill)) - Number(goals.has(a.skill)) || b.n - a.n)
    .slice(0, 5)
    .sort((a, b) => a.skill.localeCompare(b.skill));
  // Avant le premier appel noté : les mêmes tuiles, vides (« — »), avec vos objectifs en premier.
  const pending = [...new Set([...(profile.goals as Skill[]), ...SKILLS])].slice(0, 5);
  const facetAverage = facets.length ? Math.round(facets.reduce((s, f) => s + f.value, 0) / facets.length) : null;

  // Bulles des graphiques : la tranche de la période (ou les appels) et sa valeur.
  const tip = chartTips(t, locale);
  const minuteTips = bucketRanges(pulse.minutes.byDay.length, 12).map(([from, to]) => {
    const total = pulse.minutes.byDay.slice(from, to + 1).reduce((a, b) => a + b, 0);
    return `${tip.days(pulse.since, from, to)}\n${tip.minutes(Math.round(total * 10) / 10)}`;
  });
  const funnelTips = funnelKeys.map(
    (key, i) =>
      `${d.funnelSteps[key]}\n${tip.calls(funnelValues[i])}${i > 0 && funnelValues[i - 1] ? `\n${format(t.charts.fromPrevious, { n: pct((funnelValues[i] / funnelValues[i - 1]) * 100) })}` : ''}`,
  );

  // Scénarios écrits pour la personne (inscription et bouton « Générer ») : en tête tant qu'elle n'a passé aucun
  // appel, puis avant les recommandations. Toujours affichés : sans scénario, l'encart invite à en générer un.
  const generateActions = (
    <div className="flex flex-wrap items-start gap-2">
      <GenerateButton label={t.generate.quick} pendingLabel={t.generate.generating} />
      <Link href="/scenarios/generate" className="bs-btn bs-btn-secondary">
        <SlidersHorizontal className="size-4" aria-hidden="true" /> {t.generate.customize}
      </Link>
    </div>
  );
  const personalSection = (
    <section id="pour-vous" aria-labelledby="personal-title" className="grid scroll-mt-24 gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="personal-title" className="flex items-center gap-2 font-display text-[22px] font-bold tracking-[-0.02em] text-bs-ink">
            <Sparkles className="size-5 text-bs-violet" aria-hidden="true" /> {d.personalTitle}
          </h2>
          <p className="mt-0.5 text-[14px] text-bs-ink-2">{d.personalSubtitle}</p>
        </div>
        {personal.length > 0 && generateActions}
      </div>
      {personal.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {personalShown.map((scenario) => (
            <ScenarioCard key={scenario.id} scenario={scenario} t={t} prospect={prospects.get(scenario.id)} />
          ))}
        </div>
      ) : (
        <div className="bs-card grid items-center gap-4 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          <span className="grid size-12 place-items-center rounded-2xl bg-[linear-gradient(135deg,#3457f5,#7138e8_60%,#d64dbb)] text-white shadow-[0_14px_28px_-14px_rgb(113_56_232/0.8)]" aria-hidden="true">
            <Sparkles className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-[16px] font-semibold text-bs-ink">{d.personalEmptyTitle}</p>
            <p className="mt-1 max-w-xl text-[14px] leading-relaxed text-bs-ink-2">{d.personalEmptyText}</p>
          </div>
          <div className="sm:col-span-2 lg:col-span-1">{generateActions}</div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {personal.length > personalShown.length ? (
          <Link href="/scenarios?scope=mine" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-bs-blue hover:underline">
            {format(d.personalSeeAll, { n: personal.length })} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <span />
        )}
        <Link href="/onboarding" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-bs-blue hover:underline">
          {d.personalEdit} <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
  const personalFirst = data.completedSimulations === 0;

  return (
    <div className="grid gap-5 lg:gap-6">
      {/* Accueil : bonjour, résumé et action principale, comme l'en-tête de l'aperçu de l'accueil. */}
      <div className="bs-enter flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink sm:text-[32px]">{format(d.greeting, { name: firstName })}</h1>
          <p className="mt-1 text-[15px] text-bs-ink-2">{d.subtitle}</p>
        </div>
        <Link href="/scenarios" className="bs-btn bs-btn-primary">
          <Play className="size-4 fill-current" aria-hidden="true" /> {d.intel.emptyCta}
        </Link>
      </div>

      {!provider && (
        <p className="bs-enter flex items-start gap-2.5 rounded-2xl border border-[#f6dcb5] bg-[#fff8ed] px-4 py-3 text-[13.5px] text-[#7a4a00]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {d.voiceOff}
        </p>
      )}

      {personalFirst && personalSection}

      {/* Indicateurs : cartes blanches, pastille d'icône teintée, mini-graphique de la couleur de la carte. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title={d.kpiMinutes}
          icon={Clock}
          tone="violet"
          badge={<LiveBadge label={d.live} />}
          value={format(d.minutesValue, { n: n(pulse.minutes.value) })}
          big
          delta={<Change value={pulse.minutes.value} previous={pulse.minutes.previous} label={vs} tag={tag} />}
          bleed
          index={0}
        >
          <ParticleWave values={pulse.minutes.byDay} label={d.minutesChart} tips={minuteTips} />
        </KpiCard>

        <KpiCard
          title={d.kpiCalls}
          icon={PhoneCall}
          tone="blue"
          value={n(pulse.calls.value)}
          delta={<Change value={pulse.calls.value} previous={pulse.calls.previous} label={vs} tag={tag} />}
          index={1}
        >
          <DotMatrix values={pulse.calls.grid} label={d.callsChart} tone="blue" tip={(i, v) => `${tip.slice(pulse.since, now, i, pulse.calls.grid.length)}\n${tip.calls(v)}`} />
        </KpiCard>

        <KpiCard
          title={d.kpiBest}
          icon={Trophy}
          tone="green"
          value={pulse.best ?? d.none}
          delta={<p className="text-[12px] text-bs-ink-2">{format(d.bestHint, { n: pulse.score.n })}</p>}
          bleed
          index={2}
        >
          <AreaWave
            values={pulse.score.series}
            label={d.bestChart}
            tone="green"
            tip={(from, to, v) => `${tip.callsLabel(from, to)}\n${from === to ? tip.score(v) : format(t.charts.average, { n: Math.round(v) })}`}
          />
        </KpiCard>

        <KpiCard
          title={d.kpiActiveDays}
          icon={CalendarCheck}
          tone="orange"
          value={format(d.activeDaysValue, { n: pulse.activeDays.value, days })}
          delta={<p className="text-[12px] text-bs-ink-2">{d.activeDaysHint}</p>}
          index={3}
        >
          <DottedLine values={pulse.calls.byDay} label={d.activeDaysChart} tone="orange" tip={(from, to, v) => `${tip.days(pulse.since, from, to)}\n${tip.calls(v)}`} />
        </KpiCard>

        <KpiCard
          title={d.kpiCredits}
          icon={Coins}
          tone="pink"
          value={
            credits.unlimited || credits.callsLeft === null
              ? t.billing.unlimited
              : format(d.callsValue, { n: n(credits.callsLeft) })
          }
          delta={
            <p className="text-[12px] text-bs-ink-2">
              {credits.unlimited
                ? format(t.billing.unlimitedUsed, { used: n(credits.used) })
                : credits.callsLeft === null
                  ? format(d.fairUseHint, { used: n(credits.used), plan: t.enums.plan[credits.plan] })
                  : format(d.callsHint, { total: n(credits.monthlyCalls ?? 0), plan: t.enums.plan[credits.plan] })}
            </p>
          }
          index={4}
        >
          <Bars values={pulse.minutes.byDay} label={d.creditsChart} tone="pink" tip={(from, to, v) => `${tip.days(pulse.since, from, to)}\n${tip.minutes(Math.round(v * 10) / 10)}`} />
        </KpiCard>

        <KpiCard
          title={d.kpiScore}
          icon={GaugeIcon}
          tone="violet"
          value={
            pulse.score.value === null ? (
              <span className="text-[15px] font-semibold tracking-normal text-bs-ink-2">{d.noScore}</span>
            ) : (
              <span className="flex flex-wrap items-center gap-2">
                {pulse.score.value}
                <LevelBadge score={pulse.score.value} labels={t.report.levels} className="tracking-normal" />
              </span>
            )
          }
          delta={<Change value={pulse.score.value} previous={pulse.score.previous} label={format(d.scoreHint, { n: pulse.score.n })} points tag={tag} />}
          index={5}
        >
          <Gauge
            value={pulse.score.value}
            label={d.kpiScore}
            tip={pulse.score.value === null ? undefined : `${t.charts.scoreAvg}\n${tip.score(pulse.score.value)}\n${tip.many(t.charts.scoredCalls, pulse.score.n)}`}
          />
        </KpiCard>
      </div>

      {/* Intelligence IA : point faible, objections qui coûtent des points et exercice conseillé, d'après les analyses. */}
      <AiIntelligence intel={intel} t={t} locale={locale} voiceReady={!!provider} />

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1.45fr_1fr]">
        {/* Temps par type d'appel : anneau épais et légende. */}
        <section className={card} style={enter(7)}>
          <CardTitle action={periodPill}>{d.familiesTitle}</CardTitle>
          <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <div className="w-[46%] max-w-[200px] shrink-0">
              <Donut segments={familySegments} center={format(d.minutesValue, { n: n(familyTotal) })} caption={d.familiesTotal} format={tip.minutes} />
            </div>
            {familyTotal === 0 ? (
              <p className="text-[13.5px] text-bs-ink-2">{d.familiesEmpty}</p>
            ) : (
              <ul className="grid w-full flex-1 gap-3.5 text-[13px]">
                {familySegments.slice(0, 4).map((s) => (
                  <li key={s.label} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5">
                    <span aria-hidden="true" className="mt-1 size-2.5 rounded-full" style={{ background: s.color }} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-bs-ink">{s.label}</span>
                      <span className="mt-0.5 block text-[12px] text-bs-ink-2 tabular-nums">{format(d.minutesValue, { n: n(s.value) })}</span>
                    </span>
                    <span className="self-end text-[12.5px] font-semibold text-bs-ink tabular-nums">{pct(familyTotal ? (s.value / familyTotal) * 100 : 0)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Parcours des appels : colonnes, pastilles de conversion et bande en dégradé. */}
        <section className={cn(card, 'flex flex-col')} style={enter(8)}>
          <CardTitle>{d.funnelTitle}</CardTitle>
          <ol className="mt-4 grid grid-cols-4 text-center">
            {funnelKeys.map((key, i) => (
              <li key={key} className="grid min-w-0 justify-items-center gap-1.5 px-1">
                <p className="max-w-full truncate text-[12px] font-medium text-bs-ink-2">
                  {i + 1}. {d.funnelSteps[key]}
                </p>
                <p className="text-[22px] leading-none font-bold text-bs-ink tabular-nums">{n(funnelValues[i])}</p>
                <span className="mt-1 rounded-full bg-[#f4f0fe] px-2.5 py-0.5 text-[11.5px] font-semibold text-bs-violet tabular-nums">
                  {pct(i === 0 ? (funnelValues[0] ? 100 : 0) : funnelValues[i - 1] ? (funnelValues[i] / funnelValues[i - 1]) * 100 : 0)}
                </span>
              </li>
            ))}
          </ol>
          <FunnelFlow values={funnelValues} label={d.funnelTitle} tips={funnelTips} />
          <p className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-bs-soft px-4 py-3 text-[13px] text-bs-ink-2 ring-1 ring-bs-line">
            {d.funnelRate}
            <span className="font-bold text-[#12855a] tabular-nums">{pct(funnelValues[0] ? (funnelValues[3] / funnelValues[0]) * 100 : 0)}</span>
          </p>
        </section>

        {/* Compétences en nid d'abeille. */}
        <section className={card} style={enter(9)}>
          <CardTitle>{d.skillsTitle}</CardTitle>
          {facets.length === 0 ? (
            <div className="mt-3 grid gap-3">
              <div className="grid justify-items-center">
                <HexHealth facets={pending.map((g) => ({ label: t.enums.skill[g], value: null }))} center={null} caption={d.skillsCenter} />
              </div>
              <p className="text-[13.5px] text-bs-ink-2">{d.skillsEmpty}</p>
              <p className="flex items-center gap-2 text-[13px] font-semibold text-bs-ink">
                <Target className="size-4 text-bs-violet" aria-hidden="true" /> {d.focusTitle}
              </p>
              <Link href="/onboarding" className="text-[13px] font-semibold text-bs-blue hover:underline">
                {d.completeProfile}
              </Link>
            </div>
          ) : (
            <>
              <div className="mt-2 grid justify-items-center">
                <HexHealth
                  facets={facets.map((f) => ({ label: t.enums.skill[f.skill], value: f.value }))}
                  center={facetAverage}
                  caption={d.skillsCenter}
                  detail={(i) => tip.many(t.charts.ratings, facets[i].n)}
                />
              </div>
              <ul className="mt-3 grid gap-2 text-[13px]">
                {facets.map((f, i) => (
                  <li key={f.skill} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2.5 text-bs-ink">
                      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: HEX_COLORS[i % HEX_COLORS.length] }} />
                      <span className="truncate">{t.enums.skill[f.skill]}</span>
                      {goals.has(f.skill) && <Target className="size-3.5 shrink-0 text-bs-violet" aria-label={d.focusTitle} />}
                    </span>
                    <span className="font-semibold text-bs-ink tabular-nums">{f.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1.07fr_1.27fr]">
        {/* Scénarios les plus joués. */}
        <section className={card} style={enter(10)}>
          <CardTitle action={periodPill}>{d.topScenarios}</CardTitle>
          {pulse.topScenarios.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{d.topEmpty}</p>
          ) : (
            <>
              <p className="mt-3 text-right text-[11.5px] font-medium text-bs-ink-2">{d.callsCol}</p>
              <ul className="mt-1.5 grid gap-3.5">
                {pulse.topScenarios.map((s) => (
                  <li key={s.id} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_36px] items-center gap-3 text-[13px]">
                    <Link href={`/scenarios/${s.id}`} className="truncate font-medium text-bs-ink hover:text-bs-blue" title={s.title}>
                      {s.title}
                    </Link>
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

        {/* Issue des appels en bulles. */}
        <section className={card} style={enter(11)}>
          <CardTitle>{d.outcomesTitle}</CardTitle>
          {pulse.outcomes.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{d.outcomesEmpty}</p>
          ) : (
            <>
              <div className="mt-2">
                <Bubbles items={pulse.outcomes.map((o) => ({ label: t.report.outcome[o.key], value: o.n }))} format={tip.calls} />
              </div>
              <p className="sr-only">{pulse.outcomes.map((o) => `${t.report.outcome[o.key]} : ${o.n}`).join(', ')}</p>
            </>
          )}
        </section>

        {/* Dernières simulations. */}
        <section className={card} style={enter(12)}>
          <CardTitle
            action={
              data.recent.length > 0 ? (
                <ViewAll href="/simulations">{d.viewAll}</ViewAll>
              ) : (
                can(auth.role, 'scenario:create') && <ViewAll href="/scenarios/new">{d.createScenario}</ViewAll>
              )
            }
          >
            {d.recentTitle}
          </CardTitle>
          {data.recent.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{d.recentEmpty}</p>
          ) : (
            <ul className="mt-2 divide-y divide-bs-line/80">
              {data.recent.slice(0, 5).map((s) => (
                <li key={s.id} className="flex min-w-0 items-center gap-3 py-2.5">
                  <span className="bs-chip" data-tone={statusTone(s.status)}>
                    <Mic className="size-4" aria-hidden="true" />
                  </span>
                  <Link href={`/simulations/${s.id}`} className="group min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-bs-ink group-hover:text-bs-blue">{s.title}</span>
                    <span className="block truncate text-[12px] text-bs-ink-2">
                      {t.enums.status[s.status as 'completed']} · {timeAgo(s.createdAt, now, tag)}
                    </span>
                  </Link>
                  {s.overallScore !== null && (
                    <span
                      className={cn('shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums', scoreTone(s.overallScore))}
                      title={t.report.levels[levelOf(s.overallScore)]}
                    >
                      {s.overallScore}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* À retenir : carte en dégradé pastel, anneau décoratif fixe. */}
        <section
          className={cn(card, 'relative flex min-h-[220px] overflow-hidden border-[#e7e3fb] bg-[linear-gradient(150deg,#eef1ff,#f6eeff_55%,#fdf0f8)]')}
          style={enter(12)}
        >
          <div className="relative z-10 flex min-w-0 flex-1 flex-col pr-2">
            <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-bs-ink">
              <span className="bs-chip" data-tone="violet">
                <Sparkles className="size-4" aria-hidden="true" />
              </span>
              {d.insightTitle}
            </h2>
            <p className="mt-4 max-w-[34ch] text-[13.5px] leading-relaxed text-bs-ink">
              {pulse.weakest
                ? format(d.insightText, { skill: t.enums.skill[pulse.weakest.skill], score: pulse.weakest.value, n: pulse.weakest.n })
                : d.insightWaiting}
              {pulse.weakest && goals.has(pulse.weakest.skill) && ` ${d.insightGoal}`}
            </p>
            <Link
              href={practice ? `/scenarios/${practice.scenario.id}` : '/scenarios'}
              className="mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[13px] font-semibold text-bs-blue hover:underline"
            >
              {practice ? d.insightLink : d.insightStart}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          <GlassRing className="h-auto w-[36%] max-w-[140px] shrink-0 self-center" />
        </section>
      </div>

      {/* Compétences à surveiller. */}
      <section aria-labelledby="skills-title" className={cn(card, 'overflow-x-auto')} style={enter(12)}>
        <CardTitle id="skills-title" action={pulse.skills.length > 0 && <ViewAll href="/simulations">{d.viewAll}</ViewAll>}>
          {d.skillsTable}
        </CardTitle>
        {pulse.skills.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-bs-ink-2">{d.skillsTableEmpty}</p>
        ) : (
          <table className="mt-3 w-full min-w-[760px] text-[13px]">
            <thead className="text-left text-[11px] tracking-[0.04em] text-bs-ink-2 uppercase">
              <tr className="border-b border-bs-line">
                <th className="px-3 py-2.5 font-semibold">{d.cols.skill}</th>
                <th className="py-2.5 font-semibold">{d.cols.score}</th>
                <th className="py-2.5 font-semibold">{d.cols.trend}</th>
                <th className="py-2.5 font-semibold">{d.cols.last}</th>
                <th className="py-2.5 font-semibold">{d.cols.n}</th>
                <th className="py-2.5 font-semibold">{d.cols.goal}</th>
                <th className="py-2.5 font-semibold">{d.cols.state}</th>
              </tr>
            </thead>
            <tbody>
              {pulse.skills.map((row) => {
                const first = row.history[0];
                const last = row.history[row.history.length - 1];
                return (
                  <tr key={row.skill} className="border-b border-bs-line/70 last:border-b-0">
                    <td className="px-3 py-3 font-medium text-bs-ink">{t.enums.skill[row.skill]}</td>
                    <td className="py-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums', scoreTone(row.value))}>{row.value}</span>
                    </td>
                    <td className="py-3">
                      <TrendLine
                        values={row.history}
                        tone={last > first ? 'up' : last < first ? 'down' : 'flat'}
                        tip={(i, v) => `${t.enums.skill[row.skill]} · ${tip.callsLabel(i, i)}\n${tip.score(v)}`}
                      />
                    </td>
                    <td className="py-3 text-bs-ink-2">{timeAgo(row.last, now, tag)}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className="h-1.5 w-20 rounded-full bg-[#f0f0f6]">
                          <span className="block h-full rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" style={{ width: `${(row.n / maxEvaluations) * 100}%` }} />
                        </span>
                        <span className="font-medium text-bs-ink tabular-nums">{n(row.n)}</span>
                      </span>
                    </td>
                    <td className="py-3 text-bs-ink-2">{goals.has(row.skill) ? d.yes : d.none}</td>
                    <td className="py-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-semibold', STATE_TONE[row.state])}>{d.states[row.state]}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {shownMissions.length > 0 && (
        <section className={card} style={enter(12)}>
          <CardTitle>
            <span className="flex items-center gap-2.5">
              <span className="bs-chip" data-tone="blue">
                <ClipboardList className="size-4" aria-hidden="true" />
              </span>
              {d.missionsTitle}
            </span>
          </CardTitle>
          <p className="mt-2 text-[13.5px] text-bs-ink-2">{d.missionsText}</p>
          <ul className="mt-4 divide-y divide-bs-line overflow-hidden rounded-xl border border-bs-line" aria-label={d.missionsTitle}>
            {shownMissions.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 text-[13.5px]" data-mission={m.status}>
                <span className="min-w-0">
                  <span className="block font-semibold text-bs-ink">{m.scenarioTitle}</span>
                  <span className="block text-[12.5px] text-bs-ink-2">
                    {m.assignedByName && format(t.team.assignedBy, { name: m.assignedByName })}
                    {m.dueAt && ` · ${format(t.team.dueOn, { date: formatDate(m.dueAt, locale) })}`}
                  </span>
                  {m.note && <span className="mt-1 block text-[12.5px] whitespace-pre-line text-bs-ink">{m.note}</span>}
                </span>
                {m.status === 'done' && m.completedAt ? (
                  <Badge variant="outline" className="border-transparent bg-[#e7f6ef] text-[#12855a]">
                    {m.score === null
                      ? format(t.team.doneOn, { date: formatDate(m.completedAt, locale) })
                      : format(t.team.doneScore, { date: formatDate(m.completedAt, locale), score: m.score })}
                  </Badge>
                ) : (
                  <span className="flex items-center gap-2">
                    {m.status === 'overdue' && (
                      <Badge variant="outline" className="border-transparent bg-[#fdeced] text-[#c8304f]">
                        {t.team.missionStatus.overdue}
                      </Badge>
                    )}
                    <Button asChild size="sm">
                      <Link href={`/scenarios/${m.scenarioId}`}>
                        <Mic /> {d.missionStart}
                      </Link>
                    </Button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!personalFirst && personalSection}

      <section aria-labelledby="reco" className="mt-2 grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="reco" className="font-display text-[22px] font-bold tracking-[-0.02em] text-bs-ink">
              {d.recommendedTitle}
            </h2>
            <p className="mt-0.5 text-[14px] text-bs-ink-2">{d.recommendedSubtitle}</p>
          </div>
          <Link href="/scenarios" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-bs-blue hover:underline">
            {d.seeAll} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {picks.map(({ scenario, matchedGoals }) => (
            <ScenarioCard
              key={scenario.id}
              scenario={scenario}
              t={t}
              prospect={prospects.get(scenario.id)}
              footer={
                matchedGoals.length > 0 && (
                  <p className="flex items-center gap-1.5 border-t border-bs-line pt-3 text-[12.5px] font-medium text-[#12855a]">
                    <Target className="size-3.5" aria-hidden="true" />
                    {format(d.works, { skills: matchedGoals.map((g) => t.enums.skill[g as Skill]).join(', ') })}
                  </p>
                )
              }
            />
          ))}
        </div>
      </section>
    </div>
  );
}
