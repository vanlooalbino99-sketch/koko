'use server';

import { redirect } from 'next/navigation';
import { getDb } from '@/lib/server/db';
import { echo, fieldErrorsFrom, type FormState } from '@/lib/forms';
import { getProfile, OnboardingSchema, saveProfile } from '@/lib/profile/service';
import { generatePersonalScenarios, hasPersonalScenarios, profileSignature } from '@/lib/scenarios/personalized';
import { demoFormError, getI18n, requireAuth } from '@/lib/server/context';

export async function saveOnboardingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const blocked = await demoFormError(formData);
  if (blocked) return blocked;
  const auth = await requireAuth();
  const { t, locale } = await getI18n();
  const parsed = OnboardingSchema.safeParse({
    persona: formData.get('persona'),
    experience: formData.get('experience'),
    goals: formData.getAll('goals'),
    offerName: formData.get('offerName') ?? '',
    offerDescription: formData.get('offerDescription') ?? '',
    idealCustomer: formData.get('idealCustomer') ?? '',
    averageDeal: formData.get('averageDeal') ?? '',
    about: formData.get('about') ?? '',
    callDirection: formData.get('callDirection') ?? undefined,
    organizationName: formData.get('organizationName') ?? '',
  });
  if (!parsed.success) {
    return {
      error: t.common.errorValidation,
      fieldErrors: fieldErrorsFrom(parsed.error, (issue) => (issue.path[0] === 'goals' ? t.onboarding.goalsError : t.common.required)),
      values: echo(formData),
    };
  }
  const db = await getDb();
  const before = await getProfile(db, auth.user.id);
  await saveProfile(db, auth, parsed.data);
  // Scénarios personnalisés : écrits à la première inscription, réécrits quand la description de la personne change.
  // Une erreur ici ne bloque jamais l'accès au tableau de bord.
  if (profileSignature(before, locale) !== profileSignature(parsed.data, locale) || !(await hasPersonalScenarios(db, auth))) {
    await generatePersonalScenarios(db, auth, parsed.data, locale).catch((error) => {
      console.error('[scenarios] scénarios personnalisés non créés', error instanceof Error ? error.message : String(error));
    });
  }
  redirect('/dashboard');
}
