import { faceUrl } from '@/lib/avatars/faces';
import { cn } from '@/lib/utils';

// Photo du prospect (fichier statique gardé en cache un an, voir next.config.ts). Décorative par défaut : le nom du
// prospect est toujours écrit à côté.
export function ProspectAvatar({ face, size = 48, alt = '', className }: { face: number; size?: number; alt?: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={faceUrl(face)}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={cn('shrink-0 rounded-full bg-bs-soft object-cover ring-1 ring-bs-line', className)}
    />
  );
}
