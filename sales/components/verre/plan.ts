import type { VerreName } from '@/components/verre/icon';
import type { Plan } from '@/lib/billing/plans';

// L'offre grandit : une pousse, un micro, une couronne, une équipe. Même objet sur l'accueil et dans la facturation.
export const PLAN_ICONS: Record<Plan, VerreName> = { free: 'sprout', standard: 'mic', advanced: 'crown', premium: 'users-round' };
