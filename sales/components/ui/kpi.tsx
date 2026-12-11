import { Card } from '@/components/ui/card';

type Tone = 'violet' | 'blue' | 'green' | 'orange' | 'pink';

// Une tuile de chiffre clé, comme les cartes de l'accueil : libellé, pastille d'icône teintée, valeur, détail.
export function Kpi({
  icon,
  label,
  value,
  detail,
  tone = 'violet',
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  tone?: Tone;
}) {
  return (
    <Card className="bs-card-hover flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 text-[13px] font-medium text-bs-ink-2">
        {label}
        <span className="bs-chip" data-tone={tone}>
          {icon}
        </span>
      </div>
      <div className="font-display text-[28px] leading-none font-bold tracking-[-0.02em] text-bs-ink tabular-nums">{value}</div>
      {detail && <div className="text-[12.5px] text-bs-ink-2">{detail}</div>}
    </Card>
  );
}
