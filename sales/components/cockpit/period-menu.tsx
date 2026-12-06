import { CalendarDays, Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// Choix de la période (7, 30 ou 90 jours). De simples liens : la page se recharge avec ?period=, et le menu se
// referme de lui-même. compact : petite pastille en haut d'une carte (« 30 jours ⌄ »). Menu en carte blanche.
export function PeriodMenu({
  path,
  range,
  current,
  periods,
  labels,
  short,
  srLabel,
  compact,
}: {
  path: string;
  range?: string;
  current: number;
  periods: readonly number[];
  labels: Record<string, string>;
  short?: Record<string, string>;
  srLabel: string;
  compact?: boolean;
}) {
  return (
    <details className="group relative">
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center gap-2 border whitespace-nowrap transition-colors [&::-webkit-details-marker]:hidden',
          compact
            ? 'h-7 rounded-lg border-bs-line bg-bs-soft px-2.5 text-[12px] font-medium text-bs-ink hover:border-[#dcdce8]'
            : 'h-10 rounded-xl border-bs-line bg-white px-3 text-[13px] font-medium text-bs-ink shadow-[0_1px_2px_rgb(23_23_43/0.05)] hover:border-[#dcdce8]',
        )}
      >
        {!compact && <CalendarDays className="size-4 text-bs-ink-2" aria-hidden="true" />}
        <span className="sr-only">{srLabel} : </span>
        {compact ? (short ?? labels)[`d${current}`] : <span className="hidden sm:inline">{range}</span>}
        <ChevronDown className="size-3.5 text-bs-ink-2 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <ul className="absolute right-0 z-30 mt-1.5 grid min-w-48 gap-0.5 rounded-[14px] border border-bs-line bg-white p-1.5 shadow-[0_12px_32px_-12px_rgb(23_23_43/0.22)]">
        {periods.map((p) => (
          <li key={p}>
            <a
              href={`${path}?period=${p}`}
              aria-current={p === current ? 'true' : undefined}
              className={cn(
                'flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors',
                p === current ? 'bg-[#f4f0fe] font-semibold text-bs-violet' : 'font-medium text-bs-ink hover:bg-bs-soft',
              )}
            >
              {labels[`d${p}`]}
              {p === current && <Check className="size-3.5" aria-hidden="true" />}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
