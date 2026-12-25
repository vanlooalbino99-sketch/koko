import type { Locale } from '../domain.ts';

export type ProspectProfile = { name: string; role?: string; company?: string };

// Identité stable d'un prospect (langue, nom et société, sans accents ni majuscules) : la même pour sa voix, son
// visage et ses souvenirs des appels. Sans dépendance au serveur, pour que le formulaire de scénario montre le
// visage attribué pendant la saisie.
export function prospectKey(language: Locale, prospect: ProspectProfile): string {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
  return `${language}:${norm(prospect.name)}|${norm(prospect.company ?? '')}`.slice(0, 300);
}
