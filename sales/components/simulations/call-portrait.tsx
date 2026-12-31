import { VerreIcon } from '@/components/verre/icon';
import { PortraitVoix } from '@/components/verre/portrait-voix';
import type { CallProspect } from '@/lib/simulations/service';
import { cn } from '@/lib/utils';

// Personne appelée, en tête d'une ligne de la liste des appels : son portrait dans l'anneau de sa voix, ou une onde de
// verre quand sa photo est introuvable. Le nom est écrit à côté.
export function CallPortrait({ prospect, size = 68, className }: { prospect: CallProspect | undefined; size?: number; className?: string }) {
  if (prospect?.face) return <PortraitVoix face={prospect.face} seed={prospect.name} size={size} className={className} />;
  return (
    <span className={cn('grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}>
      <VerreIcon name="audio-lines" size={Math.round(size * 0.68)} />
    </span>
  );
}
