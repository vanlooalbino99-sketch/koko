import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  BarChart3,
  Check,
  FileText,
  Lightbulb,
  Loader2,
  MessageSquare,
  Mic,
  Phone,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Video,
  X,
  } from 'lucide-react';
import { regenerateAnalysisAction } from '@/app/actions/simulations';
import { StatusBadge } from '@/app/(app)/simulations/status';
import {
  ScoreDial,
  ScoreOverTime,
  SkillRadarLight,
  TierDonut,
} from '@/components/report/charts';
import { ScenarioCard } from '@/components/scenarios/scenario-card';
import { ScoreTube, SKILL_ICONS } from '@/components/verre/competences';
import { VerreIcon, type VerreName } from '@/components/verre/icon';
import { PortraitVoix } from '@/components/verre/portrait-voix';
import { ToneTag } from '@/components/vox/vox-screen';
import { Badge } from '@/components/ui/badge';
import { FormAlert } from '@/components/ui/field';
import { BENCHMARK_MIN, scenarioBenchmark } from '@/lib/analysis/benchmark';
import { LEVEL_COLORS, LEVELS, levelOf } from '@/lib/analysis/levels';
import { LevelBadge, LevelLadder } from '@/components/report/level';
import { BlackStartLevelBadge } from '@/components/niveaux/level-badge';
import { BlackStartLevelUpModal } from '@/components/niveaux/level-up-modal';
import { levelUpCopy } from '@/components/niveaux/copy';
import { getCareer } from '@/lib/dashboard/career';
import { analyzerFromEnv } from '@/lib/analysis/claude';
import type { AnalysisResult } from '@/lib/analysis/schema';
import { canReanalyze, getAnalysis, isUnavailable, unavailableDetail } from '@/lib/analysis/service';
import { platformUsage } from '@/lib/billing/credits';
import { getDb } from '@/lib/server/db';
import type { TranscriptTurn } from '@/lib/db/schema';
import type { Family, Locale, Skill } from '@/lib/domain';
import { format, formatDate, type Dictionary } from '@/lib/i18n';
import { annotate, speechReport, TALK_TARGET } from '@/lib/live/speech';
import { cardProspects, listScenariosByIds } from '@/lib/scenarios/service';
import { scheduleAnalysis } from '@/lib/server/analysis';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { getSimulation, listSimulations, syncSimulation } from '@/lib/simulations/service';
import { voiceProviderFromEnv } from '@/lib/voice/provider';
import { cn } from '@/lib/utils';
import { AutoRefresh } from './auto-refresh';
import { PrintButton, RecordingPlayer } from './report-client';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

const TABS = ['overview', 'skills', 'analysis', 'questions', 'recommendations', 'speech', 'objections', 'recording'] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS: Record<Tab, typeof FileText> = {
  overview: FileText,
  skills: Target,
  analysis: BarChart3,
  questions: MessageSquare,
  recommendations: Lightbulb,
  speech: Mic,
  objections: ShieldAlert,
  recording: Video,
};

const OUTCOME_TONE: Record<AnalysisResult['outcome'], string> = {
  next_step_won: 'border-teal/30 bg-teal/5 text-teal',
  postponed: 'border-warning/30 bg-warning/5 text-warning',
  lost: 'border-destructive/30 bg-destructive/5 text-destructive',
  unclear: 'text-muted-foreground',
};

const HANDLING_TONE: Record<AnalysisResult['objections'][number]['handling'], string> = {
  well: 'border-teal/30 bg-teal/5 text-teal',
  partly: 'border-warning/30 bg-warning/5 text-warning',
  poorly: 'border-destructive/30 bg-destructive/5 text-destructive',
  not_raised: 'text-muted-foreground',
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { auth } = await requireOnboarded();
  const sim = await getSimulation(await getDb(), auth, (await params).id);
  return { title: sim?.scenarioTitle };
}

// Suffixe ordinal du centile : 72e, 1er ; 72nd, 1st.
function ordinal(n: number, locale: Locale) {
  if (locale === 'fr') return n === 1 ? 'er' : 'e';
  const rule = new Intl.PluralRules('en-US', { type: 'ordinal' }).select(n);
  return { one: 'st', two: 'nd', few: 'rd', other: 'th', zero: 'th', many: 'th' }[rule];
}

function clock(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function Panel({ title, className, children, actions }: { title?: string; className?: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className={cn('rounded-[24px] border border-bs-line bg-white p-5 sm:p-6', className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="font-display text-[20px] font-bold tracking-[-0.03em] text-bs-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

// Repère chiffré du rapport : grande valeur, sa phrase, et son objet de verre.
function Fact({ icon, label, text, children }: { icon: VerreName; label: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2 border-bs-line p-5 not-last:border-r max-lg:nth-2:border-r-0 max-lg:nth-[-n+2]:border-b">
      <div className="min-w-0">
        <dt className="text-[13.5px] font-medium text-bs-ink">{label}</dt>
        <dd>
          {children !== undefined && children !== false && (
            <span className="mt-1.5 block font-display text-[44px] leading-none font-bold tracking-[-0.05em] text-bs-ink tabular-nums">{children}</span>
          )}
          <span className="mt-2 block text-[12.5px] leading-snug text-bs-ink-2">{text}</span>
        </dd>
      </div>
      <VerreIcon name={icon} size={52} className="-mt-1 -mr-1 max-sm:hidden" />
    </div>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return ok ? (
    <Check className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden="true" />
  ) : (
    <X className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
  );
}

function Transcript({ turns, prospectName, t, language }: { turns: TranscriptTurn[]; prospectName: string; t: Dictionary; language: Locale }) {
  if (turns.length === 0) return <p className="text-sm text-muted-foreground">{t.history.transcriptEmpty}</p>;
  return (
    <ol className="grid gap-3">
      {turns.map((turn, i) => (
        <li key={i} id={`turn-${i}`} className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3 text-[14.5px] leading-relaxed">
          <span className="pt-0.5 text-xs text-muted-foreground tabular-nums">{clock(turn.at)}</span>
          <p className={turn.role === 'seller' ? 'text-foreground' : 'text-muted-foreground'}>
            <span className="mr-2 text-[11px] font-semibold tracking-wide uppercase">{turn.role === 'seller' ? t.call.you : prospectName}</span>
            {turn.role === 'seller'
              ? annotate(turn.text, language).map((p, k) =>
                  p.mark === 'filler' ? (
                    <span key={k} className="underline decoration-dotted underline-offset-4">
                      {p.text}
                    </span>
                  ) : p.mark ? (
                    <mark key={k} className={cn('rounded px-0.5 text-foreground', p.mark === 'hedge' ? 'bg-[#f28a55]/25' : 'bg-[#d64dbb]/20')}>
                      {p.text}
                    </mark>
                  ) : p.question ? (
                    <mark key={k} className="rounded bg-[#16a36a]/15 px-0.5 text-foreground">
                      {p.text}
                    </mark>
                  ) : (
                    <span key={k}>{p.text}</span>
                  ),
                )
              : (
                  <>
                    <ToneTag tones={turn.tones} labels={t.call.tones} />
                    {turn.text}
                  </>
                )}
            {turn.interrupted && <span className="ml-1 text-warning">…</span>}
          </p>
        </li>
      ))}
    </ol>
  );
}

export default async function SimulationPage({ params, searchParams }: Props) {
  const { auth } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const h = t.history;
  const r = t.report;
  const db = await getDb();
  const id = (await params).id;
  const requested = (await searchParams).tab;
  const tab: Tab = TABS.includes(requested as Tab) ? (requested as Tab) : 'overview';
  let sim = await getSimulation(db, auth, id);
  if (!sim) notFound();
  const provider = voiceProviderFromEnv();
  if (provider && ['connecting', 'in_progress', 'processing'].includes(sim.status)) {
    await syncSimulation(db, provider, sim).catch(() => undefined);
    sim = (await getSimulation(db, auth, id))!;
  }
  if (sim.status === 'completed') await scheduleAnalysis(sim.id);
  const analysis = sim.status === 'completed' ? await getAnalysis(db, sim.id) : null;
  const result = analysis?.status === 'completed' ? (analysis.result as AnalysisResult) : null;
  const analyzerReady = analyzerFromEnv() !== null;
  const regenerating = analysis?.status === 'failed' && analysis.error === 'regenerate';
  // Plafond quotidien de la plateforme atteint : l'analyse attend le lendemain.
  const saturated = sim.status === 'completed' && analyzerReady && (await platformUsage(db)).analysisSaturated;
  const deferred = saturated && (!analysis || regenerating);
  const waitingForAnalysis =
    sim.status === 'completed' &&
    analyzerReady &&
    !deferred &&
    (!analysis || analysis.status === 'running' || (analysis.status === 'failed' && analysis.attempts < 3));
  const pending = ['connecting', 'in_progress', 'processing'].includes(sim.status) || waitingForAnalysis;
  const transcript = sim.transcript ?? [];
  const language = sim.scenarioLanguage as Locale;
  const skillLabel = (skill: string) => t.enums.skill[skill as Skill] ?? skill;
  // Progression de la personne (niveau, XP) : seulement pour un appel noté, le sien.
  const career = result && sim.overallScore !== null ? await getCareer(db, auth) : null;
  const href = (to: Tab) => (to === 'overview' ? `/simulations/${sim.id}` : `/simulations/${sim.id}?tab=${to}`);

  const button =
    'bs-btn bs-btn-secondary h-10 px-3.5 text-[13.5px] disabled:pointer-events-none disabled:opacity-50';

  return (
    <div className="bs-light bs-app-light min-h-dvh bg-bs-soft px-2 py-3 sm:px-6 sm:py-8 print:bg-white print:bg-none print:p-0">
      <article className="bs-enter relative mx-auto max-w-[1240px] rounded-[32px] border border-bs-line bg-white shadow-[0_50px_110px_-70px_rgb(70_50_210/0.55)] print:border-0 print:shadow-none">
        <Link
          href="/simulations"
          aria-label={r.close}
          title={r.close}
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-surface-2 hover:text-foreground print:hidden"
        >
          <X className="size-4" aria-hidden="true" />
        </Link>

        <header className="flex flex-wrap items-start justify-between gap-4 px-5 pt-6 sm:px-7 sm:pt-7 lg:flex-nowrap">
          <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:gap-4 lg:basis-0">
            {/* Le prospect de l'appel, dans l'anneau de sa voix : le même que sur sa fiche et pendant l'appel. */}
            {sim.prospectFace ? (
              <PortraitVoix face={sim.prospectFace} seed={sim.prospectName} size={122} alt={sim.prospectName} className="-my-3 -ml-3 max-sm:-ml-4" />
            ) : (
              <VerreIcon name="file-text" size={64} />
            )}
            <div className="min-w-0">
              <h1 className="font-display text-[28px] leading-tight font-bold tracking-[-0.035em] text-bs-ink sm:text-[34px]">{r.title}</h1>
              <p className="mt-0.5 truncate text-sm text-muted-foreground" title={sim.scenarioTitle}>
                {format(r.by, { name: auth.user.name, scenario: sim.scenarioTitle, date: formatDate(sim.createdAt, locale) })}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <StatusBadge status={sim.status} t={t} />
                <span>{t.enums.family[sim.scenarioFamily as Family]}</span>
                {sim.status === 'completed' && sim.endReason && <span>· {h.endedBy[sim.endReason as keyof typeof h.endedBy]}</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 lg:shrink-0 lg:pr-8 print:hidden">
            <Link href={href(tab)} className={button}>
              <RefreshCw className="size-4" aria-hidden="true" /> {r.refresh}
            </Link>
            {result && (
              <form action={regenerateAnalysisAction}>
                <input type="hidden" name="simulation" value={sim.id} />
                <button type="submit" className={button} disabled={!analyzerReady || saturated || !canReanalyze(analysis)} title={r.regenerateHint}>
                  <RotateCcw className="size-4" aria-hidden="true" /> {r.regenerate}
                </button>
              </form>
            )}
            <PrintButton label={r.print} className={button} />
            {provider && (
              <Link href={`/scenarios/${sim.scenarioId}/call`} className={button}>
                <Phone className="size-4" aria-hidden="true" /> {h.retry}
              </Link>
            )}
          </div>
        </header>

        {career && (
          <BlackStartLevelUpModal userId={auth.user.id} level={career.level} rank={career.rank} copy={levelUpCopy(career, t, locale)} progressHref="/dashboard#progression" />
        )}

        {sim.drill && (
          <p className="mx-5 mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-teal/30 bg-teal/10 px-4 py-2.5 text-sm sm:mx-7 print:hidden">
            <span>{sim.drill.kind === 'moment' ? r.drillBanner : r.resumedBanner}</span>
            <Link href={`/simulations/${sim.drill.fromSimulationId}`} className="text-primary underline-offset-2 hover:underline">
              {r.drillOrigin}
            </Link>
            {sim.drill.kind === 'moment' && provider && (
              <Link
                href={`/scenarios/${sim.scenarioId}/call?${new URLSearchParams({ exercice: sim.drill.fromSimulationId, moment: String(sim.drill.moment ?? 0) })}`}
                className="text-primary underline-offset-2 hover:underline"
              >
                {r.drillAgain}
              </Link>
            )}
          </p>
        )}

        {result && (
          <nav aria-label={r.tabsLabel} className="mt-5 overflow-x-auto border-b border-border px-3 sm:px-5 print:hidden">
            <ul className="flex min-w-max gap-1">
              {TABS.map((key) => {
                const Icon = TAB_ICONS[key];
                const active = key === tab;
                return (
                  <li key={key}>
                    <Link
                      href={href(key)}
                      scroll={false}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'relative mb-2 inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] transition-colors',
                        active ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                      {r.tabs[key]}
                      {active && <span aria-hidden="true" className="absolute inset-x-3 -bottom-2 h-[2.5px] rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        <div className="grid gap-5 px-3 py-5 sm:px-6 sm:py-6">
          {pending && <AutoRefresh simulationId={sim.id} status={sim.status} analysis={analysis?.status ?? null} />}
          {['connecting', 'in_progress', 'processing'].includes(sim.status) && <FormAlert tone="success" message={h.processing} />}
          {sim.status === 'failed' && <FormAlert message={h.failed} />}
          {sim.status === 'cancelled' && <FormAlert message={h.cancelled} />}

          {sim.status === 'completed' && !result && (
            <Panel className="flex items-start gap-3 border-[#e4dafc] bg-[#f6f2ff]">
              {waitingForAnalysis && !isUnavailable(analysis) ? (
                <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
              ) : (
                <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              )}
              <div className="grid gap-1">
                <p className="text-sm" role="status">
                  {!analyzerReady
                    ? r.notConfigured
                    : deferred
                      ? r.deferred
                      : analysis?.status === 'insufficient'
                        ? r.insufficient
                        : isUnavailable(analysis)
                          ? r.unavailable
                          : analysis?.status === 'failed' && !regenerating
                            ? analysis.attempts < 3
                              ? r.failed
                              : r.failedFinal
                            : r.analyzing}
                </p>
                {analysis && isUnavailable(analysis) && auth.user.isPlatformAdmin && (
                  <p className="text-xs break-words text-bs-ink-2">{format(r.unavailableDetail, { detail: unavailableDetail(analysis) })}</p>
                )}
              </div>
            </Panel>
          )}

          {result &&
            (await (async () => {
              switch (tab) {
                case 'overview':
                  return <Overview />;
                case 'skills':
                  return <SkillsTab />;
                case 'analysis':
                  return <AnalysisTab />;
                case 'questions':
                  return <QuestionsTab />;
                case 'recommendations':
                  return <RecommendationsTab />;
                case 'speech':
                  return <SpeechTab />;
                case 'objections':
                  return <ObjectionsTab />;
                case 'recording':
                  return <RecordingTab />;
              }
            })())}

          {sim.status === 'completed' && !result && (
            <Panel title={h.transcript}>
              <Transcript turns={transcript} prospectName={sim.prospectName} t={t} language={language} />
            </Panel>
          )}
        </div>
      </article>
    </div>
  );

  // ─── Onglets ───────────────────────────────────────────────────────────────

  async function Overview() {
    const res = result!;
    const current = sim!;
    const [benchmark, history] = await Promise.all([
      scenarioBenchmark(db, current.scenarioId, current.id, res.overallScore),
      listSimulations(db, auth, 50),
    ]);
    const scored = history
      .filter((s) => s.overallScore !== null)
      .slice(0, 8)
      .reverse();
    const strengths = res.skills.filter((s) => s.score >= 70).length;
    const weak = res.skills.filter((s) => s.score < 50).length;
    // Du plus haut au plus bas : Expert, Pro, Intermédiaire, Débutant.
    const tiers = [...LEVELS].reverse().map((level) => ({ key: level, count: res.skills.filter((s) => levelOf(s.score) === level).length }));
    const total = res.skills.length;
    const insights = [
      res.strengths[0] && { icon: 'trending-up', text: res.strengths[0] },
      res.focusSkills.length > 0 && { icon: 'target', text: format(r.insightFocus, { skills: res.focusSkills.map(skillLabel).join(', ') }) },
      res.improvements[0] && { icon: 'message-circle', text: res.improvements[0].why },
    ].filter(Boolean) as { icon: VerreName; text: string }[];
    const durationText = current.durationSeconds != null ? clock(current.durationSeconds) : '—';

    return (
      <>
        {/* Le verdict d'abord : la note dans son anneau de verre, le niveau et ce qui manque pour le suivant. */}
        <div className="bs-verdict grid gap-x-12 gap-y-8 px-1 pt-2 pb-4 sm:px-4 lg:grid-cols-[auto_minmax(0,1fr)]">
          <section aria-labelledby="report-title" className="grid content-center justify-items-center gap-4 text-center">
            <h2 id="report-title" className="text-[15px] font-semibold text-bs-ink">
              {r.overall}
            </h2>
            <div className="relative grid place-items-center" data-tip={`${t.charts.overall}\n${res.overallScore} / 100\n${format(r.levelBadge, { level: r.levels[levelOf(res.overallScore)] })}`}>
              <ScoreDial score={res.overallScore} />
              <p className="absolute flex items-baseline font-display font-bold text-bs-ink tabular-nums">
                <span className="text-[76px] leading-none tracking-[-0.06em]">{res.overallScore}</span>
                <span className="ml-1 text-[17px] font-semibold text-bs-ink-2">/100</span>
              </p>
            </div>
            <LevelBadge score={res.overallScore} labels={r.levels} size="md" />
          </section>
          <LevelLadder score={res.overallScore} focus={res.focusSkills.map(skillLabel)} r={r} />
        </div>

        {career && (
          <section
            aria-label={t.career.title}
            className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[24px] border border-bs-line bg-[linear-gradient(120deg,#fbfbfe,#f6f3ff)] p-4 sm:px-5"
            data-testid="report-career"
          >
            <BlackStartLevelBadge
              level={career.level}
              name={t.career.names[career.level]}
              description={career.next ? `${t.career.yourLevel} · ${format(t.career.progressTo, { level: t.career.names[career.next] })} · ${career.progress} %` : `${t.career.yourLevel} · ${t.career.topLevel}`}
              progress={career.next ? career.progress : undefined}
              progressLevel={career.next ?? career.level}
              progressLabel={career.next ? format(t.career.progressTo, { level: t.career.names[career.next] }) : undefined}
              size="sm"
              className="min-w-[240px] flex-1"
            />
            <p className="text-[13.5px] font-semibold text-bs-ink tabular-nums">
              {format(t.career.callXp, { n: res.overallScore })}
              <span className="block text-[12.5px] font-normal text-bs-ink-2">{format(t.career.xp, { n: new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB').format(career.xp) })}</span>
            </p>
            <Link href="/dashboard#progression" className="bs-btn bs-btn-secondary h-10 px-3.5 text-[13.5px] print:hidden">
              {t.career.viewProgress}
            </Link>
          </section>
        )}

        <dl className="grid grid-cols-2 overflow-hidden rounded-[24px] border border-bs-line lg:grid-cols-4">
          <Fact icon="chart-line" label={r.percentile} text={benchmark.percentile !== null ? format(r.percentileText, { n: benchmark.percentile }) : format(r.percentileWaiting, { n: benchmark.n, min: BENCHMARK_MIN })}>
            {benchmark.percentile !== null && (
              <>
                {benchmark.percentile}
                <sup className="ml-0.5 text-[0.42em] font-semibold tracking-normal">{ordinal(benchmark.percentile, locale)}</sup>
              </>
            )}
          </Fact>
          <Fact icon="shield-check" label={r.strengthsCount} text={r.strengthsText}>
            {strengths}
          </Fact>
          <Fact icon="zap" label={r.improveCount} text={r.improveText}>
            {weak}
          </Fact>
          <Fact icon="clock" label={r.duration} text={r.durationUnit}>
            {durationText}
          </Fact>
        </dl>

        <div className="grid gap-4 lg:grid-cols-[1fr_1.25fr]">
          <Panel
            title={r.skillOverview}
            actions={
              <span className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-[2.5px] w-5 rounded bg-primary" /> {r.yourScore}
                </span>
                {Object.keys(benchmark.skillAverages).length > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="w-5 border-t-2 border-dashed border-[#77778a]" /> {r.averageScore}
                  </span>
                )}
              </span>
            }
          >
            <SkillRadarLight
              label={r.skillsTitle}
              axes={res.skills.map((s) => ({ label: skillLabel(s.skill), score: s.score, average: benchmark.skillAverages[s.skill] }))}
              tips={res.skills.map((s) =>
                [
                  skillLabel(s.skill),
                  format(t.charts.you, { n: s.score }),
                  typeof benchmark.skillAverages[s.skill] === 'number' ? format(t.charts.others, { n: Math.round(benchmark.skillAverages[s.skill]!) }) : '',
                ]
                  .filter(Boolean)
                  .join('\n'),
              )}
            />
            {Object.keys(benchmark.skillAverages).length === 0 && (
              <p className="text-center text-xs text-muted-foreground">{format(r.averageWaiting, { min: BENCHMARK_MIN })}</p>
            )}
          </Panel>

          <Panel title={r.breakdown}>
            <div className="hidden grid-cols-[minmax(0,1fr)_56px_124px] items-center gap-x-4 pb-2 text-xs text-muted-foreground sm:grid">
              <span />
              <span className="text-right">{r.scoreCol}</span>
              <span>{r.feedbackCol}</span>
            </div>
            <ul className="grid gap-3.5">
              {res.skills.map((s) => (
                  <li key={s.skill} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_56px_124px]">
                    <div className="flex min-w-0 items-center gap-3">
                      <VerreIcon name={SKILL_ICONS[s.skill as Skill] ?? 'sparkles'} size={44} className="-my-1" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-bs-ink">{skillLabel(s.skill)}</p>
                        <ScoreTube score={s.score} className="mt-1.5" />
                      </div>
                    </div>
                    {/* Sur téléphone, le niveau passe sous la note : le nom de la compétence reste entier. */}
                    <div className="grid justify-items-end gap-1 sm:contents">
                      <span className={cn('text-right font-display text-[17px] font-bold tracking-[-0.02em] tabular-nums', s.score < 40 && 'text-destructive')}>{s.score}%</span>
                      <LevelBadge score={s.score} labels={r.levels} className="sm:justify-self-start" />
                    </div>
                  </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title={r.scoreOverTime}>
            {scored.length >= 2 ? (
              <ScoreOverTime
                label={r.scoreOverTime}
                points={scored.map((s) => ({
                  label: new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short' }).format(s.createdAt),
                  score: s.overallScore!,
                  current: s.id === current.id,
                }))}
                tips={scored.map((s) => `${formatDate(s.createdAt, locale)}${s.id === current.id ? ` · ${t.charts.thisCall}` : ''}\n${s.overallScore} / 100`)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{r.scoreOverTimeEmpty}</p>
            )}
          </Panel>

          <Panel title={r.byCategory}>
            <div className="@container">
              <div className="flex flex-col items-center gap-5 @[330px]:flex-row @[330px]:gap-4">
                <div className="w-[150px] shrink-0 @[330px]:w-[40%] @[330px]:max-w-[150px]">
                  <TierDonut segments={tiers} total={total} caption={r.totalSkills} labels={r.levelRange} />
                </div>
                <ul className="grid w-full flex-1 gap-3 text-[12.5px] whitespace-nowrap">
                  {tiers.map((tier) => (
                    <li key={tier.key} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true" className="bs-bille size-3" style={{ ['--b' as string]: LEVEL_COLORS[tier.key] }} />
                        {r.levelRange[tier.key]}
                      </span>
                      <span className="font-medium tabular-nums">
                        {tier.count} ({total ? Math.round((tier.count / total) * 100) : 0}%)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>

          <Panel title={r.insights}>
            <ul className="grid gap-4">
              {insights.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-[14.5px] leading-snug text-bs-ink">
                  <VerreIcon name={item.icon} size={46} className="-mt-1.5" />
                  <span className="pt-1">{item.text}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <section className="relative flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-[24px] bg-[linear-gradient(120deg,#eef1ff,#f7eeff_58%,#fff1f4)] p-6 ring-1 ring-[#e8e2fb] sm:flex-nowrap sm:p-8">
          <div className="max-w-[62ch]">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-[26px] font-bold tracking-[-0.035em] text-bs-ink">{r.summary}</h2>
                <Badge variant="outline" className={OUTCOME_TONE[res.outcome]}>
                  {r.outcome[res.outcome]}
                </Badge>
              </div>
              <p className="mt-3 text-[16px] leading-relaxed text-bs-ink text-pretty">{res.summary}</p>
              <p className="mt-3 text-[13px] text-bs-ink-2">{r.overallHint}</p>
            </div>
          </div>
          <VerreIcon name="trophy" size={190} className="bs-objet -my-6 max-sm:mx-auto" />
        </section>

        {res.prospectMemory?.trim() && (
          <section aria-labelledby="prospect-memory" className="flex items-center gap-4 rounded-[24px] border border-bs-line bg-white p-5 sm:gap-6 sm:p-6 max-sm:flex-col max-sm:items-start">
            {current.prospectFace ? <PortraitVoix face={current.prospectFace} seed={current.prospectName} size={132} className="-my-2 -ml-2" /> : <VerreIcon name="brain" size={72} />}
            <div className="min-w-0">
              <h2 id="prospect-memory" className="font-display text-[20px] font-bold tracking-[-0.03em] text-bs-ink">
                {format(r.prospectMemory, { name: current.prospectName })}
              </h2>
              <blockquote className="mt-2 max-w-[68ch] text-[16px] leading-relaxed text-bs-ink italic">« {res.prospectMemory.trim()} »</blockquote>
              <p className="mt-2 text-xs text-muted-foreground">{format(r.prospectMemoryHint, { name: current.prospectName })}</p>
            </div>
          </section>
        )}
      </>
    );
  }

  function SkillsTab() {
    const res = result!;
    return (
      <section className="grid gap-4 md:grid-cols-2">
        {res.skills.map((s) => (
          <Panel key={s.skill} className="grid content-start gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-[19px] font-bold tracking-[-0.03em] text-bs-ink">
                <VerreIcon name={SKILL_ICONS[s.skill as Skill] ?? 'sparkles'} size={44} className="-my-2 -ml-1" />
                {skillLabel(s.skill)}
              </h2>
              <span className="text-sm text-bs-ink-2 tabular-nums">
                <span className="font-display text-[28px] font-bold tracking-[-0.04em] text-bs-ink">{s.score}</span>/100 · {format(r.weight, { n: res.weights[s.skill] ?? 0 })}
              </span>
            </div>
            <ScoreTube score={s.score} />
            <p className="text-sm leading-relaxed text-muted-foreground">{s.justification}</p>
            {s.evidence.length > 0 && (
              <div className="grid gap-1.5">
                <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{r.evidence}</p>
                {s.evidence.map((e, i) => (
                  <blockquote key={i} className="border-l-2 border-primary/50 pl-3 text-sm">
                    « {e.quote} »{' '}
                    <Link href={`${href('recording')}#turn-${e.turn}`} className="text-xs text-muted-foreground hover:text-primary">
                      {format(r.turnAt, { t: clock(transcript[e.turn]?.at ?? 0) })}
                    </Link>
                  </blockquote>
                ))}
              </div>
            )}
          </Panel>
        ))}
      </section>
    );
  }

  function AnalysisTab() {
    const res = result!;
    return (
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title={r.criteriaTitle}>
          <ul className="grid gap-3">
            {res.successCriteria.map((c, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <Mark ok={c.met} />
                <span>
                  {c.criterion}
                  <span className="block text-xs text-muted-foreground">{c.evidence}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={r.hiddenTitle}>
          <ul className="grid gap-3">
            {res.hiddenFacts.map((f, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <Mark ok={f.uncovered} />
                <span>
                  {f.fact} <span className="text-xs text-muted-foreground">· {f.uncovered ? r.hiddenFound : r.hiddenMissed}</span>
                  {!f.uncovered && <span className="block text-xs text-muted-foreground">{format(r.hiddenHow, { q: f.howToUncover })}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={r.strengthsTitle}>
          <ul className="grid gap-2">
            {res.strengths.map((s, i) => (
              <li key={i} className="flex gap-2 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden="true" /> {s}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    );
  }

  function QuestionsTab() {
    const speech = speechReport(transcript, sim!.durationSeconds, language);
    const open = speech.questions.filter((q) => q.open).length;
    return (
      <Panel title={r.questionsAsked}>
        {speech.questions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{r.questionsEmpty}</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{format(r.questionsHint, { open, closed: speech.questions.length - open })}</p>
            <ol className="mt-4 grid gap-2.5">
              {speech.questions.map((q, i) => (
                <li key={i} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-start gap-3 rounded-xl border border-border bg-white p-3 text-sm">
                  <span className="text-xs text-muted-foreground tabular-nums">{clock(q.at)}</span>
                  <span>{q.text}</span>
                  <span
                    className={cn(
                      'rounded-md border px-2 py-0.5 text-[11.5px]',
                      q.open ? 'border-teal/30 bg-teal/10 text-teal' : 'border-border bg-surface-2 text-muted-foreground',
                    )}
                  >
                    {q.open ? r.openQ : r.closedQ}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </Panel>
    );
  }

  async function RecommendationsTab() {
    const res = result!;
    const recommended = await listScenariosByIds(db, auth, res.recommendedScenarioIds);
    const prospects = await cardProspects(db, recommended);
    return (
      <>
        {res.improvements.length > 0 && (
          <Panel title={r.improvementsTitle} className="grid gap-4">
            {res.improvements.map((imp, i) => (
              <div key={i} className="grid gap-2 rounded-xl border border-border bg-surface-2/60 p-4 md:grid-cols-2">
                <div>
                  <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{r.youSaid}</p>
                  <p className="mt-1 text-sm">« {imp.said} »</p>
                </div>
                <div>
                  <p className="text-xs font-medium tracking-wider text-teal uppercase">{r.better}</p>
                  <p className="mt-1 text-sm">« {imp.better} »</p>
                </div>
                <p className="text-sm text-muted-foreground md:col-span-2">{imp.why}</p>
                {provider && (
                  <div className="flex flex-wrap items-center gap-3 md:col-span-2 print:hidden">
                    <Link href={`/scenarios/${sim!.scenarioId}/call?${new URLSearchParams({ exercice: sim!.id, moment: String(i) })}`} className={button}>
                      <Repeat className="size-4" aria-hidden="true" /> {r.drillButton}
                    </Link>
                    <span className="text-xs text-muted-foreground">{r.drillHint}</span>
                  </div>
                )}
              </div>
            ))}
          </Panel>
        )}
        <section aria-labelledby="next-title" className="grid gap-3">
          <div>
            <h2 id="next-title" className="text-lg font-semibold">
              {r.nextTitle}
            </h2>
            <p className="text-sm text-muted-foreground">{format(r.nextHint, { skills: res.focusSkills.map(skillLabel).join(', ') })}</p>
          </div>
          {recommended.length === 0 ? (
            <p className="text-sm text-muted-foreground">{r.nextEmpty}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {recommended.map((scenario) => (
                <ScenarioCard key={scenario.id} scenario={scenario} t={t} prospect={prospects.get(scenario.id)} />
              ))}
            </div>
          )}
        </section>
      </>
    );
  }

  function SpeechTab() {
    const speech = speechReport(transcript, sim!.durationSeconds, language);
    const max = Math.max(1, ...speech.fillers.map((f) => f.count));
    const tile = (label: string, value: string, hint?: string) => (
      <div className="rounded-[24px] border border-bs-line bg-white p-5">
        <p className="text-sm text-bs-ink-2">{label}</p>
        <p className="mt-2 font-display text-[40px] leading-none font-bold tracking-[-0.045em] text-bs-ink tabular-nums">{value}</p>
        {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
      </div>
    );
    return (
      <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tile(r.talkRatio, speech.talkRatio === null ? '—' : `${speech.talkRatio} %`, format(r.talkRatioHint, { min: TALK_TARGET.min, max: TALK_TARGET.max }))}
          {tile(r.pace, speech.wordsPerMinute === null ? '—' : `${speech.wordsPerMinute}`, r.paceUnit)}
          {tile(r.longest, format(r.secondsShort, { n: speech.longestMonologueSeconds }))}
          {tile(r.interruptions, String(speech.interruptions))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel title={r.fillers}>
            {speech.fillerTotal === 0 ? (
              <p className="text-sm text-muted-foreground">{r.fillersNone}</p>
            ) : (
              <ul className="grid gap-2.5">
                {speech.fillers
                  .filter((f) => f.count > 0)
                  .map((f) => (
                    <li key={f.key} className="grid grid-cols-[120px_minmax(0,1fr)_32px] items-center gap-3 text-sm">
                      <span>{f.label}</span>
                      <span aria-hidden="true" className="bs-tube" style={{ ['--v' as string]: `${(f.count / max) * 100}%`, ['--a' as string]: '#f5834a', ['--b' as string]: '#ff6fb0' }}>
                        <span />
                      </span>
                      <span className="text-right tabular-nums">{f.count}</span>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>
          <Panel>
            <dl className="grid gap-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{r.hedges}</dt>
                <dd className="font-semibold tabular-nums">{speech.hedges}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{r.concessions}</dt>
                <dd className="font-semibold tabular-nums">{speech.concessions}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{r.questionsAsked}</dt>
                <dd className="font-semibold tabular-nums">{speech.questions.length}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">{r.speechHint}</p>
          </Panel>
        </div>
      </>
    );
  }

  function ObjectionsTab() {
    const res = result!;
    return (
      <Panel title={r.objectionsTitle}>
        <ul className="grid gap-3">
          {res.objections.map((o, i) => (
            <li key={i} className="grid gap-1 rounded-xl border border-border bg-white p-4 text-sm">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {o.objection}
                <Badge variant="outline" className={HANDLING_TONE[o.handling]}>
                  {r.handling[o.handling]}
                </Badge>
              </span>
              <span className="text-muted-foreground">{o.comment}</span>
            </li>
          ))}
        </ul>
      </Panel>
    );
  }

  function RecordingTab() {
    const current = sim!;
    return (
      <>
        <Panel title={r.tabs.recording}>
          <RecordingPlayer
            src={`/api/simulations/${current.id}/audio`}
            markers={(current.markers ?? []).map((at) => ({ at, label: format(r.goTo, { t: clock(at) }) }))}
            labels={{ missing: r.recordingMissing, markers: r.markers, markersEmpty: r.markersEmpty }}
          />
        </Panel>
        <Panel title={h.transcript}>
          <Transcript turns={transcript} prospectName={current.prospectName} t={t} language={language} />
        </Panel>
      </>
    );
  }
}
