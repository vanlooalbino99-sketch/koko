import type { FaceAge, FaceGender } from './faces.ts';

// Ce que le poste du prospect dit de son visage : un âge plausible. Rien ici ne lit les comportements cachés
// (bavard, bluffe…) : le visage n'en dit pas plus que la fiche que l'apprenant voit.

// Mot entier, accents compris : le \b de JavaScript ignore les lettres accentuées (« Électricien », « Associé »).
function words(...alternatives: string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}

const SENIOR = words(
  'pdg', 'ceo', 'cfo', 'coo', 'cto', 'cmo', 'dg', 'daf', 'drh', 'directeur', 'directrice', 'director', 'pr[ée]sident(e)?',
  'vice-pr[ée]sident(e)?', '(co-?)?fondat(eur|rice)', '(co-?)?founder', 'g[ée]rant(e)?', 'dirigeant(e)?', 'owner', 'associ[ée]e?', 'partner',
  'vp', 'head', 'chief', 'patron(ne)?', 'general manager',
);
const JUNIOR = words('stagiaire', 'interns?', 'junior', 'alternant(e)?', 'apprenti(e)?', '[ée]tudiant(e)?', 'students?', 'assistant(e)?');

// Âges plausibles d'après le poste : un dirigeant n'a pas vingt ans, un stagiaire n'en a pas soixante.
export function agesForRole(role: string): readonly FaceAge[] | null {
  if (JUNIOR.test(role)) return ['young'];
  if (SENIOR.test(role)) return ['adult', 'senior'];
  return null;
}

// Genre par défaut d'un prénom inconnu : le même que celui de la voix (masculine par défaut).
export const DEFAULT_GENDER: FaceGender = 'male';
