import type { Locale, Manners, Personality } from '../domain.ts';
import { guessGender } from '../voice/gender.ts';
import { prospectKey } from '../voice/prospect-key.ts';
import { autoAvatarId, getAvatar, isAvatarId } from './catalog.ts';
import { agesForRole, DEFAULT_GENDER, outfitFor, restMood, type ProspectLook } from './situation.ts';

export type AvatarProspect = {
  name: string;
  role: string;
  company?: string;
  personality: Personality;
  manners?: Manners;
  // Visage choisi dans le scénario (1 à 2000) ; sans lui, un visage attribué d'après le prénom et le poste.
  avatarId?: number;
};

// Visage du prospect : celui du scénario, sinon le sien, toujours le même pour le même prospect (même clé que sa
// voix et sa mémoire des appels), du genre de sa voix et d'un âge plausible pour son poste.
export function prospectAvatarId(language: Locale, prospect: Pick<AvatarProspect, 'name' | 'role' | 'company' | 'avatarId'>): number {
  if (isAvatarId(prospect.avatarId)) return prospect.avatarId;
  const gender = guessGender(prospect.name) ?? DEFAULT_GENDER;
  return autoAvatarId(prospectKey(language, prospect), gender, agesForRole(prospect.role));
}

export function prospectLook(language: Locale, prospect: AvatarProspect, industry?: string): ProspectLook {
  const avatar = getAvatar(prospectAvatarId(language, prospect));
  return { avatar, outfit: outfitFor(avatar, prospect.role, industry, prospect.company), mood: restMood(prospect.personality, prospect.manners) };
}
