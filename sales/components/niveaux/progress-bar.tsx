import { LEVEL_GRADIENT, type Level } from "@/lib/analysis/levels";
import { cn } from "@/lib/utils";

// Barre de progression en verre aux couleurs du niveau visé. Elle se remplit une fois à l'affichage, puis reste fixe.
export function BlackStartProgressBar({
  value,
  level,
  label,
  size = "md",
  className,
}: {
  value: number;
  // Niveau dont on prend les couleurs (le niveau visé).
  level: Level;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const [a, b] = LEVEL_GRADIENT[level];
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      className={cn(
        "bs-tube bs-niveau-barre",
        size === "sm" ? "bs-tube-fin" : "bs-niveau-barre-md",
        className,
      )}
      style={{
        ["--v" as string]: `${v}%`,
        ["--a" as string]: a,
        ["--b" as string]: b,
      }}
    >
      {v > 0 && <span />}
    </span>
  );
}
