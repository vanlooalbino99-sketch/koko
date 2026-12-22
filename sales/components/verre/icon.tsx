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

export function VerreIcon({ name, size = 40, className, eager }: { name: VerreName; size?: number; className?: string; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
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
  );
}
