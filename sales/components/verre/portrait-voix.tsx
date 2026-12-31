import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import { cn } from '@/lib/utils';

const VOIX = 4;

// Le même prospect garde toujours la même voix dessinée, d'une page à l'autre.
function voixDe(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 9973;
  return (h % VOIX) + 1;
}

// Portrait d'un prospect dans l'anneau de verre de sa voix (images calculées en 3D, public/verre/v1/voix-1 à 4) : la
// signature de l'application, des scénarios au rapport. Pendant l'appel, components/vox/voice-ring.tsx l'anime.
// `size` est la largeur de l'anneau ; le portrait en occupe un peu moins des deux tiers. Version bleue (Réglages >
// Apparence) : l'anneau recoloré (public/verre/v1/bleu) ; app/bs-apparence.css n'en montre qu'un, l'autre, caché et
// en chargement différé, n'est jamais téléchargé.
export function PortraitVoix({ face, seed, size = 132, alt, className }: { face: number; seed: string; size?: number; alt?: string; className?: string }) {
  const n = voixDe(seed);
  return (
    <span className={cn('relative grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      {[`/verre/v1/voix-${n}`, `/verre/v1/bleu/voix-${n}`].map((base, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={base}
          src={`${base}-240.webp`}
          srcSet={`${base}-240.webp 240w, ${base}-640.webp 640w`}
          sizes={`${size}px`}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          draggable={false}
          className={cn('absolute inset-0 size-full select-none', i ? 'bs-verre-bleu' : 'bs-verre-defaut')}
        />
      ))}
      <ProspectAvatar face={face} size={Math.round(size * 0.615)} alt={alt} className="relative" />
    </span>
  );
}
