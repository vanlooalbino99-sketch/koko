import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

// Bandeau « Paiement en ligne bientôt disponible » (accueil et page Abonnement), tant que Stripe n'est pas branché.
export function PaymentsSoonNotice({ title, text, className }: { title: string; text: string; className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-3.5 rounded-2xl bg-white p-4 pr-5 text-left ring-1 ring-[#f3dcc0] shadow-[0_18px_40px_-28px_rgb(226_115_60/0.55)]',
        className,
      )}
    >
      <span className="bs-chip size-10 rounded-xl" data-tone="orange">
        <Clock className="size-[18px]" aria-hidden="true" />
      </span>
      <span className="grid gap-1">
        <span className="text-[15px] font-semibold text-bs-ink">{title}</span>
        <span className="text-[14px] leading-relaxed text-bs-ink-2">{text}</span>
      </span>
    </div>
  );
}

// Bande posée au-dessus du bouton de chaque offre payante tant que le paiement n'est pas ouvert. Elle prend toute la
// largeur de la carte (la carte lui passe -mx-7, son padding) : « Paiement bientôt disponible » tient ainsi sur une
// ligne même dans les 5 colonnes du grand écran, où une pastille débordait de la carte.
export function PaymentsSoonStrip({ label, className }: { label: string; className?: string }) {
  return (
    <p
      className={cn(
        'flex items-center justify-center gap-1.5 bg-[linear-gradient(90deg,#fff8f1,#ffefe0_50%,#fff8f1)] px-2 py-2 text-[12.5px] font-semibold whitespace-nowrap text-[#9a4a17]',
        className,
      )}
    >
      <Clock className="size-3.5 shrink-0" aria-hidden="true" />
      {label}
    </p>
  );
}
