import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Archive, ArrowLeft, EyeOff, Lock, Mic, Pencil, Phone, PhoneIncoming, PhoneOutgoing, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { archivePersonalScenarioAction } from '@/app/actions/generate';
import { archiveScenarioAction } from '@/app/actions/scenarios';
import { ProspectAvatar } from '@/components/avatars/prospect-avatar';
import { GenerateButton } from '@/components/scenarios/generate-button';
import { DifficultyBadge } from '@/components/scenarios/scenario-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { FormAlert } from '@/components/ui/field';
import { storedFaceId } from '@/lib/avatars/assign';
import { personaOf } from '@/lib/avatars/personas';
import { getDb } from '@/lib/server/db';
import { SKILLS, type DecisionPower, type Family, type Personality } from '@/lib/domain';
import { format } from '@/lib/i18n';
import { getScenario } from '@/lib/scenarios/service';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { voiceProviderFromEnv } from '@/lib/voice/provider';
import { ConfirmButton } from './confirm-button';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; generated?: string }> };

// Choix d'un scénario généré, repris par « Générer un autre » (mêmes choix, nouveau tirage) et « Changer les choix ».
function requestFields(request: Record<string, string | undefined> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(request ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length > 0));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { auth } = await requireOnboarded();
  const detail = await getScenario(await getDb(), auth, (await params).id);
  return { title: detail?.scenario.title };
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-2">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2 text-sm">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-bs-violet" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-[11px] font-semibold tracking-[0.08em] text-bs-ink-2 uppercase">{title}</h3>
      <div className="text-sm leading-relaxed">{children}</div>
    </div>
  );
}

export default async function ScenarioPage({ params, searchParams }: Props) {
  const { auth } = await requireOnboarded();
  const { t } = await getI18n();
  const s = t.scenarios;
  const db = await getDb();
  const detail = await getScenario(db, auth, (await params).id);
  if (!detail) notFound();
  const { scenario, content } = detail;
  const face = await storedFaceId(db, scenario.language, content.prospect, content.context, scenario.organizationId);
  const persona = personaOf(content.prospect.personality);
  const { saved, generated } = await searchParams;
  // Écrit pour la personne (inscription ou bouton « Générer ») : elle peut le retirer, pas le modifier.
  const mine = scenario.generatedFor === auth.user.id;
  const fields = requestFields(scenario.generation?.request);
  const weights = content.skillWeights as Record<string, number | undefined>;
  const voiceReady = voiceProviderFromEnv() !== null;

  return (
    <div className="grid gap-6">
      <Link href="/scenarios" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> {t.nav.scenarios}
      </Link>
      {saved === 'created' && <FormAlert tone="success" message={s.created} />}
      {saved === 'updated' && <FormAlert tone="success" message={s.updated} />}
      {generated === '1' && mine && (
        <div className="bs-enter flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e4dafc] bg-[linear-gradient(120deg,#f3f0ff,#fbf2fb)] p-4 sm:p-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#3457f5,#7138e8_60%,#d64dbb)] text-white" aria-hidden="true">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0">
              <p role="status" className="text-[15px] font-semibold text-bs-ink">
                {t.generate.newTitle}
              </p>
              <p className="mt-0.5 text-[13.5px] text-bs-ink-2">{t.generate.newText}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <GenerateButton label={t.generate.another} pendingLabel={t.generate.generating} fields={fields} tone="secondary" />
            <Link href={`/scenarios/generate${Object.keys(fields).length ? `?${new URLSearchParams(fields)}` : ''}`} className="bs-btn bs-btn-secondary">
              <SlidersHorizontal className="size-4" aria-hidden="true" /> {t.generate.changeChoices}
            </Link>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-[#dfe5ff] bg-[#eef1ff] font-semibold text-bs-blue">
              {t.enums.family[scenario.family as Family]}
            </Badge>
            <DifficultyBadge difficulty={scenario.difficulty} t={t} />
            <Badge variant="outline" className={scenario.direction === 'inbound' ? 'border-[#f3d5ec] bg-[#fdf0f9] font-semibold text-[#b03a98]' : 'border-[#dfe5ff] bg-white font-semibold text-bs-blue'}>
              {scenario.direction === 'inbound' ? <PhoneIncoming aria-hidden="true" /> : <PhoneOutgoing aria-hidden="true" />}{' '}
              {t.enums.direction[scenario.direction === 'inbound' ? 'inbound' : 'outbound']}
            </Badge>
            {mine ? (
              <Badge variant="outline" className="border-[#f3d5ec] bg-[#fdf0f9] font-semibold text-[#b03a98]">
                <Sparkles aria-hidden="true" /> {s.badgeForYou}
              </Badge>
            ) : (
              <Badge variant="outline" className={detail.isPrivate ? 'border-[#e4dafc] bg-[#f4f0fe] font-semibold text-bs-violet' : 'border-bs-line bg-white text-bs-ink-2'}>
                {detail.isPrivate && <Lock aria-hidden="true" />} {detail.isPrivate ? s.badgePrivate : s.badgeCatalog}
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">
              {format(s.version, { n: detail.version })} · {t.enums.language[scenario.language as 'fr' | 'en']} ·{' '}
              {format(s.estimated, { n: scenario.estimatedMinutes })}
            </span>
          </div>
          <h1 className="mt-3 text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink sm:text-[32px]">{scenario.title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-bs-ink-2">{scenario.summary}</p>
        </div>
        {detail.canEdit && (
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href={`/scenarios/${scenario.id}/edit`}>
                <Pencil /> {t.common.edit}
              </Link>
            </Button>
            <form action={archiveScenarioAction}>
              <input type="hidden" name="id" value={scenario.id} />
              <ConfirmButton message={s.archiveConfirm}>
                <Archive /> {s.archive}
              </ConfirmButton>
            </form>
          </div>
        )}
        {mine && scenario.status === 'active' && (
          <form action={archivePersonalScenarioAction}>
            <input type="hidden" name="id" value={scenario.id} />
            <ConfirmButton message={t.generate.removeConfirm} variant="outline">
              <Trash2 /> {t.generate.remove}
            </ConfirmButton>
          </form>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          <Card className="grid gap-5">
            <Block title={s.objective}>{content.objective}</Block>
            {content.context && <Block title={s.context}>{content.context}</Block>}
            <div className="grid gap-5 sm:grid-cols-2">
              <Block title={s.need}>{content.need}</Block>
              <Block title={s.budget}>{content.budget}</Block>
            </div>
          </Card>
          <Card className="grid gap-5 sm:grid-cols-2">
            <Block title={s.objections}>
              <List items={content.objections} />
            </Block>
            <Block title={s.successCriteria}>
              <List items={content.successCriteria} />
            </Block>
            {content.constraints.length > 0 && (
              <Block title={s.constraints}>
                <List items={content.constraints} />
              </Block>
            )}
          </Card>
          {'hiddenFacts' in content && (
            <Card className="grid gap-5 border-[#f6dcc8] bg-[#fff8f2]">
              <div className="flex items-start gap-3">
                <EyeOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                <div>
                  <CardTitle>{s.hiddenFacts}</CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">{s.hiddenFactsHint}</p>
                </div>
              </div>
              {content.hiddenFacts.length > 0 && <List items={content.hiddenFacts} />}
              {content.endConditions.length > 0 && (
                <Block title={s.endConditions}>
                  <List items={content.endConditions} />
                </Block>
              )}
            </Card>
          )}
        </div>

        <div className="grid content-start gap-4">
          <Card className="grid gap-4 border-[#e7e3fb] bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)]">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-[linear-gradient(135deg,#3457f5,#7138e8)] text-white shadow-[0_10px_20px_-10px_rgb(52_87_245/0.7)]">
                <Mic className="size-5" aria-hidden="true" />
              </span>
              <CardTitle>{s.startTitle}</CardTitle>
            </div>
            <p className="text-sm text-muted-foreground">{voiceReady ? s.startText : t.call.notConfigured}</p>
            {scenario.status === 'active' &&
              (voiceReady ? (
                <Button asChild size="lg">
                  <Link href={`/scenarios/${scenario.id}/call`}>
                    <Phone /> {t.call.start}
                  </Link>
                </Button>
              ) : (
                // Sans clé, l'écran d'appel reste visible : il explique pourquoi l'appel ne peut pas démarrer.
                <Button asChild size="lg" variant="outline">
                  <Link href={`/scenarios/${scenario.id}/call`}>
                    <Phone /> {t.call.preview}
                  </Link>
                </Button>
              ))}
          </Card>
          <Card className="grid gap-4">
            <CardTitle>{s.prospect}</CardTitle>
            <div className="flex items-center gap-4">
              {face ? <ProspectAvatar face={face} size={72} /> : null}
              <div className="min-w-0">
                <p className="font-medium">{content.prospect.name}</p>
                <p className="text-sm text-muted-foreground">
                  {content.prospect.role} · {content.prospect.company}
                  {content.prospect.companySize && ` · ${content.prospect.companySize}`}
                </p>
              </div>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">{s.personality}</dt>
              <dd className="text-right">{t.enums.personality[content.prospect.personality as Personality]}</dd>
              {persona && (
                <>
                  <dt className="text-muted-foreground">{s.persona}</dt>
                  <dd className="text-right">{t.enums.prospectPersona[persona]}</dd>
                </>
              )}
              <dt className="text-muted-foreground">{s.decisionPower}</dt>
              <dd className="text-right">{t.enums.decisionPower[content.prospect.decisionPower as DecisionPower]}</dd>
              <dt className="text-muted-foreground">{s.manners}</dt>
              <dd className="text-right">{t.enums.manners[content.prospect.manners ?? 'standard']}</dd>
            </dl>
            {/* Comportements : seuls les auteurs les reçoivent (publicContent les retire pour l'apprenant). */}
            {content.prospect.traits && content.prospect.traits.length > 0 && (
              <div className="grid gap-2">
                <p className="text-sm font-medium">{s.traits}</p>
                <ul className="flex flex-wrap gap-2">
                  {content.prospect.traits.map((trait) => (
                    <li key={trait} className="rounded-full border border-bs-line bg-bs-soft px-2.5 py-1 text-xs font-medium">
                      {t.enums.trait[trait]}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">{s.traitsHint}</p>
              </div>
            )}
            {content.prospect.publicProfile && <Block title={s.beforeCall}>{content.prospect.publicProfile}</Block>}
          </Card>
          <Card className="grid gap-3">
            <CardTitle>{s.offer}</CardTitle>
            <p className="font-medium">{content.offer.name}</p>
            {content.offer.description && <p className="text-sm text-muted-foreground">{content.offer.description}</p>}
            {content.offer.price && (
              <p className="text-sm">
                <span className="text-muted-foreground">{s.price} : </span>
                {content.offer.price}
              </p>
            )}
          </Card>
          <Card className="grid gap-3">
            <CardTitle>{s.skills}</CardTitle>
            <ul className="grid gap-2">
              {SKILLS.filter((k) => (weights[k] ?? 0) > 0).map((k) => (
                <li key={k} className="grid gap-1">
                  <div className="flex justify-between text-sm">
                    <span>{t.enums.skill[k]}</span>
                    <span className="text-xs text-muted-foreground">{format(s.weight, { n: weights[k]! })}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#ececf4]">
                    <div className="h-1.5 rounded-full bg-[linear-gradient(90deg,#3457f5,#7138e8)]" style={{ width: `${(weights[k]! / 5) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
