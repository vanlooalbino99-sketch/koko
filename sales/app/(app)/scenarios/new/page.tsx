import type { Metadata } from 'next';
import { createScenarioAction } from '@/app/actions/scenarios';
import { emptyValues, scenarioFormProps } from '@/components/scenarios/form-props';
import { ScenarioForm } from '@/components/scenarios/scenario-form';
import { FormAlert } from '@/components/ui/field';
import { can } from '@/lib/domain';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { listVoices } from '@/lib/voice/catalog';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.form.newTitle };
}

export default async function NewScenarioPage() {
  const { auth, profile } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const initial = {
    ...emptyValues(locale),
    'offer.name': profile.offerName ?? '',
    'offer.description': profile.offerDescription ?? '',
    'offer.price': profile.averageDeal ?? '',
  };
  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <div>
        <h1 className="font-display text-[32px] leading-[1.04] font-bold tracking-[-0.038em] text-balance text-bs-ink sm:text-[42px]">{t.form.newTitle}</h1>
        <p className="mt-1.5 text-[15px] text-bs-ink-2">{t.form.newSubtitle}</p>
      </div>
      {can(auth.role, 'scenario:create') ? (
        <ScenarioForm action={createScenarioAction} initial={initial} voices={await listVoices()} {...scenarioFormProps(t)} />
      ) : (
        <FormAlert message={t.form.forbidden} />
      )}
    </div>
  );
}
