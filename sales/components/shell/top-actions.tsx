'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Download, Plus } from 'lucide-react';
import { PeriodMenu } from '@/components/cockpit/period-menu';

const PERIODS = [7, 30, 90] as const;
const DAY = 86_400_000;

// Actions de la barre du haut : période et export sur le tableau de bord et le cockpit, création de scénario
// ailleurs. Boutons en dégradé Blackstart.
export function TopActions({
  tag,
  labels,
}: {
  tag: string;
  labels: { periods: Record<string, string>; period: string; export: string; newScenario: string | null };
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const exportPath = pathname === '/dashboard' ? '/api/dashboard/export' : pathname === '/admin' ? '/api/admin/export' : null;
  if (!exportPath) {
    return labels.newScenario ? (
      <Link href="/scenarios/new" className="bs-btn bs-btn-primary hidden h-10 px-4 text-[13.5px] sm:flex">
        <Plus className="size-4" aria-hidden="true" /> {labels.newScenario}
      </Link>
    ) : null;
  }
  const requested = Number(params.get('period'));
  const days = (PERIODS as readonly number[]).includes(requested) ? requested : 30;
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * DAY);
  // En UTC, comme les jours des chiffres (pulse.ts) : dans le fuseau du navigateur, le client affichait un autre jour
  // que le serveur (Nairobi après minuit, l'Amérique pour la date de début) et React refaisait la page (erreur #418).
  const short = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <div className="flex items-center gap-2">
      <PeriodMenu path={pathname} range={`${short.format(since)} – ${short.format(now)}`} current={days} periods={PERIODS} labels={labels.periods} srLabel={labels.period} />
      <a href={`${exportPath}?period=${days}`} download className="bs-btn bs-btn-primary h-10 px-3.5 text-[13.5px] sm:px-4">
        <Download className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">{labels.export}</span>
        <span className="sr-only sm:hidden">{labels.export}</span>
      </a>
    </div>
  );
}
