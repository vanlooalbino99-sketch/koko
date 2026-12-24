import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CircleAlert, Mic, Play, SlidersHorizontal, Target } from 'lucide-react';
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
import { card, CardTitle, enter, KpiCard, LiveBadge, RankList, ViewAll } from '@/components/cockpit/panel';
import { PeriodMenu } from '@/components/cockpit/period-menu';
import { PasseNiveau } from '@/components/personnages/passe-niveau';
import { LevelImage } from '@/components/niveaux/level-image';
import { AiIntelligence } from '@/components/intelligence/ai-intelligence';
import { GenerateButton } from '@/components/scenarios/generate-button';
import { ScenarioCard } from '@/components/scenarios/scenario-card';
import { CallPortrait } from '@/components/simulations/call-portrait';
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
import { callProspects, syncPendingSimulations } from '@/lib/simulations/service';
import { listMyMissions } from '@/lib/team/service';
import { cn } from '@/lib/utils';
import { voiceProviderFromEnv } from '@/lib/voice/provider';
import { LevelBadge } from '@/components/report/level';
import { VerreIcon } from '@/components/verre/icon';
import { levelOf } from '@/lib/analysis/levels';
import { BlackStartAchievements, BlackStartLevelCard } from '@/components/niveaux/level-card';
import { BlackStartLevelTimeline } from '@/components/niveaux/level-timeline';
import { BlackStartLevelUpModal } from '@/components/niveaux/level-up-modal';
import { levelUpCopy } from '@/components/niveaux/copy';
import { getCareer } from '@/lib/dashboard/career';
import { CAREER_AVERAGE, RECENT_CALLS } from '@/lib/analysis/career';
import { ImageVerre } from '@/components/apparence/image-verre';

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

const STATUS_DOT = { green: '#0f9f70', pink: '#e5345a', blue: '#2457ff' } as const;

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
  const [data, pulse, credits, picks, missions, intel, personal, career] = await Promise.all([
    getDashboard(db, auth),
    trainingPulse(db, auth, { days, now }),
    creditStatus(db, auth.organization, now),
    recommendScenarios(db, auth, profile, locale),
    listMyMissions(db, auth),
    aiIntelligence(db, auth, { locale, experience: profile.experience as Difficulty, now }),
    listPersonalScenarios(db, auth),
    getCareer(db, auth),
  ]);
  // Exercice pour la compétence la plus faible : le scénario du catalogue qui la travaille le plus, à son niveau.
  const [practice] = pulse.weakest
    ? await recommendScenarios(db, auth, { goals: [pulse.weakest.skill], experience: profile.experience }, locale, 1)
    : [];
  // Portrait de la personne appelée, pour les derniers appels.
  const callers = await callProspects(
    db,
    auth,
    data.recent.map((s) => s.id),
  );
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
          <h2 id="personal-title" className="font-display text-[28px] font-bold tracking-[-0.03em] text-bs-ink">
            {d.personalTitle}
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
          <VerreIcon name="sparkles" size={84} className="-my-2" />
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
      {/* Accueil : bonjour et action principale ; l'onde de verre monte derrière, la voix qu'on vient entraîner. */}
      <div className="bs-accueil bs-enter">
        <ImageVerre
          src="/verre/v1/souffle-1200.webp"
          srcSet="/verre/v1/souffle-1200.webp 1200w, /verre/v1/souffle-2400.webp 2400w"
          sizes="(min-width: 1024px) 1120px, 900px"
          width={2400}
          height={900}
          alt=""
          decoding="async"
          className="bs-accueil-onde"
        />
        <div className="relative min-w-0 max-w-[560px]">
          <h1 className="font-display text-[34px] leading-[1.04] font-bold tracking-[-0.04em] text-bs-ink sm:text-[46px]">{format(d.greeting, { name: firstName })}</h1>
          <p className="mt-2 max-w-[42ch] text-[16px] leading-relaxed text-bs-ink-2 text-pretty">{d.subtitle}</p>
          <Link href="/scenarios" className="bs-btn bs-btn-primary mt-5">
            <Play className="size-4 fill-current" aria-hidden="true" /> {d.intel.emptyCta}
          </Link>
        </div>
      </div>

      {!provider && (
        <p className="bs-enter flex items-start gap-2.5 rounded-2xl border border-[#f6dcb5] bg-[#fff8ed] px-4 py-3 text-[13.5px] text-[#7a4a00]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {d.voiceOff}
        </p>
      )}

      {/* « Attraper un ballon » (demande d'albino) : la passe avance avec l'XP vers le niveau suivant. Le lancer se joue
          quand la carte arrive à l'écran, et à chaque retour. */}
      <section aria-labelledby="passe-title" className={cn(card, 'grid items-center gap-5 overflow-hidden lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-8')} style={enter(1)}>
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold tracking-[0.12em] text-[#0468ff] uppercase">{d.passe.eyebrow}</p>
          <h2 id="passe-title" className="mt-2 font-display text-[26px] leading-tight font-bold tracking-[-0.03em] text-bs-ink text-balance">
            {career.next ? format(t.career.progressTo, { level: t.career.names[career.next] }) : t.career.topLevel}
          </h2>
          <p className="mt-2 max-w-[46ch] text-[15px] leading-relaxed text-bs-ink-2 text-pretty">
            {career.scoredCalls === 0 ? t.career.empty : career.next ? d.passe.text : d.passe.textTop}
          </p>
          {career.next && career.scoredCalls > 0 && (
            <p className="mt-3 text-[14px] font-semibold text-bs-ink">
              {career.xpToNext ? format(t.career.remaining, { n: n(career.xpToNext) }) : t.career.xpDone}
              <span className="mx-2 text-bs-ink-2">·</span>
              {career.averageMet
                ? format(t.career.averageOk, { avg: career.recentAverage ?? 0 })
                : format(t.career.averageNeed, { n: RECENT_CALLS, avg: career.recentAverage ?? 0, need: CAREER_AVERAGE[career.next] })}
            </p>
          )}
          <Link href="/scenarios" className="bs-btn bs-btn-primary mt-5">
            <Play className="size-4 fill-current" aria-hidden="true" /> {d.intel.emptyCta}
          </Link>
        </div>
        <div className="min-w-0">
          <PasseNiveau
            part={career.next ? Math.min(0.92, career.progress / 100) : 1}
            label={
              career.next
                ? format(d.passe.label, { pct: new Intl.NumberFormat(tag, { style: 'percent' }).format(career.progress / 100), level: t.career.names[career.next] })
                : d.passe.labelTop
            }
            className="block h-[190px] w-full sm:h-[240px]"
          />
          <div className="mt-3 flex items-center justify-between gap-3 text-[13px] font-semibold text-bs-ink">
            <span className="flex min-w-0 items-center gap-2">
              <LevelImage level={career.level} size={32} />
              <span className="truncate">
                {d.passe.you} · {t.career.names[career.level]}
              </span>
            </span>
            {career.next && (
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate">{t.career.names[career.next]}</span>
                <LevelImage level={career.next} size={32} />
              </span>
            )}
          </div>
        </div>
      </section>

      {personalFirst && personalSection}

      {/* Indicateurs : cartes blanches, pastille d'icône teintée, mini-graphique de la couleur de la carte. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <KpiCard
          title={d.kpiMinutes}
          icon="clock"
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
          icon="phone-call"
          tone="blue"
          value={n(pulse.calls.value)}
          delta={<Change value={pulse.calls.value} previous={pulse.calls.previous} label={vs} tag={tag} />}
          index={1}
        >
          <DotMatrix values={pulse.calls.grid} label={d.callsChart} tone="blue" tip={(i, v) => `${tip.slice(pulse.since, now, i, pulse.calls.grid.length)}\n${tip.calls(v)}`} />
        </KpiCard>

        <KpiCard
          title={d.kpiBest}
          icon="trophy"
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
          icon="calendar-check"
          tone="orange"
          value={format(d.activeDaysValue, { n: pulse.activeDays.value, days })}
          delta={<p className="text-[12px] text-bs-ink-2">{d.activeDaysHint}</p>}
          index={3}
        >
          <DottedLine values={pulse.calls.byDay} label={d.activeDaysChart} tone="orange" tip={(from, to, v) => `${tip.days(pulse.since, from, to)}\n${tip.calls(v)}`} />
        </KpiCard>

        <KpiCard
          title={d.kpiCredits}
          icon="coins"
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
          icon="gauge"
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

      {/* Progression : niveau actuel, XP, succès, et la frise des quatre niveaux. */}
      <section id="progression" aria-labelledby="progression-title" className="grid scroll-mt-24 gap-4">
        <div className="min-w-0">
          <h2 id="progression-title" className="font-display text-[28px] font-bold tracking-[-0.03em] text-bs-ink">
            {t.career.title}
          </h2>
          <p className="mt-0.5 text-[14px] text-bs-ink-2">{t.career.subtitle}</p>
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <BlackStartLevelCard career={career} name={auth.user.name} t={t} locale={locale} achievements={false} />
          <div className="grid min-w-0 gap-4">
            <BlackStartLevelTimeline career={career} t={t} locale={locale} />
            <BlackStartAchievements career={career} t={t} locale={locale} panel />
          </div>
        </div>
      </section>
      <BlackStartLevelUpModal userId={auth.user.id} level={career.level} rank={career.rank} copy={levelUpCopy(career, t, locale)} />

      {/* Intelligence IA : point faible, objections qui coûtent des points et exercice conseillé, d'après les analyses. */}
      <AiIntelligence intel={intel} t={t} locale={locale} voiceReady={!!provider} />

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1.45fr_1fr]">
        {/* Temps par type d'appel : anneau épais et légende. */}
        <section className={cn(card, 'flex flex-col')} style={enter(7)}>
          <CardTitle action={periodPill}>{d.familiesTitle}</CardTitle>
          <div className="mt-5 grid flex-1 items-center gap-6 sm:max-xl:grid-cols-[200px_minmax(0,1fr)]">
            <div className="mx-auto w-full max-w-[212px]">
              <Donut segments={familySegments} center={format(d.minutesValue, { n: n(familyTotal) })} caption={d.familiesTotal} format={tip.minutes} />
            </div>
            {familyTotal === 0 ? (
              <p className="text-[13.5px] text-bs-ink-2">{d.familiesEmpty}</p>
            ) : (
              <ul className="grid gap-x-5 gap-y-3 text-[13px] sm:grid-cols-2">
                {familySegments.slice(0, 6).map((s) => (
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
                  names={false}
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
            <RankList items={pulse.topScenarios.map((s) => ({ id: s.id, title: s.title, n: s.n, href: `/scenarios/${s.id}` }))} max={maxScenario} format={tip.calls} />
          )}
        </section>

        {/* Issue des appels en bulles. */}
        <section className={card} style={enter(11)}>
          <CardTitle>{d.outcomesTitle}</CardTitle>
          {pulse.outcomes.length === 0 ? (
            <p className="mt-3 text-[13.5px] text-bs-ink-2">{d.outcomesEmpty}</p>
          ) : (
            <div className="mt-3">
              <Bubbles items={pulse.outcomes.map((o) => ({ label: t.report.outcome[o.key], value: o.n }))} format={tip.calls} />
            </div>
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
                <li key={s.id} className="flex min-w-0 items-center gap-2.5 py-1.5">
                  <span className="relative -my-1 -ml-1.5 shrink-0">
                    <CallPortrait prospect={callers.get(s.id)} size={60} />
                    <span aria-hidden="true" className="absolute right-2 bottom-2 size-3 rounded-full ring-2 ring-white" style={{ background: STATUS_DOT[statusTone(s.status)] }} />
                  </span>
                  <Link href={`/simulations/${s.id}`} className="group min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-bs-ink group-hover:text-bs-blue">{callers.get(s.id)?.name ?? s.title}</span>
                    <span className="block truncate text-[12.5px] text-bs-ink-2" title={s.title}>
                      {/* Un appel terminé montre sa note à droite : son statut n'est lu que par les lecteurs d'écran. */}
                      <span className={s.status === 'completed' ? 'sr-only' : undefined}>{t.enums.status[s.status as 'completed']} · </span>
                      {timeAgo(s.createdAt, now, tag)}
                      {callers.has(s.id) && ` · ${s.title}`}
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

        {/* À retenir : carte en dégradé pastel, objet de verre fixe. */}
        <section
          className={cn(card, '@container flex min-h-[220px] overflow-hidden border-[#e7e3fb] bg-[linear-gradient(150deg,#eef1ff,#f6eeff_55%,#fdf0f8)]')}
          style={enter(12)}
        >
          <div className="flex w-full flex-col gap-4 @[430px]:flex-row">
            <div className="flex min-w-0 flex-col @[430px]:flex-1">
              <h2 className="flex items-center gap-2.5 font-display text-[18px] font-bold tracking-[-0.025em] text-bs-ink">
                <VerreIcon name="sparkles" size={42} className="-my-1 -ml-1" />
                {d.insightTitle}
              </h2>
              <p className="mt-3 max-w-[36ch] text-[15px] leading-relaxed text-bs-ink">
                {pulse.weakest
                  ? format(d.insightText, { skill: t.enums.skill[pulse.weakest.skill], score: pulse.weakest.value, n: pulse.weakest.n })
                  : d.insightWaiting}
                {pulse.weakest && goals.has(pulse.weakest.skill) && ` ${d.insightGoal}`}
              </p>
              <Link
                href={practice ? `/scenarios/${practice.scenario.id}` : '/scenarios'}
                className="mt-auto inline-flex w-fit items-center gap-1.5 pt-3 text-[13.5px] font-semibold text-bs-blue hover:underline"
              >
                {practice ? d.insightLink : d.insightStart}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
            <GlassRing className="-mr-3 mt-auto -mb-3 h-auto w-[190px] shrink-0 self-end @[430px]:mt-0 @[430px]:mb-0 @[430px]:self-center" />
          </div>
        </section>
      </div>

      {/* Compétences à surveiller. */}
      <section aria-labelledby="skills-title" className={cn(card, '@container overflow-x-auto')} style={enter(12)}>
        <CardTitle id="skills-title" action={pulse.skills.length > 0 && <ViewAll href="/simulations">{d.viewAll}</ViewAll>}>
          {d.skillsTable}
        </CardTitle>
        {pulse.skills.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-bs-ink-2">{d.skillsTableEmpty}</p>
        ) : (
          <table className="mt-3 w-full min-w-[660px] text-[13px]">
            <thead className="text-left text-[11px] tracking-[0.04em] text-bs-ink-2 uppercase">
              <tr className="border-b border-bs-line">
                <th className="py-2.5 pr-4 pl-3 align-bottom font-semibold">{d.cols.skill}</th>
                <th className="py-2.5 pr-4 align-bottom font-semibold">{d.cols.score}</th>
                <th className="py-2.5 pr-4 align-bottom font-semibold">{d.cols.trend}</th>
                <th className="py-2.5 pr-4 align-bottom font-semibold">{d.cols.last}</th>
                <th className="py-2.5 pr-4 align-bottom font-semibold">{d.cols.n}</th>
                <th className="py-2.5 pr-4 align-bottom font-semibold">{d.cols.goal}</th>
                <th className="py-2.5 pr-4 align-bottom font-semibold">{d.cols.state}</th>
              </tr>
            </thead>
            <tbody>
              {pulse.skills.map((row) => {
                const first = row.history[0];
                const last = row.history[row.history.length - 1];
                return (
                  <tr key={row.skill} className="border-b border-bs-line/70 last:border-b-0">
                    <td className="py-3 pr-4 pl-3 font-medium text-bs-ink">{t.enums.skill[row.skill]}</td>
                    <td className="py-3 pr-4">
                      <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums', scoreTone(row.value))}>{row.value}</span>
                    </td>
                    <td className="py-3 pr-4">
                      <TrendLine
                        values={row.history}
                        tone={last > first ? 'up' : last < first ? 'down' : 'flat'}
                        tip={(i, v) => `${t.enums.skill[row.skill]} · ${tip.callsLabel(i, i)}\n${tip.score(v)}`}
                      />
                    </td>
                    <td className="py-3 pr-4 text-bs-ink-2">{timeAgo(row.last, now, tag)}</td>
                    <td className="py-3 pr-4">
                      <span className="flex items-center gap-2.5">
                        <span aria-hidden="true" className="bs-tube w-10 @[860px]:w-24" style={{ ['--v' as string]: `${(row.n / maxEvaluations) * 100}%` }}>
                          <span />
                        </span>
                        <span className="font-medium text-bs-ink tabular-nums">{n(row.n)}</span>
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-bs-ink-2">{goals.has(row.skill) ? d.yes : d.none}</td>
                    <td className="py-3 pr-4">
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
              <VerreIcon name="clipboard-list" size={38} />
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
            <h2 id="reco" className="font-display text-[28px] font-bold tracking-[-0.03em] text-bs-ink">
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
