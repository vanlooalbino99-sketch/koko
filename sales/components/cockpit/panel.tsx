import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ChartTone } from '@/components/cockpit/charts';
import { VerreIcon, type VerreName } from '@/components/verre/icon';
import { cn } from '@/lib/utils';

// Briques des cartes claires (comme l'aperçu du tableau de bord de l'accueil) : carte blanche bs-panel, bord
// #ECECF3, titre encre, entrée unique en fondu.
export const card = 'bs-panel bs-enter min-w-0 p-5';

// Décalage d'entrée d'une carte (style={enter(i)}) : les cartes apparaissent l'une après l'autre, toutes en
// moins d'une seconde.
export function enter(i: number) {
  return { ['--d' as string]: `${Math.min(i, 8) * 40}ms` } as React.CSSProperties;
}

export function CardTitle({ children, muted, action, id }: { children: React.ReactNode; muted?: boolean; action?: React.ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className={cn('min-w-0 font-display text-[18px] leading-tight font-bold tracking-[-0.025em]', muted ? 'text-bs-ink-2' : 'text-bs-ink')}>
        {children}
      </h2>
      {action}
    </div>
  );
}

// Carte indicateur : titre et icône de verre, valeur, écart avec la période précédente, puis le graphique collé au
// bas de la carte ; bleed le fait déborder jusqu'aux bords. tone est la teinte du graphique.
export function KpiCard({
  title,
  icon,
  badge,
  value,
  big,
  delta,
  bleed,
  index = 0,
  children,
}: {
  title: string;
  icon: VerreName;
  tone?: ChartTone;
  badge?: React.ReactNode;
  value: React.ReactNode;
  big?: boolean;
  delta: React.ReactNode;
  bleed?: boolean;
  index?: number;
  children: React.ReactNode;
}) {
  return (
    <section
      className="bs-panel bs-card-hover bs-enter flex min-h-[206px] min-w-0 flex-col overflow-hidden p-4 pb-0 sm:p-5 sm:pb-0"
      style={enter(index)}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="pt-1 text-[13px] leading-snug font-medium text-bs-ink-2">{title}</h2>
        <VerreIcon name={icon} size={52} eager className="-mt-2.5 -mr-2.5" />
      </div>
      <div className="-mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className={cn('font-display leading-none font-bold tracking-[-0.035em] text-bs-ink tabular-nums', big ? 'text-[34px]' : 'text-[31px]')}>{value}</div>
        {badge}
      </div>
      <div className="mt-2">{delta}</div>
      <div className={cn('mt-auto pt-2', bleed ? '-mx-4 sm:-mx-5' : 'pb-3')}>{children}</div>
    </section>
  );
}

// Pastille « En direct » : chiffres de la période en cours, calculés à l'ouverture de la page. Fixe.
export function LiveBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f6ef] px-2 py-0.5 text-[11px] font-semibold text-[#12855a]">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-bs-green" /> {label}
    </span>
  );
}

// Palmarès : le titre entier sur sa ligne, puis une barre de verre et le compte.
export function RankList({ items, max, format }: { items: { id: string; title: string; n: number; href?: string }[]; max: number; format: (n: number) => string }) {
  return (
    <ul className="mt-4 grid gap-4">
      {items.map((s) => (
        <li key={s.id} className="min-w-0 text-[13.5px]">
          {s.href ? (
            <Link href={s.href} className="block truncate font-medium text-bs-ink hover:text-bs-blue" title={s.title}>
              {s.title}
            </Link>
          ) : (
            <span className="block truncate font-medium text-bs-ink" title={s.title}>
              {s.title}
            </span>
          )}
          <span className="mt-1.5 flex items-center gap-3">
            <span aria-hidden="true" className="bs-tube flex-1" style={{ ['--v' as string]: `${(s.n / max) * 100}%` }}>
              <span />
            </span>
            <span className="shrink-0 text-[12.5px] font-semibold text-bs-ink tabular-nums">{format(s.n)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// Lien « Voir tout » en haut à droite d'une carte (un vrai lien), en bleu comme sur l'accueil.
export function ViewAll({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold whitespace-nowrap text-bs-blue hover:underline">
      {children}
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </a>
  );
}
