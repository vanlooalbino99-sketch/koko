import { faceSrcSet, faceUrl } from '@/lib/avatars/faces';
import { cn } from '@/lib/utils';

// Photo du prospect (fichier statique gardé en cache un an, voir next.config.ts) : toujours un cercle parfait de
// `size` pixels. La taille est fixée en style parce que la règle de base `img { height: auto }` laissait une rangée
// flex étirer la photo en ovale (en-tête du rapport de session, 2026-12-15). Photos HD : le navigateur prend le
// fichier de 160 ou 480 px qui reste net à cette taille sur cet écran. Liseré blanc et ombre douce : la photo se
// détache du fond comme un portrait posé. Décorative par défaut : le nom du prospect est toujours écrit à côté.
export function ProspectAvatar({ face, size = 48, alt = '', className }: { face: number; size?: number; alt?: string; className?: string }) {
  const srcSet = faceSrcSet(face);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={faceUrl(face)}
      srcSet={srcSet}
      sizes={srcSet ? `${size}px` : undefined}
      alt={alt}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      loading="lazy"
      decoding="async"
      className={cn(
        'aspect-square shrink-0 rounded-full bg-bs-soft object-cover ring-2 ring-white shadow-[0_0_0_1px_rgb(23_23_43/0.1),0_6px_16px_-8px_rgb(23_23_43/0.35)]',
        className,
      )}
    />
  );
}
