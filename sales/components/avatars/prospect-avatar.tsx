import { avatarUrl } from '@/lib/avatars/render';
import type { AvatarLook } from '@/lib/avatars/situation';
import { cn } from '@/lib/utils';

// Portrait du prospect (image SVG servie par /api/avatars et gardée en cache). Décoratif par défaut : le nom du
// prospect est toujours écrit à côté.
export function ProspectAvatar({ look, size = 48, alt = '', className }: { look: AvatarLook; size?: number; alt?: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarUrl(look.id, look.outfit, look.mood)}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={cn('shrink-0 rounded-full bg-bs-soft ring-1 ring-bs-line', className)}
    />
  );
}
