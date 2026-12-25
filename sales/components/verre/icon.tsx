import { tonIcone } from '@/components/verre/tons';
import { cn } from '@/lib/utils';

// Icônes « verre soufflé » de Blackstart : les tracés de la bibliothèque d'icônes, gonflés en tubes de verre et
// calculés en 3D (public/verre/v1/i, fond transparent, 128 et 384 px). Le navigateur prend le fichier qui reste net à
// la taille demandée. Décoratives : le texte à côté porte toujours le sens. Pour une icône de moins de 24 px (bouton,
// lien, champ), garder l'icône au trait de lucide-react.
export type VerreName =
  | 'audio-lines'
  | 'award'
  | 'badge-check'
  | 'bot'
  | 'brain'
  | 'briefcase'
  | 'building'
  | 'calendar-check'
  | 'calendar-clock'
  | 'calendar-days'
  | 'chart-column'
  | 'chart-line'
  | 'circle-alert'
  | 'circle-check'
  | 'circle-play'
  | 'circle-plus'
  | 'circle-x'
  | 'clipboard-list'
  | 'clock'
  | 'coins'
  | 'credit-card'
  | 'crown'
  | 'database'
  | 'door-open'
  | 'drama'
  | 'dumbbell'
  | 'ear'
  | 'file-text'
  | 'flag'
  | 'funnel'
  | 'gauge'
  | 'gem'
  | 'graduation-cap'
  | 'handshake'
  | 'headphones'
  | 'headset'
  | 'heart-handshake'
  | 'hourglass'
  | 'infinity'
  | 'key-round'
  | 'languages'
  | 'layout-dashboard'
  | 'library'
  | 'lightbulb'
  | 'link'
  | 'lock'
  | 'mail'
  | 'megaphone'
  | 'message-circle'
  | 'message-circle-question-mark'
  | 'message-square-quote'
  | 'mic'
  | 'package-open'
  | 'percent'
  | 'phone'
  | 'phone-call'
  | 'phone-incoming'
  | 'phone-outgoing'
  | 'play'
  | 'plug'
  | 'receipt'
  | 'refresh-cw'
  | 'repeat'
  | 'rocket'
  | 'rotate-ccw'
  | 'search'
  | 'settings'
  | 'shield-check'
  | 'shuffle'
  | 'sliders-horizontal'
  | 'sparkles'
  | 'sprout'
  | 'square-kanban'
  | 'square-pen'
  | 'target'
  | 'timer'
  | 'trending-down'
  | 'trending-up'
  | 'triangle-alert'
  | 'trophy'
  | 'user-round'
  | 'user-round-search'
  | 'users'
  | 'users-round'
  | 'wallet'
  | 'zap';

// Version bleue (Réglages > Apparence) : la même icône à plat, au trait (masque public/icones/v1, généré par
// scripts/icones/a-plat.mjs), dans sa couleur (tons.ts). Les deux sont dans la page ; app/bs-apparence.css n'en montre
// qu'une, et ni l'image cachée en chargement différé ni le masque caché ne sont téléchargés.
export function VerreIcon({ name, size = 40, className, eager }: { name: VerreName; size?: number; className?: string; eager?: boolean }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/verre/v1/i/${name}-128.webp`}
        srcSet={`/verre/v1/i/${name}-128.webp 128w, /verre/v1/i/${name}-384.webp 384w`}
        sizes={`${size}px`}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        className={cn('bs-verre-icon shrink-0 select-none', className)}
      />
      <span
        aria-hidden="true"
        data-ton={tonIcone(name)}
        style={{ width: size, height: size, ['--icone' as string]: `url(/icones/v1/${name}.svg)` }}
        className={cn('bs-icone-plate shrink-0', className)}
      />
    </>
  );
}
