'use client';

import { cn } from '@/lib/utils';

// Interrupteur des réglages de la politique de cookies (rôle « switch », libellé et état donnés par la carte).
export function Switch({
  on,
  disabled,
  labelledBy,
  describedBy,
  onToggle,
}: {
  on: boolean;
  disabled?: boolean;
  labelledBy: string;
  describedBy: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={onToggle}
      className={cn(
        'relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bs-blue disabled:opacity-50',
        on ? 'border-bs-blue bg-bs-blue' : 'border-bs-line bg-bs-soft',
      )}
    >
      <span
        aria-hidden="true"
        className={cn('inline-block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform', on ? 'translate-x-6' : 'translate-x-1')}
      />
    </button>
  );
}
