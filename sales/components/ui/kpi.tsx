import { Card } from '@/components/ui/card';
import { VerreIcon, type VerreName } from '@/components/verre/icon';

// Une tuile de chiffre clé, comme les cartes de l'accueil : libellé, icône de verre, valeur, détail.
export function Kpi({
  icon,
  label,
  value,
  detail,
}: {
  icon: VerreName;
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
}) {
  return (
    <Card className="bs-card-hover flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 text-[13px] font-medium text-bs-ink-2">
        {label}
        <VerreIcon name={icon} size={52} className="-my-2 -mr-2" />
      </div>
      <div className="font-display text-[34px] leading-none font-bold tracking-[-0.035em] text-bs-ink tabular-nums">{value}</div>
      {detail && <div className="text-[12.5px] text-bs-ink-2">{detail}</div>}
    </Card>
  );
}
