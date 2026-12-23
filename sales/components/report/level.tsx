import { LEVEL_COLORS, LEVEL_GRADIENT, LEVEL_MIN, LEVELS, levelMax, levelOf, levelProgress, type Level } from '@/lib/analysis/levels';
import { format, type Dictionary } from '@/lib/i18n';
import { BlackStartLevelBadge } from '@/components/niveaux/level-badge';
import { LevelImage } from '@/components/niveaux/level-image';
import { cn } from '@/lib/utils';

// Étiquette de niveau (Débutant, Intermédiaire, Expert, Pro) pour un score : tableaux, listes, rapport.
export function LevelBadge({ score, labels, size = 'sm', className }: { score: number; labels: Record<Level, string>; size?: 'sm' | 'md'; className?: string }) {
  const level = levelOf(score);
  return <BlackStartLevelBadge variant="pill" level={level} name={labels[level]} size={size} className={className} />;
}

// Niveau atteint : son image officielle en grand, ce qui manque pour le suivant, et l'échelle de 0 à 100 où la bille
// marque le score. Rendu fixe : aucune animation en boucle.
export function LevelLadder({ score, focus, r }: { score: number; focus: string[]; r: Dictionary['report'] }) {
  const p = levelProgress(score);
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const nextText =
    p.next === null ? r.levelTop : format(p.pointsToNext === 1 ? r.levelNextOne : r.levelNext, { n: p.pointsToNext ?? 0, level: r.levels[p.next] });
  const howText = p.next === null ? r.levelKeep : focus.length ? format(r.levelHow, { skills: focus.join(', ') }) : null;

  return (
    <section aria-labelledby="level-title" className="relative grid min-w-0 content-center gap-7" data-testid="level-ladder" data-level={p.level}>
      <div className="flex items-center justify-between gap-6">
        <div className="min-w-0">
          <h2 id="level-title" className="text-[15px] font-semibold text-bs-ink">
            {r.levelReached}
          </h2>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="font-display text-[clamp(40px,5vw,68px)] leading-[0.95] font-bold tracking-[-0.05em] text-bs-ink">{r.levels[p.level]}</span>
            <span className="text-[14px] font-medium text-bs-ink-2">{format(r.levelOf, { rank: p.rank })}</span>
          </p>
          <p className="mt-3 max-w-[46ch] text-[15px] leading-snug text-bs-ink">{r.levelText[p.level]}</p>
          <p className="mt-2 text-[15px] leading-snug font-semibold" style={{ color: p.next ? '#17172b' : '#7d5508' }}>
            {nextText}
          </p>
          {howText && <p className="mt-1 max-w-[52ch] text-[14px] leading-snug text-bs-ink-2">{howText}</p>}
        </div>
        <LevelImage level={p.level} size={168} eager className="-my-4 hidden max-w-[22vw] sm:block" />
      </div>

      <div className="min-w-0">
        <p className="sr-only">{r.levelScale}</p>
        {/* Échelle de 0 à 100 : chaque tronçon a la largeur de son niveau, rempli jusqu'au score. */}
        <div className="relative pt-1.5 pb-1.5">
          <div className="flex gap-1.5">
            {LEVELS.map((level) => {
              const min = LEVEL_MIN[level];
              const max = levelMax(level);
              const width = max - min + 1;
              const fill = s >= max ? 100 : s < min ? 0 : ((s - min + 1) / width) * 100;
              const [a, b] = LEVEL_GRADIENT[level];
              return (
                <span
                  key={level}
                  aria-hidden="true"
                  className="bs-tube bs-tube-large"
                  style={{ flexGrow: width, flexBasis: 0, ['--v' as string]: `${fill}%`, ['--a' as string]: a, ['--b' as string]: b }}
                >
                  {fill > 0 && <span />}
                </span>
              );
            })}
          </div>
          <span
            aria-hidden="true"
            className="bs-bille absolute top-1/2 size-[30px] -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${Math.min(98.5, Math.max(1.5, s))}%`, ['--b' as string]: LEVEL_COLORS[p.level] }}
          />
        </div>
        <ol className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {LEVELS.map((level, i) => {
            const reached = i < p.rank;
            const current = level === p.level;
            return (
              <li key={level} aria-current={current ? 'step' : undefined} className="flex min-w-0 items-center gap-2">
                <LevelImage level={level} size={40} className={cn(!reached && 'bs-niveau-verrou')} />
                <span className="min-w-0">
                  <span className={cn('block text-[14px] leading-tight break-words text-bs-ink', current ? 'font-bold' : 'font-medium')}>{r.levels[level]}</span>
                  <span className="block text-[12px] text-bs-ink-2 tabular-nums">{format(r.levelPoints, { min: LEVEL_MIN[level], max: levelMax(level) })}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
