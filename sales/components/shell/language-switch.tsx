import { LOCALES, type Locale } from '@/lib/domain';
import { cn } from '@/lib/utils';

// Choix de la langue : formulaire POST classique vers /api/locale (jamais une action serveur). Pastille claire,
// langue active en encre sur blanc.
export function LanguageSwitch({ locale, label, className }: { locale: Locale; label: string; className?: string }) {
  return (
    <form method="post" action="/api/locale" className={cn('flex items-center rounded-lg bg-bs-soft p-0.5 ring-1 ring-bs-line', className)} aria-label={label}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="submit"
          name="locale"
          value={l}
          aria-pressed={l === locale}
          className={cn(
            'h-7 rounded-md px-2.5 text-xs font-semibold uppercase transition-colors',
            l === locale ? 'bg-white text-bs-ink shadow-[0_1px_2px_rgb(23_23_43/0.12)]' : 'text-bs-ink-2 hover:text-bs-ink',
          )}
        >
          {l}
        </button>
      ))}
    </form>
  );
}
