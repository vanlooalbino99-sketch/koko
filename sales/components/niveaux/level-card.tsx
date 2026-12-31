import {
  Check,
  Flag,
  Flame,
  Gem,
  Lock,
  Medal,
  Repeat,
  Target,
  type LucideIcon,
} from "lucide-react";
import { LevelHalo } from "@/components/niveaux/level-badge";
import { LevelImage } from "@/components/niveaux/level-image";
import { BlackStartProgressBar } from "@/components/niveaux/progress-bar";
import { initials } from "@/components/shell/account-menu";
import {
  ACHIEVEMENTS,
  CAREER_AVERAGE,
  CAREER_XP,
  RECENT_CALLS,
  type Achievement,
  type Career,
} from "@/lib/analysis/career";
import { LEVEL_GRADIENT, LEVEL_TONE } from "@/lib/analysis/levels";
import { format, formatDate, type Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/domain";
import { cn } from "@/lib/utils";

const ACHIEVEMENT_ICONS: Record<Achievement, LucideIcon> = {
  firstCall: Flag,
  tenCalls: Repeat,
  score70: Target,
  score85: Gem,
  streak70: Flame,
  fiftyCalls: Medal,
};

// Carte de progression d'un commercial : avatar, niveau actuel (image en point focal), XP, avancement vers le
// niveau suivant, ce qui manque encore, aperçu du niveau suivant et succès. Tout vient de getCareer (appels notés).
export function BlackStartLevelCard({
  career,
  name,
  t,
  locale,
  className,
  id,
  achievements = true,
}: {
  career: Career;
  // Succès dans la carte (profil) ; le tableau de bord les montre dans leur propre carte.
  achievements?: boolean;
  name: string;
  t: Dictionary;
  locale: Locale;
  className?: string;
  id?: string;
}) {
  const c = t.career;
  const tag = locale === "fr" ? "fr-FR" : "en-GB";
  const n = (v: number) => new Intl.NumberFormat(tag).format(v);
  const [a, b] = LEVEL_GRADIENT[career.level];
  const next = career.next;

  return (
    <section
      aria-labelledby={id ? `${id}-title` : undefined}
      className={cn(
        "bs-panel bs-enter bs-niveau-carte relative flex min-w-0 flex-col overflow-hidden p-5 sm:p-6",
        className,
      )}
      style={{ ["--a" as string]: a, ["--b" as string]: b }}
      data-testid="level-card"
      data-level={career.level}
    >
      {/* Personne : avatar (petite image du niveau en médaillon), nom, XP totale. */}
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative shrink-0">
            <span
              aria-hidden="true"
              className="grid size-11 place-items-center rounded-full bg-[linear-gradient(135deg,#3457f5,#7138e8_55%,#d64dbb)] text-[13px] font-bold text-white"
            >
              {initials(name)}
            </span>
            <LevelImage
              level={career.level}
              size={22}
              className="absolute -right-1.5 -bottom-1 drop-shadow-[0_2px_3px_rgb(23_23_43/0.25)]"
            />
          </span>
          <span className="min-w-0 leading-tight">
            <span
              id={id ? `${id}-title` : undefined}
              className="block truncate text-[15px] font-semibold text-bs-ink"
            >
              {name}
            </span>
            <span className="mt-0.5 block text-[12.5px] text-bs-ink-2">
              {c.currentLevel}
            </span>
          </span>
        </div>
        <span className="text-right leading-tight">
          <span className="block font-display text-[22px] font-bold tracking-[-0.03em] text-bs-ink tabular-nums">
            {format(c.xp, { n: n(career.xp) })}
          </span>
          <span className="block text-[12px] text-bs-ink-2">{c.xpLabel}</span>
        </span>
      </div>

      {/* Niveau actuel : l'image en grand, le nom, le rang et la phrase du niveau. */}
      <div className="relative mt-5 flex items-center gap-5">
        <LevelHalo
          level={career.level}
          size={120}
          eager
          className="max-sm:!size-[96px] [&_img]:max-sm:!size-[96px]"
        />
        <div className="min-w-0">
          <p className="text-[12px] font-semibold tracking-[0.14em] text-bs-ink-2 uppercase">
            {format(c.levelOf, { rank: career.rank })}
          </p>
          <p className="mt-1 font-display text-[30px] leading-[1.02] font-bold tracking-[-0.04em] text-bs-ink sm:text-[36px]">
            {c.names[career.level]}
          </p>
          <p className="mt-1.5 max-w-[40ch] text-[14px] leading-snug text-bs-ink-2">
            {c.descriptions[career.level]}
          </p>
        </div>
      </div>

      {/* Avancement vers le niveau suivant. */}
      <div className="relative mt-6">
        {next ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] font-semibold text-bs-ink">
                {format(c.progressTo, { level: c.names[next] })}
              </p>
              <p className="font-display text-[20px] font-bold tracking-[-0.03em] text-bs-ink tabular-nums">
                {career.progress} %
              </p>
            </div>
            <BlackStartProgressBar
              value={career.progress}
              level={next}
              label={format(c.progressTo, { level: c.names[next] })}
              className="mt-2"
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12.5px]">
              <span className="font-medium text-bs-ink tabular-nums">
                {career.xpToNext
                  ? format(c.remaining, { n: n(career.xpToNext) })
                  : c.xpDone}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 tabular-nums",
                  career.averageMet ? "text-[#12855a]" : "text-bs-ink-2",
                )}
              >
                {career.averageMet ? (
                  <Check className="size-3.5" aria-hidden="true" />
                ) : (
                  <Target className="size-3.5" aria-hidden="true" />
                )}
                {career.averageMet
                  ? format(c.averageOk, { avg: career.recentAverage ?? 0 })
                  : career.recentAverage === null
                    ? format(c.averageNone, {
                        n: RECENT_CALLS,
                        need: CAREER_AVERAGE[next],
                      })
                    : format(c.averageNeed, {
                        n: RECENT_CALLS,
                        avg: career.recentAverage,
                        need: CAREER_AVERAGE[next],
                      })}
              </span>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-[#ecd9a8] bg-[linear-gradient(120deg,#fffaf0,#fdf3dc)] px-4 py-3">
            <p className="text-[14px] font-semibold text-[#6b4806]">
              {c.topLevel}
            </p>
            <p className="mt-0.5 text-[13px] text-[#6b4806]">
              {c.topLevelText}
            </p>
          </div>
        )}
        {career.scoredCalls === 0 && (
          <p className="mt-3 text-[13px] text-bs-ink-2">{c.empty}</p>
        )}
      </div>

      {/* Aperçu du niveau suivant. */}
      {next && (
        <div className="relative mt-auto pt-5">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-bs-line bg-[#fafafd] p-3">
            <LevelImage level={next} size={48} className="bs-niveau-a-venir" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-[11.5px] font-semibold tracking-[0.12em] text-bs-ink-2 uppercase">
                {c.nextLevel}
              </p>
              <p className="mt-0.5 text-[15px] font-semibold text-bs-ink">
                {c.names[next]}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full border px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap tabular-nums max-sm:ml-[60px]",
                LEVEL_TONE[next],
              )}
            >
              {format(c.unlock, {
                xp: n(CAREER_XP[next]),
                avg: CAREER_AVERAGE[next],
              })}
            </span>
          </div>
        </div>
      )}

      {achievements && (
        <BlackStartAchievements
          career={career}
          t={t}
          locale={locale}
          className="relative mt-5"
        />
      )}
    </section>
  );
}

// Succès débloqués sur les vrais appels notés : pastille de couleur une fois obtenus, cadenas avant.
export function BlackStartAchievements({
  career,
  t,
  locale,
  className,
  panel,
}: {
  career: Career;
  t: Dictionary;
  locale: Locale;
  className?: string;
  // Carte autonome (tableau de bord) plutôt que bloc dans la carte de progression.
  panel?: boolean;
}) {
  const c = t.career;
  const unlocked = ACHIEVEMENTS.filter((k) => career.achievements[k]).length;
  return (
    <section
      aria-labelledby={panel ? "succes-titre" : undefined}
      className={cn(panel && "bs-panel bs-enter min-w-0 p-5 sm:p-6", className)}
      data-testid="achievements"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3
          id={panel ? "succes-titre" : undefined}
          className={
            panel
              ? "font-display text-[18px] leading-tight font-bold tracking-[-0.025em] text-bs-ink"
              : "text-[13px] font-semibold text-bs-ink"
          }
        >
          {c.achievementsTitle}
        </h3>
        <span className="text-[12px] text-bs-ink-2 tabular-nums">
          {format(c.achievementsCount, {
            n: unlocked,
            total: ACHIEVEMENTS.length,
          })}
        </span>
      </div>
      <ul
        className={cn(
          "mt-3 grid gap-2",
          panel
            ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
            : "grid-cols-3 sm:grid-cols-6",
        )}
      >
        {ACHIEVEMENTS.map((key) => {
          const got = career.achievements[key];
          const Icon = got ? ACHIEVEMENT_ICONS[key] : Lock;
          const info = c.achievements[key];
          const when = got
            ? format(c.reachedOn, { date: formatDate(got.at, locale) })
            : c.locked;
          return (
            <li
              key={key}
              title={`${info.name} · ${info.text} ${when}`}
              data-achievement={key}
              data-unlocked={got ? "true" : "false"}
              className={cn(
                "bs-succes grid content-start justify-items-center gap-1.5 rounded-xl border px-1.5 py-3 text-center",
                got ? "is-on" : "border-dashed border-[#dedeea] bg-[#fafafd]",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "grid size-9 place-items-center rounded-full",
                  got
                    ? "bs-succes-pastille text-white"
                    : "bg-[#efeff5] text-[#77778a]",
                )}
              >
                <Icon className="size-4" />
              </span>
              <span
                className={cn(
                  "text-[12px] leading-tight font-semibold",
                  got ? "text-bs-ink" : "text-bs-ink-2",
                )}
              >
                {info.name}
              </span>
              {panel && (
                <span className="text-[11.5px] leading-snug text-bs-ink-2">
                  {info.text}
                </span>
              )}
              <span
                className={
                  panel ? "text-[11px] text-bs-ink-2 tabular-nums" : "sr-only"
                }
              >
                {when}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
