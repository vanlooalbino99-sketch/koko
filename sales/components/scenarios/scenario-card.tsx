import Link from 'next/link';
import { Clock, Lock, Phone, PhoneIncoming, PhoneOutgoing, Sparkles, Video } from 'lucide-react';
import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import { Badge } from '@/components/ui/badge';
import type { Scenario } from '@/lib/db/schema';
import type { Difficulty, Family } from '@/lib/domain';
import type { CardProspect } from '@/lib/scenarios/service';
import { format, type Dictionary } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const DIFFICULTY_TONE: Record<Difficulty, string> = {
  beginner: 'bg-[#e7f6ef] text-[#12855a] border-[#cfeadd]',
  intermediate: 'bg-[#fdf1e7] text-[#a8481a] border-[#f6dcc8]',
  expert: 'bg-[#fdeced] text-[#c8304f] border-[#f6d3d8]',
};

export function DifficultyBadge({ difficulty, t }: { difficulty: string; t: Dictionary }) {
  const d = difficulty as Difficulty;
  return (
    <Badge variant="outline" className={cn('border font-semibold', DIFFICULTY_TONE[d])}>
      {t.enums.difficulty[d]}
    </Badge>
  );
}

export function ScenarioCard({ scenario, t, footer, prospect }: { scenario: Scenario; t: Dictionary; footer?: React.ReactNode; prospect?: CardProspect }) {
  const ChannelIcon = scenario.channel === 'video' ? Video : Phone;
  return (
    <Link
      href={`/scenarios/${scenario.id}`}
      className="group bs-panel bs-card-hover flex min-w-0 flex-col gap-3 rounded-2xl p-5 hover:border-[#d9d3f5] focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="border-[#dfe5ff] bg-[#eef1ff] font-semibold text-bs-blue">
          {t.enums.family[scenario.family as Family]}
        </Badge>
        <DifficultyBadge difficulty={scenario.difficulty} t={t} />
        {scenario.generatedFor ? (
          <Badge variant="outline" className="border-[#f3d5ec] bg-[#fdf0f9] font-semibold text-[#b03a98]">
            <Sparkles aria-hidden="true" /> {t.scenarios.badgeForYou}
          </Badge>
        ) : scenario.organizationId && (
          <Badge variant="outline" className="border-[#e4dafc] bg-[#f4f0fe] font-semibold text-bs-violet">
            <Lock aria-hidden="true" /> {t.scenarios.badgePrivate}
          </Badge>
        )}
      </div>
      <p className="-mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold text-bs-ink-2">
        {scenario.direction === 'inbound' ? (
          <PhoneIncoming className="size-3.5 text-[#b03a98]" aria-hidden="true" />
        ) : (
          <PhoneOutgoing className="size-3.5 text-bs-blue" aria-hidden="true" />
        )}
        {t.enums.direction[scenario.direction === 'inbound' ? 'inbound' : 'outbound']}
      </p>
      <h3 className="text-[16px] leading-snug font-semibold text-bs-ink group-hover:text-bs-violet">{scenario.title}</h3>
      <p className="line-clamp-2 text-[14px] leading-relaxed text-bs-ink-2">{scenario.summary}</p>
      {prospect && (
        <div className="flex min-w-0 items-center gap-3">
          {prospect.face ? <ProspectAvatar face={prospect.face} size={40} /> : null}
          <p className="min-w-0 text-[13px] leading-snug">
            <span className="block truncate font-semibold text-bs-ink">{prospect.name}</span>
            <span className="block truncate text-bs-ink-2">{[prospect.role, prospect.company].filter(Boolean).join(' · ')}</span>
          </p>
        </div>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-bs-line pt-3 text-[12.5px] text-bs-ink-2">
        <span className="flex items-center gap-1.5">
          <ChannelIcon className="size-3.5" aria-hidden="true" /> {t.enums.channel[scenario.channel as 'phone' | 'video']}
        </span>
        <span className="flex items-center gap-1.5">
          <Clock className="size-3.5" aria-hidden="true" /> {format(t.scenarios.estimated, { n: scenario.estimatedMinutes })}
        </span>
        <span>{scenario.industry}</span>
        <span className="uppercase">{scenario.language}</span>
      </div>
      {footer}
    </Link>
  );
}
