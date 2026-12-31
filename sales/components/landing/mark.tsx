import { useId } from 'react';
import { cn } from '@/lib/utils';

// Monogramme « B » de Blackstart, en dégradé bleu, violet puis rose (jetons du skill blackstart-premium-saas).
export function BsMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 40 40" className={cn('size-8 shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3457f5" />
          <stop offset="0.55" stopColor="#7138e8" />
          <stop offset="1" stopColor="#d64dbb" />
        </linearGradient>
      </defs>
      <path
        fillRule="evenodd"
        d="M6 3h16.5a9 9 0 0 1 6.6 15.1A10 10 0 0 1 23.5 37H6V3Zm9 7.5v6h6a3 3 0 0 0 0-6h-6Zm0 13v6.5h7.2a3.25 3.25 0 0 0 0-6.5H15Z"
        fill={`url(#${id})`}
      />
    </svg>
  );
}

export function BsWordmark({ product, className }: { product?: string; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BsMark />
      <span className="font-display text-[22px] leading-none font-bold tracking-[-0.02em] text-bs-ink">BlackStart</span>
      {product && (
        <span className="hidden rounded-md bg-bs-soft px-2 py-1 text-[11px] font-semibold tracking-wide text-bs-ink-2 uppercase ring-1 ring-bs-line sm:inline">
          {product}
        </span>
      )}
    </span>
  );
}
