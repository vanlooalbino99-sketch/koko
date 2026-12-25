import { Check, Lock } from "lucide-react";
import { LevelImage } from "@/components/niveaux/level-image";
import { BlackStartProgressBar } from "@/components/niveaux/progress-bar";
import {
  CAREER_AVERAGE,
  CAREER_XP,
  levelState,
  type Career,
} from "@/lib/analysis/career";
import { LEVEL_GRADIENT, LEVELS } from "@/lib/analysis/levels";
import { format, formatDate, type Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/domain";
import { cn } from "@/lib/utils";

// Frise des quatre niveaux : horizontale sur ordinateur, verticale sur téléphone. Chaque étape montre son image (même
// taille pour toutes), son nom, son état (franchi, actuel, prochain, verrouillé), sa condition et l'avancement.
export function BlackStartLevelTimeline({
  career,
  t,
  locale,
  className,
}: {
  career: Career;
  t: Dictionary;
  locale: Locale;
  className?: string;
}) {
  const c = t.career;
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const n = (v: number) => new Intl.NumberFormat(tag).format(v);
  // Remplissage du trait qui relie les étapes : jusqu'à l'étape actuelle, plus l'avancement vers la suivante.
  const fill = career.next
    ? ((career.rank - 1 + career.progress / 100) / (LEVELS.length - 1)) * 100
    : 100;

  return (
    <section
      aria-labelledby="niveaux-frise"
      className={cn("bs-panel bs-enter min-w-0 p-5 sm:p-6", className)}
      data-testid="level-timeline"
    >
      <h3
        id="niveaux-frise"
        className="font-display text-[18px] leading-tight font-bold tracking-[-0.025em] text-bs-ink"
      >
        {c.timelineTitle}
      </h3>
      <div className="relative mt-5">
        <span
          aria-hidden="true"
          className="bs-frise-trait"
          style={{ ["--f" as string]: `${fill}%` }}
        >
          <span />
        </span>
        <ol className="relative grid gap-3 md:grid-cols-4 md:gap-3">
          {LEVELS.map((level) => {
            const state = levelState(level, career);
            const reached = career.reached[level];
            const [a, b] = LEVEL_GRADIENT[level];
            return (
              <li
                key={level}
                aria-current={state === "current" ? "step" : undefined}
                data-level={level}
                data-state={state}
                className={cn(
                  "bs-frise-etape relative flex min-w-0 gap-4 rounded-2xl p-3 md:flex-col md:items-center md:p-4 md:text-center",
                  `is-${state}`,
                )}
                style={{ ["--a" as string]: a, ["--b" as string]: b }}
              >
                <span className="relative shrink-0">
                  <LevelImage
                    level={level}
                    size={72}
                    className={cn(state === "locked" && "bs-niveau-verrou")}
                  />
                  {state === "completed" && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 -bottom-0.5 grid size-5 place-items-center rounded-full bg-[#12855a] text-white ring-2 ring-white"
                    >
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                  {state === "locked" && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 -bottom-0.5 grid size-5 place-items-center rounded-full bg-[#4a4a5e] text-white ring-2 ring-white"
                    >
                      <Lock className="size-2.5" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="grid min-w-0 flex-1 content-start gap-1 md:justify-items-center">
                  <span className="bs-frise-etat inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px] font-semibold">
                    {c.states[state]}
                  </span>
                  <span className="font-display text-[16.5px] leading-tight font-bold tracking-[-0.02em] text-bs-ink">
                    {c.names[level]}
                  </span>
                  <span className="text-[12.5px] leading-snug text-bs-ink-2">
                    {level === "beginner"
                      ? c.unlockStart
                      : format(c.unlock, {
                          xp: n(CAREER_XP[level]),
                          avg: CAREER_AVERAGE[level],
                        })}
                  </span>
                  {reached && (
                    <span className="text-[12px] text-bs-ink-2 tabular-nums">
                      {format(c.reachedOn, {
                        date: formatDate(reached.at, locale),
                      })}
                    </span>
                  )}
                  {state === "available" && (
                    <span className="mt-1 grid w-full gap-1">
                      <BlackStartProgressBar
                        value={career.progress}
                        level={level}
                        size="sm"
                        label={format(c.progressTo, { level: c.names[level] })}
                      />
                      <span className="text-[12px] font-medium text-bs-ink tabular-nums">
                        {career.xpToNext
                          ? format(c.remaining, { n: n(career.xpToNext) })
                          : c.xpDone}
                      </span>
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
