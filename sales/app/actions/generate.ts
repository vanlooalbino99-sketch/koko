'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { echo, fieldErrorsFrom, type FormState } from '@/lib/forms';
import { format } from '@/lib/i18n';
import { archivePersonalScenario, GenerationBusyError, GenerationLimitError, generateScenario, GeneratorRequestSchema } from '@/lib/scenarios/generator';
import { demoFormError, getI18n, refuseInDemo, requireOnboarded } from '@/lib/server/context';
import { getDb } from '@/lib/server/db';
import { allow } from '@/lib/server/limits';

function text(formData: FormData, key: string, fallback = '') {
  const v = formData.get(key);
  return typeof v === 'string' ? v : fallback;
}

// Bouton « Générer » : un clic (tout au hasard) ou le générateur guidé (type d'appel, niveau, objectif, offre, client,
// situation). Le nouveau scénario s'ouvre aussitôt, prêt à être appelé.
export async function generateScenarioAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const blocked = await demoFormError(formData);
  if (blocked) return blocked;
  const { auth, profile } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const g = t.generate;
  const parsed = GeneratorRequestSchema.safeParse({
    language: text(formData, 'language', 'auto'),
    direction: text(formData, 'direction', 'random'),
    difficulty: text(formData, 'difficulty', 'random'),
    family: text(formData, 'family', 'random'),
    offer: text(formData, 'offer'),
    customer: text(formData, 'customer'),
    situation: text(formData, 'situation'),
  });
  if (!parsed.success) {
    return { error: t.common.errorValidation, fieldErrors: fieldErrorsFrom(parsed.error, () => g.tooLong), values: echo(formData) };
  }
  if (!(await allow('scenarioGenerate', auth.user.id))) return { error: g.tooFast, values: echo(formData) };
  let id: string;
  try {
    ({ id } = await generateScenario(await getDb(), auth, profile, parsed.data, locale));
  } catch (err) {
    if (err instanceof GenerationLimitError) {
      // Offre sans génération (Free, Starter) : on dit quelle offre l'inclut, pas « 0 scénarios en 24 heures ».
      const message = err.scope === 'platform' ? g.platformLimit : err.limit === 0 ? g.planRequired : format(g.limitReached, { n: err.limit });
      return { error: message, values: echo(formData) };
    }
    if (err instanceof GenerationBusyError) return { error: g.busy, values: echo(formData) };
    console.error('[scenarios] génération à la demande impossible', err instanceof Error ? err.message : String(err));
    return { error: g.failed, values: echo(formData) };
  }
  revalidatePath('/dashboard');
  revalidatePath('/scenarios');
  redirect(`/scenarios/${id}?generated=1`);
}

// Retirer un scénario écrit pour soi : il quitte « Créés pour vous », l'historique de ses appels reste.
export async function archivePersonalScenarioAction(formData: FormData) {
  await refuseInDemo();
  const { auth } = await requireOnboarded();
  await archivePersonalScenario(await getDb(), auth, text(formData, 'id'));
  revalidatePath('/dashboard');
  revalidatePath('/scenarios');
  redirect('/scenarios?scope=mine&saved=removed');
}
