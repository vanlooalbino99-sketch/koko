import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, PhoneIncoming, PhoneOutgoing, ShieldCheck, Sparkles } from 'lucide-react';
import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import { FormAlert } from '@/components/ui/field';
import { CALL_DIRECTIONS, DIFFICULTIES, FAMILIES, LOCALES, isOneOf, type Difficulty, type Family } from '@/lib/domain';
import { format } from '@/lib/i18n';
import { familiesFor } from '@/lib/scenarios/frames';
import { generationQuota } from '@/lib/scenarios/generator';
import { listPersonalScenarios } from '@/lib/scenarios/personalized';
import { cardProspects } from '@/lib/scenarios/service';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { getDb } from '@/lib/server/db';
import { GeneratorForm } from './generator-form';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.generate.title };
}

// Couleur du niveau, comme les pastilles des cartes de scénario.
const LEVEL_TONE: Record<Difficulty, string> = { beginner: 'text-[#12855a]', intermediate: 'text-[#a8481a]', expert: 'text-[#c8304f]' };

type Params = { language?: string; direction?: string; difficulty?: string; family?: string; offer?: string; customer?: string; situation?: string };

// Générateur guidé : type d'appel, niveau, objectif, offre, client et situation. Tout ce qui reste « Au hasard » est
// tiré au sort. Les liens « Changer les choix » d'un scénario généré pré-remplissent la page (paramètres de l'adresse).
export default async function GenerateScenarioPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { auth, profile } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const g = t.generate;
  const params = await searchParams;
  const db = await getDb();
  const [quota, personal] = await Promise.all([generationQuota(db, auth), listPersonalScenarios(db, auth)]);
  const recent = personal.slice(0, 5);
  const prospects = await cardProspects(db, recent);

  const option = (value: Family) => ({ value, label: t.enums.family[value] });
  const direction = isOneOf(CALL_DIRECTIONS, params.direction) ? params.direction : 'random';
  const family = isOneOf(FAMILIES, params.family) && (direction === 'random' || familiesFor(direction).includes(params.family)) ? params.family : 'random';
  const initial = {
    // Langue de l'appel : celle demandée, sinon celle de l'interface.
    language: isOneOf(LOCALES, params.language) ? params.language : locale,
    direction,
    difficulty: isOneOf(DIFFICULTIES, params.difficulty) ? params.difficulty : 'random',
    family,
    offer: (params.offer ?? '').slice(0, 200),
    customer: (params.customer ?? '').slice(0, 200),
    situation: (params.situation ?? '').slice(0, 600),
  };
  const usedShare = quota.limit > 0 ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 100;

  return (
    <div className="grid gap-6">
      <Link href="/scenarios" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> {t.nav.scenarios}
      </Link>
      <div className="bs-enter">
        <h1 className="flex items-center gap-2.5 text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink sm:text-[32px]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#3457f5,#7138e8_60%,#d64dbb)] text-white shadow-[0_12px_24px_-12px_rgb(113_56_232/0.8)]" aria-hidden="true">
            <Sparkles className="size-5" />
          </span>
          {g.title}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] text-bs-ink-2">{g.subtitle}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid min-w-0 gap-4">
          {quota.limit === 0 ? (
            <p className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f4f0fe] px-4 py-3 text-[14px] text-bs-ink ring-1 ring-[#e4dafc]">
              {g.planRequired}
              <Link href="/billing" className="font-semibold text-bs-violet hover:underline">
                {t.call.upgrade}
              </Link>
            </p>
          ) : (
            quota.remaining <= 0 && <FormAlert message={format(g.limitReached, { n: quota.limit })} />
          )}
          <GeneratorForm
            labels={g}
            directions={CALL_DIRECTIONS.map((d) => ({ value: d, label: t.enums.direction[d] }))}
            levels={DIFFICULTIES.map((d) => ({ value: d, label: t.enums.difficulty[d] }))}
            languages={LOCALES.map((l) => ({ value: l, label: t.enums.language[l] }))}
            families={{ outbound: familiesFor('outbound').map(option), inbound: familiesFor('inbound').map(option), all: FAMILIES.map(option) }}
            initial={initial}
            profile={{ offer: profile.offerName ?? '', customer: profile.idealCustomer ?? '' }}
          />
        </div>

        <aside className="grid min-w-0 content-start gap-4" aria-label={g.recentTitle}>
          <div className="bs-card bs-enter min-w-0 p-5">
            <p className="text-[13px] font-semibold text-bs-ink-2">{g.quotaTitle}</p>
            <p className="mt-1 text-[28px] leading-none font-bold tracking-[-0.02em] text-bs-ink">
              {quota.remaining}
              <span className="text-[15px] font-semibold text-bs-ink-2"> / {quota.limit}</span>
            </p>
            <div
              className="mt-3 h-1.5 rounded-full bg-[#ececf4]"
              role="meter"
              aria-label={format(g.remaining, { n: quota.remaining, limit: quota.limit })}
              aria-valuemin={0}
              aria-valuemax={quota.limit}
              aria-valuenow={quota.remaining}
            >
              <div className="h-1.5 rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" style={{ width: `${100 - usedShare}%` }} />
            </div>
            <p className="mt-2.5 text-[12.5px] text-bs-ink-2">{g.quotaHint}</p>
          </div>

          <div className="bs-card bs-enter min-w-0 space-y-3 p-5">
            <h2 className="text-[15px] font-semibold text-bs-ink">{g.recentTitle}</h2>
            {recent.length === 0 ? (
              <p className="text-[13.5px] text-bs-ink-2">{g.recentEmpty}</p>
            ) : (
              <ul className="space-y-1">
                {recent.map((scenario) => {
                  const prospect = prospects.get(scenario.id);
                  return (
                    <li key={scenario.id}>
                      <Link
                        href={`/scenarios/${scenario.id}`}
                        className="-mx-2 flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-bs-soft focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none"
                      >
                        {prospect?.face ? (
                          <ProspectAvatar face={prospect.face} size={36} />
                        ) : (
                          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f1ecfe] text-bs-violet" aria-hidden="true">
                            <Sparkles className="size-4" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold text-bs-ink">{scenario.title}</span>
                          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-bs-ink-2">
                            {scenario.direction === 'inbound' ? (
                              <PhoneIncoming className="size-3 shrink-0 text-[#b03a98]" aria-hidden="true" />
                            ) : (
                              <PhoneOutgoing className="size-3 shrink-0 text-bs-blue" aria-hidden="true" />
                            )}
                            <span className="sr-only">{t.enums.direction[scenario.direction === 'inbound' ? 'inbound' : 'outbound']} ·</span>
                            <span className="truncate">
                              {t.enums.family[scenario.family as Family]} ·{' '}
                              <span className={`font-semibold ${LEVEL_TONE[scenario.difficulty as Difficulty] ?? ''}`}>{t.enums.difficulty[scenario.difficulty as Difficulty]}</span>
                            </span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {personal.length > 0 && (
              <Link href="/scenarios?scope=mine" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-bs-blue hover:underline">
                {g.seeAll} <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>

          <p className="bs-enter flex min-w-0 items-start gap-2.5 rounded-2xl bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)] p-4 text-[13px] leading-relaxed text-bs-ink ring-1 ring-[#e7e3fb]">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-bs-violet" aria-hidden="true" /> {g.alwaysNew}
          </p>
        </aside>
      </div>
    </div>
  );
}
