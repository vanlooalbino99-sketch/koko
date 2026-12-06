import { z } from 'zod';
import { isOneOf, LOCALES, MANNERS, PERSONALITIES } from '../domain.ts';
import { prospectLook } from './prospect.ts';
import type { AvatarLook } from './situation.ts';

// Champs du prospect utiles au visage, lus dans le contenu JSON d'une version (listes, rapport). Les comportements
// cachés ne sont pas lus.
const StoredProspect = z.object({
  name: z.string(),
  role: z.string(),
  company: z.string().optional(),
  personality: z.enum(PERSONALITIES),
  manners: z.enum(MANNERS).optional(),
  avatarId: z.number().int().optional(),
});

// Visage à afficher en image (/api/avatars) ; null si le contenu est illisible (ancienne version abîmée).
export function lookFromStored(language: string, prospect: unknown, industry?: string): AvatarLook | null {
  const parsed = StoredProspect.safeParse(prospect);
  if (!parsed.success || !isOneOf(LOCALES, language)) return null;
  const look = prospectLook(language, parsed.data, industry);
  return { id: look.avatar.id, outfit: look.outfit, mood: look.mood };
}
