import type { VerreName } from '@/components/verre/icon';
import type { Skill } from '@/lib/domain';
import { cn } from '@/lib/utils';

// Un objet de verre par compétence : le même dans le rapport d'un appel et dans l'espace d'équipe.
export const SKILL_ICONS: Record<Skill, VerreName> = {
  opening: 'door-open',
  active_listening: 'ear',
  questioning: 'message-circle-question-mark',
  needs_discovery: 'search',
  qualification: 'funnel',
  reformulation: 'repeat',
  value_proposition: 'gem',
  objection_handling: 'shield-check',
  silence_management: 'hourglass',
  negotiation: 'handshake',
  closing: 'flag',
  clarity: 'sparkles',
};

// Barre d'une note : verre vert à partir de 60, verre de la marque en dessous.
export function ScoreTube({ score, className }: { score: number; className?: string }) {
  const [a, b] = score >= 60 ? ['#0f9f70', '#46d6a2'] : ['#2457ff', '#a030ff'];
  return (
    <span aria-hidden="true" className={cn('bs-tube', className)} style={{ ['--v' as string]: `${score}%`, ['--a' as string]: a, ['--b' as string]: b }}>
      <span />
    </span>
  );
}
