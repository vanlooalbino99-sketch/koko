import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { updateScenarioAction } from '@/app/actions/scenarios';
import { scenarioFormProps, valuesFrom } from '@/components/scenarios/form-props';
import { ScenarioForm } from '@/components/scenarios/scenario-form';
import { resolveFaceIds } from '@/lib/avatars/assign';
import { faceRequest } from '@/lib/avatars/prospect';
import type { Locale } from '@/lib/domain';
import { getDb } from '@/lib/server/db';
import type { ScenarioContent } from '@/lib/scenarios/content';
import { getScenario } from '@/lib/scenarios/service';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { listVoices } from '@/lib/voice/catalog';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.form.editTitle };
}

export default async function EditScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { auth } = await requireOnboarded();
  const { t } = await getI18n();
  const db = await getDb();
  const detail = await getScenario(db, auth, (await params).id);
  // Seuls les scénarios privés de l'organisation, pour un rôle autorisé (qui voit alors le contenu complet).
  if (!detail || !detail.canEdit || !detail.showsHidden) notFound();
  const content = detail.content as ScenarioContent;
  // Photo automatique du prospect (même avec une photo choisie : le bouton « Automatique » la montre).
  const request = faceRequest(detail.scenario.language as Locale, content.prospect, content.context, detail.scenario.organizationId);
  const [autoFace] = await resolveFaceIds(db, [{ ...request, chosen: null }]);
  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <div>
        <h1 className="font-display text-[32px] leading-[1.04] font-bold tracking-[-0.038em] text-balance text-bs-ink sm:text-[42px]">{t.form.editTitle}</h1>
        <p className="mt-1.5 text-[15px] text-bs-ink-2">{t.form.editSubtitle}</p>
      </div>
      <ScenarioForm
        action={updateScenarioAction}
        id={detail.scenario.id}
        initial={valuesFrom(detail.scenario, content)}
        voices={await listVoices()}
        face={{ key: request.key, face: autoFace! }}
        {...scenarioFormProps(t)}
      />
    </div>
  );
}
