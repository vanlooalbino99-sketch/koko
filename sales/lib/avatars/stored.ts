import { z } from 'zod';
import { isOneOf, LOCALES } from '../domain.ts';
import { faceRequest, type FaceRequest } from './prospect.ts';

// Champs du prospect utiles au visage, lus dans le contenu JSON d'une version (listes, rapport). Les comportements
// cachés ne sont pas lus ; la personnalité, elle, est sur la fiche que voit l'apprenant.
const StoredProspect = z.object({
  name: z.string(),
  role: z.string(),
  company: z.string().optional(),
  publicProfile: z.string().optional(),
  faceId: z.number().int().optional(),
  avatarId: z.number().int().optional(),
  personality: z.string().optional(),
});

// Demande de visage d'un prospect enregistré (avec le contexte de l'appel et l'organisation du scénario, null pour
// le catalogue) ; null si le contenu est illisible (ancienne version abîmée).
export function storedFaceRequest(language: string, prospect: unknown, context?: unknown, scope: string | null = null): FaceRequest | null {
  const parsed = StoredProspect.safeParse(prospect);
  if (!parsed.success || !isOneOf(LOCALES, language)) return null;
  return faceRequest(language, parsed.data, typeof context === 'string' ? context : '', scope);
}
