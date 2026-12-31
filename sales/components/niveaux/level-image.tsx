import { levelImage, type Level } from "@/lib/analysis/levels";
import { cn } from "@/lib/utils";

// Image officielle d'un niveau, toujours dans un carré : les quatre images ont été recadrées pour peser le même poids
// visuel (public/niveaux/v1). Le navigateur prend le fichier net à la taille affichée. Décorative par défaut : le nom
// du niveau est toujours écrit à côté.
export function LevelImage({
  level,
  size,
  alt = "",
  eager,
  className,
}: {
  level: Level;
  size: number;
  alt?: string;
  eager?: boolean;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={levelImage(level, size <= 48 ? 96 : size <= 96 ? 192 : 384)}
      srcSet={`${levelImage(level, 96)} 96w, ${levelImage(level, 192)} 192w, ${levelImage(level, 384)} 384w`}
      sizes={`${size}px`}
      width={size}
      height={size}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      data-level-image={level}
      className={cn(
        "bs-niveau-img shrink-0 object-contain select-none",
        className,
      )}
      style={{ width: size, height: size }}
    />
  );
}
