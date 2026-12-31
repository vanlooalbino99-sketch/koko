import { BlackStartProgressBar } from "@/components/niveaux/progress-bar";
import { LevelImage } from "@/components/niveaux/level-image";
import { LEVEL_GRADIENT, LEVEL_TONE, type Level } from "@/lib/analysis/levels";
import { cn } from "@/lib/utils";

// Présentation d'un niveau : l'image en point focal (sur un halo de ses couleurs), le nom, une phrase, et l'avancement
// si on le donne. Tailles fixes : les quatre niveaux ont toujours les mêmes dimensions à l'écran.
//  - pill : étiquette compacte (tableaux, listes, rapport) ;
//  - card : image, nom, description, barre d'avancement.
const SIZES = { sm: 56, md: 88, lg: 132 } as const;

export function LevelHalo({
  level,
  size,
  eager,
  className,
}: {
  level: Level;
  size: number;
  eager?: boolean;
  className?: string;
}) {
  const [a, b] = LEVEL_GRADIENT[level];
  return (
    <span
      className={cn(
        "bs-niveau-halo relative grid shrink-0 place-items-center",
        className,
      )}
      style={{
        ["--a" as string]: a,
        ["--b" as string]: b,
        width: size,
        height: size,
      }}
    >
      <LevelImage
        level={level}
        size={size}
        eager={eager}
        className="relative"
      />
    </span>
  );
}

export function BlackStartLevelBadge({
  level,
  name,
  description,
  progress,
  progressLabel,
  progressLevel,
  variant = "card",
  size = "md",
  eager,
  className,
}: {
  level: Level;
  name: string;
  description?: string;
  // Avancement vers le niveau suivant (0 à 100), avec son libellé lu par les lecteurs d'écran.
  progress?: number;
  progressLabel?: string;
  progressLevel?: Level;
  variant?: "pill" | "card";
  size?: keyof typeof SIZES;
  eager?: boolean;
  className?: string;
}) {
  if (variant === "pill") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border py-0.5 pr-2 pl-0.5 font-semibold whitespace-nowrap",
          size === "sm" ? "text-[11.5px]" : "text-[12.5px]",
          LEVEL_TONE[level],
          className,
        )}
        data-level={level}
      >
        <LevelImage level={level} size={size === "sm" ? 18 : 22} />
        {name}
      </span>
    );
  }
  return (
    <div
      className={cn("flex min-w-0 items-center gap-4", className)}
      data-level={level}
    >
      <LevelHalo level={level} size={SIZES[size]} eager={eager} />
      <div className="min-w-0 flex-1">
        <p className="font-display text-[20px] leading-tight font-bold tracking-[-0.03em] text-bs-ink">
          {name}
        </p>
        {description && (
          <p className="mt-1 text-[13.5px] leading-snug text-bs-ink-2">
            {description}
          </p>
        )}
        {progress !== undefined && (
          <BlackStartProgressBar
            value={progress}
            level={progressLevel ?? level}
            label={progressLabel ?? name}
            size="sm"
            className="mt-3"
          />
        )}
      </div>
    </div>
  );
}
