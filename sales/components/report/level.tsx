import { Award, Crown, Sprout, TrendingUp, type LucideIcon } from 'lucide-react';
import { LEVEL_COLORS, LEVEL_MIN, LEVEL_TONE, LEVELS, levelMax, levelOf, levelProgress, type Level } from '@/lib/analysis/levels';
import { format, type Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';

export const LEVEL_ICONS: Record<Level, LucideIcon> = { beginner: Sprout, intermediate: TrendingUp, expert: Award, pro: Crown };

// Dégradé de chaque niveau pour les pastilles pleines (marque Blackstart : orange, bleu, violet, rose).
const LEVEL_GRADIENT: Record<Level, string> = {
  beginner: 'linear-gradient(135deg,#f6a06f,#e9733b)',
  intermediate: 'linear-gradient(135deg,#4f6ef7,#3457f5)',
  expert: 'linear-gradient(135deg,#5b3df0,#7138e8)',
  pro: 'linear-gradient(135deg,#3457f5,#7138e8 55%,#d64dbb)',
};

// Étiquette de niveau (Débutant, Intermédiaire, Expert, Pro) pour un score : tableaux, listes, rapport.
export function LevelBadge({ score, labels, size = 'sm', className }: { score: number; labels: Record<Level, string>; size?: 'sm' | 'md'; className?: string }) {
  const level = levelOf(score);
  const Icon = LEVEL_ICONS[level];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap',
        size === 'md' ? 'px-2.5 py-1 text-[12.5px]' : 'px-2 py-0.5 text-[11.5px]',
        LEVEL_TONE[level],
        className,
      )}
      data-level={level}
    >
      <Icon className={size === 'md' ? 'size-3.5' : 'size-3'} aria-hidden="true" />
      {labels[level]}
    </span>
  );
}

// Carte « Niveau atteint » du rapport : le niveau de l'appel, ce qui manque pour le suivant, et l'échelle des
// quatre niveaux avec la position du score. Rendu fixe : aucune animation en boucle.
export function LevelLadder({ score, focus, r }: { score: number; focus: string[]; r: Dictionary['report'] }) {
  const p = levelProgress(score);
  const Icon = LEVEL_ICONS[p.level];
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const nextText =
    p.next === null ? r.levelTop : format(p.pointsToNext === 1 ? r.levelNextOne : r.levelNext, { n: p.pointsToNext ?? 0, level: r.levels[p.next] });
  const howText = p.next === null ? r.levelKeep : focus.length ? format(r.levelHow, { skills: focus.join(', ') }) : null;

  return (
    <section aria-labelledby="level-title" className="bs-panel relative overflow-hidden rounded-2xl p-5 sm:p-6" data-testid="level-ladder" data-level={p.level}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-[0.16] blur-3xl"
        style={{ background: LEVEL_COLORS[p.level] }}
      />
      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] lg:items-center">
        <div className="flex items-start gap-4">
          <span
            className="grid size-16 shrink-0 place-items-center rounded-2xl text-white shadow-[0_14px_28px_-12px_rgb(52_87_245/0.55)] ring-4 ring-white"
            style={{ background: LEVEL_GRADIENT[p.level] }}
          >
            <Icon className="size-8" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="level-title" className="text-[13px] font-semibold tracking-[0.02em] text-bs-ink-2 uppercase">
              {r.levelReached}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="text-[30px] leading-tight font-bold tracking-[-0.025em] text-bs-ink">{r.levels[p.level]}</span>
              <span className="text-[13px] font-medium text-bs-ink-2">{format(r.levelOf, { rank: p.rank })}</span>
            </p>
            <p className="mt-1 text-[13.5px] leading-snug text-bs-ink">{r.levelText[p.level]}</p>
            <p className="mt-2 text-[13.5px] leading-snug font-semibold" style={{ color: p.next ? '#17172b' : '#a3268a' }}>
              {nextText}
            </p>
            {howText && <p className="mt-1 text-[13px] leading-snug text-bs-ink-2">{howText}</p>}
          </div>
        </div>

        <div className="min-w-0">
          <p className="sr-only">{r.levelScale}</p>
          {/* Barre continue de 0 à 100 : chaque tronçon a la largeur de son niveau, rempli jusqu'au score. */}
          <div className="relative pt-9">
            <div
              className="absolute top-0 -translate-x-1/2"
              style={{ left: `${Math.min(96, Math.max(4, s))}%` }}
              aria-hidden="true"
            >
              <span className="relative block rounded-lg bg-bs-ink px-2 py-1 text-[12px] font-bold text-white tabular-nums shadow-md">
                {s}
                <span className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-bs-ink" />
              </span>
            </div>
            <div className="flex h-3 gap-1">
              {LEVELS.map((level) => {
                const min = LEVEL_MIN[level];
                const max = levelMax(level);
                const width = max - min + 1;
                const fill = s >= max ? 100 : s < min ? 0 : ((s - min + 1) / width) * 100;
                return (
                  <div key={level} className="relative h-full overflow-hidden rounded-full bg-[#ececf4]" style={{ flexGrow: width, flexBasis: 0 }}>
                    <div className="h-full rounded-full" style={{ width: `${fill}%`, background: LEVEL_GRADIENT[level] }} />
                  </div>
                );
              })}
            </div>
          </div>
          <ol className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {LEVELS.map((level, i) => {
              const StepIcon = LEVEL_ICONS[level];
              const reached = i < p.rank;
              const current = level === p.level;
              return (
                <li
                  key={level}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-colors',
                    current ? 'border-transparent bg-white shadow-[0_10px_24px_-14px_rgb(23_23_43/0.45)] ring-2' : reached ? 'border-[#ececf3] bg-white' : 'border-dashed border-[#dcdce8] bg-[#fafafd]',
                  )}
                  style={current ? ({ ['--tw-ring-color' as string]: LEVEL_COLORS[level] } as React.CSSProperties) : undefined}
                >
                  <span
                    className={cn('grid size-8 shrink-0 place-items-center rounded-lg', reached ? 'text-white' : 'bg-[#ececf4] text-bs-ink-2')}
                    style={reached ? { background: LEVEL_GRADIENT[level] } : undefined}
                  >
                    <StepIcon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className={cn('block text-[12.5px] leading-tight font-semibold break-words sm:text-[13px]', reached ? 'text-bs-ink' : 'text-bs-ink-2')}>{r.levels[level]}</span>
                    <span className="block text-[11.5px] text-bs-ink-2 tabular-nums">{format(r.levelPoints, { min: LEVEL_MIN[level], max: levelMax(level) })}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
