import type { Dictionary } from '../i18n/fr.ts';
import { format } from '../i18n/format.ts';
import { planLimits, type Plan } from './plans.ts';

// Contenu affiché de chaque offre (accueil et page Abonnement) : textes du dictionnaire, nombres de lib/billing/plans.
export function planFeatureList(plan: Plan, t: Dictionary): string[] {
  const limits = planLimits(plan);
  return t.billing.planFeatures[plan].map((f) => format(f, { calls: limits.monthlyCalls ?? 0, minutes: limits.maxCallMinutes }));
}
