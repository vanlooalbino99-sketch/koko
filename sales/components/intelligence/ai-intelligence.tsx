import Link from 'next/link';
import { ArrowRight, CircleAlert, Dumbbell, Lightbulb, MessageSquareWarning, Play, RotateCcw, Sparkles, Target, TrendingUp } from 'lucide-react';
import { enter } from '@/components/cockpit/panel';
import type { Intelligence } from '@/lib/dashboard/intelligence';
import type { Locale } from '@/lib/domain';
import { format, type Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { IntelTabs } from './intel-tabs';

// Section « Intelligence IA » du tableau de bord, en cartes blanches comme l'accueil : anneau de score et synthèse,
// points forts et lacunes, puis les onglets (plan d'action, points forts, à améliorer, scores, objections).

const panel = 'bs-panel min-w-0 rounded-[20px] p-5 sm:p-6';
// Couleur de l'anneau et du libellé (version foncée, lisible sur blanc) selon la note.
const GRADES = [
  { min: 80, key: 'excellent', ring: '#16a36a', text: '#12855a' },
  { min: 65, key: 'good', ring: '#3457f5', text: '#2a47d1' },
  { min: 50, key: 'fair', ring: '#f28a55', text: '#a8481a' },
  { min: 0, key: 'low', ring: '#e5484d', text: '#c8304f' },
] as const;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="size-[132px]" aria-hidden="true">
      <circle cx="64" cy="64" r={r} fill="none" stroke="#ebe8f7" strokeWidth="10" />
      <circle
        cx="64"
        cy="64"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${(score / 100) * c} ${c}`}
        transform="rotate(-90 64 64)"
        className="bs-fade-once"
      />
    </svg>
  );
}

function Dot({ tone }: { tone: 'green' | 'red' }) {
  return <span aria-hidden="true" className={cn('mt-[7px] size-1.5 shrink-0 rounded-full', tone === 'green' ? 'bg-bs-green' : 'bg-[#e5484d]')} />;
}

export function AiIntelligence({ intel, t, locale, voiceReady }: { intel: Intelligence | null; t: Dictionary; locale: Locale; voiceReady: boolean }) {
  const d = t.dashboard.intel;
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';
  const dec = (v: number) => new Intl.NumberFormat(tag, { maximumFractionDigits: 1 }).format(v);
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${dec(Math.abs(v))}`;

  const heading = (
    <h2 id="intel-title" className="flex items-center gap-3 font-display text-[22px] font-bold tracking-[-0.02em] text-bs-ink">
      <span className="bs-chip" data-tone="violet">
        <Sparkles className="size-4" aria-hidden="true" />
      </span>
      {d.title}
    </h2>
  );

  if (!intel) {
    return (
      <section aria-labelledby="intel-title" className={cn(panel, 'bs-enter grid gap-4')} style={enter(6)} data-intel="vide">
        {heading}
        <p className="max-w-[70ch] text-[14px] leading-relaxed text-bs-ink-2">{d.empty}</p>
        <Link href="/scenarios" className="bs-btn bs-btn-primary w-fit">
          <Play className="size-4" aria-hidden="true" /> {d.emptyCta}
        </Link>
      </section>
    );
  }

  const grade = GRADES.find((g) => (intel.score ?? 0) >= g.min)!;
  const since = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short' }).format(intel.since);
  const kind = (k: keyof typeof d.kinds) => d.kinds[k];
  const ex = intel.exercise;
  const delta = intel.score !== null && intel.previousScore !== null ? intel.score - intel.previousScore : null;
  const missed = (o: { poorly: number; partly: number }) => o.poorly + o.partly;
  const tip = intel.improvements[0];

  const subtitle =
    intel.scope === 'recent'
      ? format(d.subtitleRecent, { n: intel.calls })
      : intel.calls === 1
        ? d.subtitleWeekOne
        : format(d.subtitleWeek, { n: intel.calls });

  const coaching = [
    intel.weakest && format(d.coachingSkill, { skill: lower(t.enums.skill[intel.weakest.skill]), cost: dec(intel.weakest.cost) }),
    intel.losing && format(d.coachingObjection, { kind: kind(intel.losing.kind), example: intel.losing.example.replace(/[\s.!…]+$/u, '') }),
    tip && format(d.coachingExample, { said: tip.said, better: tip.better }),
  ].filter((s): s is string => !!s);

  const plan = (
    <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
      <div className="rounded-2xl bg-[linear-gradient(135deg,#3457f5,#5b3df0_55%,#7138e8)] p-6 text-white shadow-[0_18px_40px_-18px_rgb(76_60_200/0.6)]">
        <h3 className="flex items-center gap-2.5 font-display text-[20px] font-bold">
          <Lightbulb className="size-6" aria-hidden="true" /> {d.coachingTitle}
        </h3>
        <div className="mt-4 grid gap-2.5 text-[14.5px] leading-relaxed text-white">
          {coaching.length ? coaching.map((p) => <p key={p}>{p}</p>) : <p>{d.noFocus}</p>}
        </div>
      </div>
      <div className="pt-1">
        <h3 className="text-[18px] font-semibold text-bs-ink">{d.nextFocusTitle}</h3>
        {intel.focus.length === 0 ? (
          <p className="mt-4 text-[14px] text-bs-ink-2">{d.noFocus}</p>
        ) : (
          <ul className="mt-4 grid gap-3.5 text-[14px] leading-snug text-bs-ink">
            {intel.focus.map((f) => (
              <li key={f.kind + f.text} className="grid grid-cols-[auto_1fr] gap-2.5">
                <ArrowRight className="mt-0.5 size-4 text-bs-violet" aria-hidden="true" />
                <span>
                  {format(f.kind === 'objection' ? d.focusObjection : f.kind === 'question' ? d.focusQuestion : d.focusCriterion, { text: f.text })}
                  {f.detail && f.kind === 'objection' && <span className="mt-1 block text-[13px] text-bs-ink-2">{f.detail}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  const forces =
    intel.strengths.length === 0 ? (
      <p className="text-[14px] text-bs-ink-2">{d.noStrengths}</p>
    ) : (
      <div className="grid gap-3">
        <ul className="grid gap-2.5 text-[14px] text-bs-ink">
          {intel.strengths.map((s) => (
            <li key={s} className="flex gap-2.5">
              <Dot tone="green" />
              {s}
            </li>
          ))}
        </ul>
        <p className="text-[12.5px] text-bs-ink-2">{d.strengthsFrom}</p>
      </div>
    );

  const improve =
    intel.improvements.length === 0 ? (
      <p className="text-[14px] text-bs-ink-2">{d.noImprovements}</p>
    ) : (
      <ul className="grid gap-3 md:grid-cols-2">
        {intel.improvements.map((i) => (
          <li key={i.simulationId + i.moment} className="grid gap-2.5 rounded-2xl border border-bs-line bg-white p-4 text-[13.5px] shadow-[0_1px_2px_rgb(23_23_43/0.04)]">
            <p className="truncate text-[12.5px] font-semibold text-bs-ink-2">{i.title}</p>
            <p>
              <span className="block text-[11px] font-bold tracking-wide text-[#c8304f] uppercase">{d.improveSaid}</span>
              <span className="text-bs-ink-2">« {i.said} »</span>
            </p>
            <p>
              <span className="block text-[11px] font-bold tracking-wide text-[#12855a] uppercase">{d.improveBetter}</span>
              <span className="font-medium text-bs-ink">« {i.better} »</span>
            </p>
            {i.why && <p className="text-[13px] text-bs-ink-2">{i.why}</p>}
            <p className="mt-1 flex flex-wrap gap-4 text-[13px] font-semibold">
              {voiceReady && (
                <Link
                  href={`/scenarios/${i.scenarioId}/call?${new URLSearchParams({ exercice: i.simulationId, moment: String(i.moment) })}`}
                  className="inline-flex items-center gap-1.5 text-bs-violet hover:underline"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" /> {d.replay}
                </Link>
              )}
              <Link href={`/simulations/${i.simulationId}`} className="text-bs-blue hover:underline">
                {d.viewReport}
              </Link>
            </p>
          </li>
        ))}
      </ul>
    );

  const th = 'py-2.5 pr-3 font-semibold';
  const scores = (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-[13.5px]">
        <thead className="text-left text-[11px] tracking-[0.04em] text-bs-ink-2 uppercase">
          <tr className="border-b border-bs-line">
            <th className={th}>{d.scoreCols.skill}</th>
            <th className={th}>{intel.scope === 'week' ? d.scoreCols.week : d.scoreCols.recent}</th>
            {intel.scope === 'week' && <th className={th}>{d.scoreCols.previous}</th>}
            <th className={th}>{d.scoreCols.cost}</th>
            <th className="py-2.5 font-semibold">{d.scoreCols.n}</th>
          </tr>
        </thead>
        <tbody>
          {intel.skills.map((s) => (
            <tr key={s.skill} className="border-b border-bs-line/70 last:border-b-0">
              <td className="py-3 pr-3 font-medium text-bs-ink">{t.enums.skill[s.skill]}</td>
              <td className="py-3 pr-3">
                <span className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-1.5 w-24 rounded-full bg-[#f0f0f6]">
                    <span className="block h-full rounded-full" style={{ width: `${s.value}%`, background: GRADES.find((g) => s.value >= g.min)!.ring }} />
                  </span>
                  <span className="font-semibold text-bs-ink tabular-nums">{s.value}</span>
                </span>
              </td>
              {intel.scope === 'week' && <td className="py-3 pr-3 text-bs-ink-2 tabular-nums">{s.previous ?? t.dashboard.none}</td>}
              <td className="py-3 pr-3 font-medium text-[#c8304f] tabular-nums">{s.cost > 0 ? `−${dec(s.cost)}` : '0'}</td>
              <td className="py-3 text-bs-ink-2 tabular-nums">{s.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const objections =
    intel.objections.length === 0 ? (
      <p className="text-[14px] text-bs-ink-2">{d.noObjections}</p>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-[13.5px]">
          <thead className="text-left text-[11px] tracking-[0.04em] text-bs-ink-2 uppercase">
            <tr className="border-b border-bs-line">
              {(['kind', 'raised', 'well', 'partly', 'poorly', 'gap'] as const).map((k) => (
                <th key={k} className={th}>
                  {d.objectionCols[k]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {intel.objections.map((o) => (
              <tr key={o.kind} className="border-b border-bs-line/70 last:border-b-0" title={o.example}>
                <td className="py-3 pr-3 font-medium text-bs-ink">{d.kindNames[o.kind]}</td>
                <td className="py-3 pr-3 text-bs-ink tabular-nums">{o.raised}</td>
                <td className="py-3 pr-3 font-medium text-[#12855a] tabular-nums">{o.well}</td>
                <td className="py-3 pr-3 font-medium text-[#a8481a] tabular-nums">{o.partly}</td>
                <td className="py-3 pr-3 font-medium text-[#c8304f] tabular-nums">{o.poorly}</td>
                <td className="py-3 pr-3 text-bs-ink tabular-nums">{o.gap === null ? t.dashboard.none : `${signed(-o.gap)} pts`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <section aria-labelledby="intel-title" className="bs-enter grid gap-4" style={enter(6)} data-intel="calcule">
      <div className="flex flex-wrap items-end justify-between gap-2">
        {heading}
        <p className="text-[13px] text-bs-ink-2">{subtitle}</p>
      </div>

      <div className={cn(panel, 'grid gap-6')}>
        <div className="grid gap-6 md:grid-cols-[minmax(220px,0.62fr)_1.6fr] md:gap-8">
          <div className="grid content-center justify-items-center gap-1 rounded-2xl bg-[linear-gradient(160deg,#f5f2ff,#fbf3fb_60%,#f3f5ff)] px-4 py-6 text-center ring-1 ring-[#ece6fb]">
            <div
              className="relative"
              data-tip={intel.score === null ? undefined : `${t.charts.scoreAvg}\n${intel.score} / 100\n${format((locale === 'fr' ? intel.calls < 2 : intel.calls === 1) ? t.charts.scoredCalls.one : t.charts.scoredCalls.other, { n: intel.calls })}`}
            >
              {intel.score !== null && <ScoreRing score={intel.score} color={grade.ring} />}
              <p className="absolute inset-0 grid place-items-center text-[26px] font-bold text-bs-ink tabular-nums">
                <span>
                  {intel.score ?? t.dashboard.none}
                  <span className="text-[15px] font-semibold text-bs-ink-2">/100</span>
                </span>
              </p>
            </div>
            {intel.score !== null && (
              <p className="mt-1 text-[17px] font-bold" style={{ color: grade.text }}>
                {d.grades[grade.key]}
              </p>
            )}
            <p className="text-[13px] text-bs-ink-2">{format(intel.calls === 1 ? d.analyzedOnOne : d.analyzedOn, { n: intel.calls, date: since })}</p>
            {delta !== null && (
              <p className={cn('text-[12.5px] font-semibold tabular-nums', delta >= 0 ? 'text-[#12855a]' : 'text-[#c8304f]')}>{format(d.vsPrevious, { delta: signed(delta) })}</p>
            )}
          </div>

          <div className="min-w-0">
            <h3 className="text-[19px] font-semibold text-bs-ink">{d.summaryTitle}</h3>
            <ul className="mt-4 grid gap-4 text-[14px] leading-snug">
              {intel.weakest && (
                <li className="grid grid-cols-[auto_1fr] gap-3" data-intel-ligne="point-faible">
                  <span className="bs-chip" data-tone="pink">
                    <Target className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-bs-ink">
                      {format(intel.scope === 'week' ? d.weakest : d.weakestRecent, { skill: t.enums.skill[intel.weakest.skill] })}
                    </span>
                    <span className="text-[13px] text-bs-ink-2">{format(d.weakestDetail, { score: intel.weakest.value, cost: dec(intel.weakest.cost) })}</span>
                  </span>
                </li>
              )}
              {intel.losing && (
                <li className="grid grid-cols-[auto_1fr] gap-3" data-intel-ligne="objections">
                  <span className="bs-chip" data-tone="orange">
                    <MessageSquareWarning className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-bs-ink">{format(d.losing, { kind: kind(intel.losing.kind) })}</span>
                    <span className="text-[13px] text-bs-ink-2">
                      {format(d.losingDetail, { missed: missed(intel.losing), raised: intel.losing.raised })}
                      {intel.losing.gap !== null && intel.losing.gap > 0 && ` ${format(d.losingGap, { gap: intel.losing.gap })}`}
                    </span>
                  </span>
                </li>
              )}
              {ex && (
                <li className="grid grid-cols-[auto_1fr] gap-3" data-intel-ligne="exercice">
                  <span className="bs-chip" data-tone="violet">
                    <Dumbbell className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-medium text-bs-ink">
                      {format(d.exercise, { personality: lower(t.enums.personality[ex.personality]), level: ex.level })}
                    </span>
                    <span className="text-[13px] text-bs-ink-2">
                      {ex.reason === 'objection' && intel.losing
                        ? format(d.exerciseObjection, { title: ex.title, kind: kind(intel.losing.kind) })
                        : format(d.exerciseSkill, { title: ex.title, skill: intel.weakest ? lower(t.enums.skill[intel.weakest.skill]) : '' })}
                    </span>
                  </span>
                </li>
              )}
            </ul>
            {ex && (
              <Link href={`/scenarios/${ex.scenarioId}/call`} className="bs-btn bs-btn-primary mt-5">
                <Play className="size-4 fill-current" aria-hidden="true" /> {d.launch}
              </Link>
            )}
            {intel.latest && (
              <p className="mt-5 text-[13.5px] leading-relaxed text-bs-ink-2">
                <Link href={`/simulations/${intel.latest.simulationId}`} className="font-semibold text-bs-ink hover:text-bs-blue">
                  {d.latestSummary} · {intel.latest.title}
                </Link>
                {' : '}
                {intel.latest.summary}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_1.03fr]">
          <div className="rounded-2xl bg-bs-soft p-4 ring-1 ring-bs-line sm:p-5">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold text-bs-ink">
              <TrendingUp className="size-[18px] text-bs-green" aria-hidden="true" /> {d.strengthsTitle}
            </h3>
            {intel.strongest.length === 0 ? (
              <p className="mt-2.5 text-[13.5px] text-bs-ink-2">{d.noStrength}</p>
            ) : (
              <ul className="mt-2.5 grid gap-2 text-[14px] text-bs-ink">
                {intel.strongest.map((s) => (
                  <li key={s.skill} className="flex gap-2.5">
                    <Dot tone="green" />
                    {format(d.strengthSkill, { skill: t.enums.skill[s.skill], score: s.value, calls: s.n === 1 ? d.callsOne : format(d.calls, { n: s.n }) })}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-2xl bg-bs-soft p-4 ring-1 ring-bs-line sm:p-5">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold text-bs-ink">
              <CircleAlert className="size-[18px] text-[#e5484d]" aria-hidden="true" /> {d.gapsTitle}
            </h3>
            {!intel.weakest && !intel.losing ? (
              <p className="mt-2.5 text-[13.5px] text-bs-ink-2">{d.noGap}</p>
            ) : (
              <ul className="mt-2.5 grid gap-2 text-[14px] text-bs-ink">
                {intel.skills
                  .filter((s) => s.cost > 0)
                  .slice(0, intel.losing ? 2 : 3)
                  .map((s) => (
                    <li key={s.skill} className="flex gap-2.5">
                      <Dot tone="red" />
                      {format(d.gapSkill, { skill: t.enums.skill[s.skill], score: s.value, cost: dec(s.cost) })}
                    </li>
                  ))}
                {intel.losing && (
                  <li className="flex gap-2.5">
                    <Dot tone="red" />
                    {format(d.gapObjection, { kind: kind(intel.losing.kind), missed: missed(intel.losing), raised: intel.losing.raised })}
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className={panel}>
        <IntelTabs
          label={d.title}
          tabs={[
            { key: 'plan', label: d.tabs.plan, panel: plan },
            { key: 'forces', label: d.tabs.forces, panel: forces },
            { key: 'improve', label: d.tabs.improve, panel: improve },
            { key: 'scores', label: d.tabs.scores, panel: scores },
            { key: 'objections', label: d.tabs.objections, panel: objections },
          ]}
        />
      </div>
    </section>
  );
}
