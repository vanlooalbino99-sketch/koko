import { Badge } from '@/components/ui/badge';
import type { Dictionary } from '@/lib/i18n';

type Status = keyof Dictionary['enums']['status'];

const TONE: Record<Status, string> = {
  created: 'border-bs-line bg-bs-soft text-bs-ink-2',
  connecting: 'border-bs-line bg-bs-soft text-bs-ink-2',
  in_progress: 'border-[#dfe5ff] bg-[#eef1ff] text-[#2a47d1]',
  processing: 'border-[#dfe5ff] bg-[#eef1ff] text-[#2a47d1]',
  completed: 'border-[#cfeadd] bg-[#e7f6ef] text-[#12855a]',
  failed: 'border-[#f6d3d8] bg-[#fdeced] text-[#c8304f]',
  cancelled: 'border-bs-line bg-bs-soft text-bs-ink-2',
};

export function StatusBadge({ status, t }: { status: string; t: Dictionary }) {
  const key = (status in TONE ? status : 'created') as Status;
  return (
    <Badge variant="outline" className={`font-semibold ${TONE[key]}`}>
      {t.enums.status[key]}
    </Badge>
  );
}

export function duration(seconds: number, template: string, format: (t: string, v: Record<string, number>) => string) {
  return format(template, { m: Math.floor(seconds / 60), s: seconds % 60 });
}
