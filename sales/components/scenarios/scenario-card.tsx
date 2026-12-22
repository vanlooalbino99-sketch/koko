import Link from 'next/link';
import { Clock, Lock, Phone, PhoneIncoming, PhoneOutgoing, Sparkles, Video } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { PortraitVoix } from '@/components/verre/portrait-voix';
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

// Une carte = une personne à appeler : son portrait dans l'anneau de sa voix d'abord, puis la situation. Sans prospect
// connu (scénario incomplet), la carte commence par son titre.
export function ScenarioCard({ scenario, t, footer, prospect }: { scenario: Scenario; t: Dictionary; footer?: React.ReactNode; prospect?: CardProspect }) {
  const ChannelIcon = scenario.channel === 'video' ? Video : Phone;
  const inbound = scenario.direction === 'inbound';
  const direction = (
    <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-bs-ink">
      {inbound ? <PhoneIncoming className="size-3.5 text-[#c02f9f]" aria-hidden="true" /> : <PhoneOutgoing className="size-3.5 text-bs-blue" aria-hidden="true" />}
      {t.enums.direction[inbound ? 'inbound' : 'outbound']}
    </span>
  );
  return (
    <Link
      href={`/scenarios/${scenario.id}`}
      className="group bs-panel bs-card-hover @container flex min-w-0 flex-col rounded-[24px] p-5 pt-4 hover:border-[#d9d3f5] focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
    >
      {prospect ? (
        <div className="-ml-2 flex min-w-0 flex-col gap-x-3 gap-y-1 @[270px]:flex-row @[270px]:items-center">
          {prospect.face ? <PortraitVoix face={prospect.face} seed={prospect.name} size={124} /> : null}
          <div className={cn('min-w-0 max-w-full', prospect.face ? 'pl-2 @[270px]:pl-0' : 'pl-2')}>
            <p className="truncate font-display text-[20px] leading-tight font-bold tracking-[-0.03em] text-bs-ink">{prospect.name}</p>
            <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-bs-ink-2">{[prospect.role, prospect.company].filter(Boolean).join(' · ')}</p>
            <div className="mt-2">{direction}</div>
          </div>
        </div>
      ) : (
        <div className="pt-2">{direction}</div>
      )}
      <h3 className={cn('text-[17px] leading-snug font-semibold tracking-[-0.01em] text-bs-ink group-hover:text-bs-violet', prospect ? 'mt-2' : 'mt-3')}>{scenario.title}</h3>
      <p className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-bs-ink-2">{scenario.summary}</p>
      <div className="mt-auto pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-[#dfe5ff] bg-[#eef1ff] font-semibold text-bs-blue">
            {t.enums.family[scenario.family as Family]}
          </Badge>
          <DifficultyBadge difficulty={scenario.difficulty} t={t} />
          {scenario.generatedFor ? (
            <Badge variant="outline" className="border-[#f3d5ec] bg-[#fdf0f9] font-semibold text-[#b03a98]">
              <Sparkles aria-hidden="true" /> {t.scenarios.badgeForYou}
            </Badge>
          ) : (
            scenario.organizationId && (
              <Badge variant="outline" className="border-[#e4dafc] bg-[#f4f0fe] font-semibold text-bs-violet">
                <Lock aria-hidden="true" /> {t.scenarios.badgePrivate}
              </Badge>
            )
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-bs-line pt-3 text-[12.5px] text-bs-ink-2">
          <span className="flex items-center gap-1.5">
            <ChannelIcon className="size-3.5" aria-hidden="true" /> {t.enums.channel[scenario.channel as 'phone' | 'video']}
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" /> {format(t.scenarios.estimated, { n: scenario.estimatedMinutes })}
          </span>
          <span>{scenario.industry}</span>
          <span className="uppercase">{scenario.language}</span>
        </div>
      </div>
      {footer}
    </Link>
  );
}
