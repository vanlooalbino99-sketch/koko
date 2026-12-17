'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  ArrowUp,
  AudioLines,
  Calendar,
  ChartLine,
  Clock,
  Crown,
  Gauge,
  History,
  LayoutDashboard,
  Lightbulb,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { areaPath, project, smoothPath } from './chart-math';
import { BsMark } from './mark';

// Aperçu du tableau de bord sur l'accueil : données d'exemple (dites comme telles), mais un vrai comportement
// de produit : choix de la période, info-bulle au survol ou au clavier sur la courbe.

type Preview = Dictionary['landing']['preview'];
export type ChartPeriod = { points: { label: string; value: number; prev: number }[] };

const NAV_ICONS: LucideIcon[] = [LayoutDashboard, AudioLines, Sparkles, ChartLine, History, Users, Settings];
const KPI_ICONS: LucideIcon[] = [AudioLines, Target, Gauge, Clock];
const KPI_TONES = ['violet', 'green', 'blue', 'orange'] as const;
const TONE_HEX: Record<(typeof KPI_TONES)[number], string> = { violet: '#7138e8', green: '#16a36a', blue: '#3457f5', orange: '#f28a55' };
const SKILL_COLORS = ['#7138e8', '#3457f5', '#16a36a', '#f28a55'];
const LEVEL_TONES = ['violet', 'blue', 'pink', 'violet'] as const;
const INSIGHT_ICONS: LucideIcon[] = [Target, TrendingUp, Lightbulb];
const INSIGHT_TONES = ['pink', 'green', 'orange'] as const;

export function DashboardPreview({ p, periods, sparks }: { p: Preview; periods: ChartPeriod[]; sparks: number[][] }) {
  return (
    <div className="bs-preview grid lg:grid-cols-[208px_minmax(0,1fr)]">
      <aside className="hidden flex-col border-r border-bs-line px-4 py-6 lg:flex">
        <span className="flex items-center gap-2 px-2">
          <BsMark className="size-6" />
          <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-bs-ink">BlackStart</span>
        </span>
        <ul className="mt-7 grid gap-1">
          {p.nav.map((label, i) => {
            const Icon = NAV_ICONS[i] ?? LayoutDashboard;
            const active = i === 0;
            return (
              <li
                key={label}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium',
                  active ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'text-bs-ink-2',
                )}
              >
                <Icon className="size-[17px]" aria-hidden="true" />
                {label}
              </li>
            );
          })}
        </ul>
        <div className="mt-auto rounded-2xl bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)] p-4 ring-1 ring-[#e7e3fb]">
          <span className="bs-chip" data-tone="violet">
            <Crown className="size-4" aria-hidden="true" />
          </span>
          <p className="mt-3 text-[13px] font-semibold text-bs-ink">{p.upgradeTitle}</p>
          <p className="mt-1 text-[12px] leading-snug text-bs-ink-2">{p.upgradeText}</p>
        </div>
      </aside>

      <div className="min-w-0 p-4 sm:p-6 lg:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-display text-[19px] font-bold tracking-[-0.01em] text-bs-ink sm:text-[21px]">{p.welcome}</p>
            <p className="mt-1 text-[13px] text-bs-ink-2">{p.welcomeSub}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full bg-bs-soft px-2.5 py-1 text-[11.5px] font-medium text-bs-ink-3 ring-1 ring-bs-line sm:inline">{p.sample}</span>
            <span className="flex h-9 items-center gap-2 rounded-xl border border-bs-line bg-white px-3 text-[12.5px] font-medium text-bs-ink">
              {p.range}
              <Calendar className="size-3.5 text-bs-ink-2" aria-hidden="true" />
            </span>
          </div>
        </div>

        <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {p.kpis.map((kpi, i) => {
            const Icon = KPI_ICONS[i] ?? Target;
            const tone = KPI_TONES[i] ?? 'violet';
            return (
              <li key={kpi.label} className="bs-panel bs-card-hover p-3.5 sm:p-4">
                <span className="flex items-start justify-between gap-2">
                  <span className="text-[12px] leading-tight font-medium text-bs-ink-2 sm:text-[12.5px]">{kpi.label}</span>
                  <span className="bs-chip" data-tone={tone}>
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                </span>
                <span className="mt-1 block text-[21px] font-bold tracking-[-0.02em] text-bs-ink tabular-nums sm:text-[24px]">{kpi.value}</span>
                <span className="mt-1 block text-[11.5px] leading-snug">
                  <span className="flex items-center gap-0.5 font-semibold text-bs-green">
                    <ArrowUp className="size-3" aria-hidden="true" />
                    {kpi.delta}
                  </span>
                  <span className="block truncate text-bs-ink-3">{p.vsLast}</span>
                </span>
                <Sparkline values={sparks[i] ?? []} color={TONE_HEX[tone]} />
              </li>
            );
          })}
        </ul>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <PerformanceChart p={p} periods={periods} />
          <SkillsPanel p={p} />
        </div>

        <div className="mt-4 hidden gap-4 md:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <RecentSimulations p={p} />
          <Insights p={p} />
        </div>
      </div>
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const id = useId();
  if (values.length < 2) return null;
  const min = Math.min(...values) - 2;
  const max = Math.max(...values) + 2;
  const pts = project(values, { left: 2, right: 158, top: 6, bottom: 40 }, min, max);
  return (
    <svg viewBox="0 0 160 44" className="mt-2 h-11 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.22" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath(pts, 44)} fill={`url(#${id})`} className="bs-fade-once" />
      <path d={smoothPath(pts)} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="bs-fade-once" />
    </svg>
  );
}

const CHART_H = 220;
const Y_MIN = 50;
const Y_MAX = 100;
const Y_TICKS = [60, 70, 80, 90, 100];

// Largeur réelle du conteneur : le SVG est dessiné à l'échelle 1, textes et traits gardent leur taille.
function useWidth(initial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      if (w > 0) setWidth(w);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function PerformanceChart({ p, periods }: { p: Preview; periods: ChartPeriod[] }) {
  const gradId = useId();
  const [wrapRef, width] = useWidth(470);
  const CHART = { w: width, h: CHART_H, left: 30, right: width - 6, top: 12, bottom: CHART_H - 26 };
  const [period, setPeriod] = useState(0);
  const data = periods[period]?.points ?? [];
  const pinned = Math.max(0, Math.round((data.length - 1) * 0.62));
  const [hover, setHover] = useState<number | null>(null);
  const active = Math.min(hover ?? pinned, Math.max(0, data.length - 1));
  const pts = project(
    data.map((d) => d.value),
    CHART,
    Y_MIN,
    Y_MAX,
  );
  const prev = project(
    data.map((d) => d.prev),
    CHART,
    Y_MIN,
    Y_MAX,
  );
  const point = pts[active];
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(3, Math.floor(width / 80))));

  function onMove(e: PointerEvent<SVGRectElement>) {
    // La zone de survol couvre exactement l'axe des x : la fraction parcourue donne le point le plus proche.
    const box = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - box.left) / Math.max(1, box.width);
    setHover(Math.max(0, Math.min(data.length - 1, Math.round(frac * (data.length - 1)))));
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight') setHover(Math.min(data.length - 1, active + 1));
    else if (e.key === 'ArrowLeft') setHover(Math.max(0, active - 1));
    else return;
    e.preventDefault();
  }

  return (
    <section className="bs-panel min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[14px] font-semibold text-bs-ink">{p.chartTitle}</h3>
        <div className="flex items-center gap-4">
          <span className="hidden items-center gap-3 text-[11.5px] text-bs-ink-2 sm:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-[3px] w-3.5 rounded-full bg-bs-violet" />
              {p.chartLegend[0]}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0 w-3.5 border-t-2 border-dashed border-[#c9c9d8]" />
              {p.chartLegend[1]}
            </span>
          </span>
          <div role="group" aria-label={p.periodLabel} className="flex rounded-lg bg-bs-soft p-0.5 ring-1 ring-bs-line">
            {p.periods.map((label, i) => (
              <button
                key={label}
                type="button"
                aria-pressed={i === period}
                onClick={() => {
                  setPeriod(i);
                  setHover(null);
                }}
                className={cn(
                  'h-7 rounded-md px-2.5 text-[11.5px] font-semibold transition-colors',
                  i === period ? 'bg-white text-bs-ink shadow-[0_1px_2px_rgb(23_23_43/0.1)]' : 'text-bs-ink-2 hover:text-bs-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        ref={wrapRef}
        className="relative mt-3 rounded-lg outline-none"
        tabIndex={0}
        role="group"
        aria-label={`${p.chartTitle}. ${data[active]?.label ?? ''} : ${p.tooltipScore} ${data[active]?.value ?? ''}`}
        onKeyDown={onKey}
      >
        <svg viewBox={`0 0 ${CHART.w} ${CHART.h}`} width={CHART.w} height={CHART.h} className="block w-full" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7138e8" stopOpacity="0.2" />
              <stop offset="1" stopColor="#7138e8" stopOpacity="0" />
            </linearGradient>
          </defs>
          {Y_TICKS.map((tick) => {
            const y = CHART.bottom - ((tick - Y_MIN) / (Y_MAX - Y_MIN)) * (CHART.bottom - CHART.top);
            return (
              <g key={tick}>
                <line x1={CHART.left} x2={CHART.right} y1={y} y2={y} stroke="#ececf3" strokeDasharray="3 4" />
                <text x={CHART.left - 8} y={y + 4} textAnchor="end" className="fill-bs-ink-3 text-[11px]">
                  {tick}
                </text>
              </g>
            );
          })}
          {data.map((d, i) =>
            i % labelEvery === 0 || i === data.length - 1 ? (
              <text key={d.label} x={pts[i]?.x} y={CHART.h - 6} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'} className="fill-bs-ink-3 text-[11px]">
                {d.label}
              </text>
            ) : null,
          )}
          <path d={smoothPath(prev)} fill="none" stroke="#c9c9d8" strokeWidth="1.6" strokeDasharray="5 5" />
          <path key={`a${period}`} d={areaPath(pts, CHART.bottom)} fill={`url(#${gradId})`} className="bs-fade-once" />
          <path
            key={`l${period}`}
            d={smoothPath(pts)}
            fill="none"
            stroke="#7138e8"
            strokeWidth="2.6"
            strokeLinecap="round"
            pathLength={1}
            className="bs-draw-once"
          />
          {point && (
            <>
              <line x1={point.x} x2={point.x} y1={CHART.top} y2={CHART.bottom} stroke="#7138e8" strokeOpacity="0.35" strokeDasharray="3 4" />
              <circle cx={point.x} cy={point.y} r="6.5" fill="#fff" stroke="#7138e8" strokeWidth="2.6" />
            </>
          )}
          <rect
            x={CHART.left}
            y={0}
            width={CHART.right - CHART.left}
            height={CHART.bottom}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {point && data[active] && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-xl border border-bs-line bg-white px-3 py-2 shadow-[0_12px_28px_-12px_rgb(23_23_43/0.3)]"
            style={{
              left: `${Math.min(88, Math.max(12, (point.x / CHART.w) * 100))}%`,
              top: `calc(${(point.y / CHART.h) * 100}% - 12px)`,
            }}
          >
            <span className="block text-[11px] whitespace-nowrap text-bs-ink-3">{data[active].label}</span>
            <span className="block text-[14px] font-bold whitespace-nowrap text-bs-ink tabular-nums">
              {p.tooltipScore} {data[active].value}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

function SkillsPanel({ p }: { p: Preview }) {
  const overall = Math.round(p.skills.reduce((sum, s) => sum + s.value, 0) / Math.max(1, p.skills.length));
  const radii = [63, 52, 41, 30];
  return (
    <section className="bs-panel min-w-0 p-4 sm:p-5">
      <h3 className="text-[14px] font-semibold text-bs-ink">{p.skillsTitle}</h3>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-4 lg:flex-col lg:items-stretch xl:flex-row xl:items-center">
        <div className="relative mx-auto size-[140px] shrink-0">
          <svg viewBox="0 0 140 140" className="size-full -rotate-90" aria-hidden="true">
            {p.skills.map((s, i) => {
              const r = radii[i] ?? 20;
              const c = 2 * Math.PI * r;
              return (
                <g key={s.label}>
                  <circle cx="70" cy="70" r={r} fill="none" stroke="#f0f0f6" strokeWidth="7" />
                  <circle
                    cx="70"
                    cy="70"
                    r={r}
                    fill="none"
                    stroke={SKILL_COLORS[i]}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={`${(c * s.value) / 100} ${c}`}
                  />
                </g>
              );
            })}
          </svg>
          <span className="absolute inset-0 grid place-items-center text-center">
            <span>
              <span className="block text-[20px] leading-none font-bold text-bs-ink tabular-nums">{overall}</span>
              <span className="mt-0.5 block text-[10.5px] font-medium text-bs-ink-3">{p.overall}</span>
            </span>
          </span>
        </div>
        <ul className="grid min-w-[150px] flex-1 gap-2.5">
          {p.skills.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2 text-[12.5px]">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: SKILL_COLORS[i] }} />
              <span className="flex-1 text-bs-ink-2">{s.label}</span>
              <span className="font-semibold text-bs-ink tabular-nums">{s.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function RecentSimulations({ p }: { p: Preview }) {
  return (
    <section className="bs-panel min-w-0 p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold text-bs-ink">{p.recentTitle}</h3>
        <span className="text-[12px] font-semibold text-bs-blue">{p.recentSeeAll}</span>
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_64px_64px] gap-x-3 border-b border-bs-line pb-2 text-[11px] font-medium text-bs-ink-3">
        {p.recentCols.map((col, i) => (
          <span key={col} className={cn(i >= 2 && 'text-right')}>
            {col}
          </span>
        ))}
      </div>
      <ul>
        {p.recent.map((row, i) => (
          <li key={row.name} className="grid grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_64px_64px] items-center gap-x-3 border-b border-bs-line/70 py-2.5 last:border-b-0">
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                style={{ background: ['linear-gradient(135deg,#7138e8,#d64dbb)', 'linear-gradient(135deg,#3457f5,#7138e8)', 'linear-gradient(135deg,#f28a55,#d64dbb)', 'linear-gradient(135deg,#16a36a,#3457f5)'][i % 4] }}
                aria-hidden="true"
              >
                {row.name
                  .split(' ')
                  .map((w) => w[0])
                  .join('')}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold text-bs-ink">{row.name}</span>
                <span className="block truncate text-[11.5px] text-bs-ink-2">{row.role}</span>
              </span>
            </span>
            <span>
              <span
                data-tone={LEVEL_TONES[i % 4]}
                className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ color: 'var(--tone)', background: 'color-mix(in srgb, var(--tone) 11%, white)' }}
              >
                {row.level}
              </span>
            </span>
            <span className="text-right">
              <span className="text-[13px] font-bold text-bs-ink tabular-nums">{row.score}</span>
              <span className="ml-auto mt-1 block h-1 w-12 rounded-full bg-[#f0f0f6]">
                <span className="block h-full rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" style={{ width: `${row.score}%` }} />
              </span>
            </span>
            <span className="text-right text-[12px] text-bs-ink-2">{row.date}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Insights({ p }: { p: Preview }) {
  return (
    <section className="bs-panel min-w-0 p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-[14px] font-semibold text-bs-ink">
        <Sparkles className="size-4 text-bs-violet" aria-hidden="true" />
        {p.insightsTitle}
      </h3>
      <ul className="mt-3 grid gap-2.5">
        {p.insights.map((item, i) => {
          const Icon = INSIGHT_ICONS[i] ?? Lightbulb;
          const tone = INSIGHT_TONES[i] ?? 'violet';
          return (
            <li key={item.text} className="flex gap-3 rounded-xl bg-bs-soft p-3 ring-1 ring-bs-line/70">
              <span className="bs-chip" data-tone={tone}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span data-tone={tone} className="text-[11px] font-bold tracking-wide uppercase" style={{ color: 'var(--tone)' }}>
                  {item.tag}
                </span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-bs-ink">{item.text}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
