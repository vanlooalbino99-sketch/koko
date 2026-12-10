import type { FaceGender } from './faces.ts';

// Anciens visages dessinés (1 à 2000) : un scénario enregistré avant les photos peut encore en nommer un. Le numéro
// ne sert plus qu'à garder le genre qui avait été choisi : pair pour une femme, impair pour un homme.
export const LEGACY_AVATAR_COUNT = 2000;

export function legacyAvatarGender(id: unknown): FaceGender | null {
  if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > LEGACY_AVATAR_COUNT) return null;
  return id % 2 === 0 ? 'female' : 'male';
}
