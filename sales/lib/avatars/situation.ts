import type { Manners, Personality } from '../domain.ts';
import type { Tone } from '../voice/emotion.ts';
import type { Avatar, AvatarAge, AvatarGender } from './catalog.ts';
import type { Mood, Outfit } from './render.ts';

// Situation du prospect en image : la tenue de son métier, l'humeur de sa personnalité au repos, puis celle du ton
// qu'il prend pendant l'appel. Rien ici ne lit les comportements cachés (bavard, bluffe…) : le visage n'en dit
// pas plus que la fiche que l'apprenant voit.

// Mot entier, accents compris : le \b de JavaScript ignore les lettres accentuées (« Électricien », « Associé »).
function words(...alternatives: string[]): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}

// Le poste passe avant le secteur, puis le nom de l'entreprise : « Directrice financière » d'une clinique porte un
// tailleur, pas une blouse.
const OUTFIT_RULES: [RegExp, Outfit][] = [
  [
    words(
      'm[ée]decins?', 'docteure?', 'doctors?', 'infirmi[eè]re?s?', 'nurses?', 'pharmacien(ne)?', 'pharmacist', 'dentiste', 'dentist',
      'kin[ée]\\p{L}*', 'v[ée]t[ée]rinaire', 'veterinar\\p{L}*', 'chirurgien(ne)?', 'surgeon', 'sage-femme', 'midwife', 'cliniques?',
      'clinics?', 'h[oô]pital', 'hospital', 'ehpad', 'pharmacies?', 'pharmacy', 'laboratoire m[ée]dical', '(cabinet|centre) m[ée]dical',
      'medical (center|centre|practice)',
    ),
    'coat',
  ],
  [
    words(
      'cuisini[eè]re?', 'cooks?', 'chef cuisinier', 'chef de cuisine', "chef(?!\\s+(de|des|du)\\s|\\s+d['’])", 'restaurat(eur|rice|ion)',
      'restaurants?', 'boulang\\p{L}*', 'p[aâ]tiss\\p{L}*', 'bakers?', 'bakery', 'traiteurs?', 'catering', 'brasseries?', 'bistrots?',
      'bistros?',
    ),
    'chef',
  ],
  [
    words(
      'artisan(e|s|at|ale)?', 'plomb\\p{L}*', 'plumb\\p{L}*', '[ée]lectricien(ne)?', 'electricians?', '[ée]lectricit[ée]', 'chauffagiste',
      'chauffage', 'heating', 'hvac', 'climatisation', 'chantiers?', 'btp', 'b[aâ]timent', 'building trades?', 'construction',
      'ma[çc]on(ne)?', 'ma[çc]onnerie', 'menuis\\p{L}*', 'carpent\\p{L}*', 'couvreur', 'toiture', 'roof\\p{L}*', 'm[ée]canicien(ne)?',
      'mechanics?', 'm[ée]canique', 'garages?', 'carrosserie', 'body shop', 'r[ée]paration (automobile|auto)', '(auto|car) repair',
      'technicien(ne)?', 'technicians?', 'maintenance', 'entrep[oô]ts?', 'warehouses?', 'usines?', 'factory', 'industrie', 'industriel(le)?',
      'industrial', 'manufactur\\p{L}*', 'ouvri[eè]re?', 'chauffeur', 'drivers?', 'transports?', 'transporteur', 'logistique', 'logistics',
      'haulage', 'trucking', 'livraison', 'd[ée]m[ée]nag\\p{L}*', 'nettoyage', 'cleaning', 'propret[ée]', 'agricult\\p{L}*', 'farm\\p{L}*',
      'paysagiste', 'landscap\\p{L}*', 'espaces verts', 'jardin\\p{L}*', 'gardening', "chef d['’]atelier", 'chef de chantier',
      'conducteur de travaux', 'foreman', 'tradesm[ae]n',
    ),
    'workwear',
  ],
  [
    words(
      'd[ée]veloppeu(r|se)', 'developers?', 'dev', 'devops', 'start-?ups?', 'freelances?', '(ux|ui|web|product|digital|graphic) designer',
      'designer (ux|ui|web|graphique|produit|num[ée]rique)', 'webdesigner', 'graphiste', 'growth', 'saas', 'software', 'logiciels?',
      'webmaster', 'data scientist',
    ),
    'hoodie',
  ],
  [
    words(
      'avocat(e)?', 'lawyer', 'attorney', 'notaire', 'notary', 'banques?', 'banquier', 'banqui[eè]re', 'bank\\p{L}*', 'daf', 'cfo', 'ceo',
      'pdg', 'dg', 'pr[ée]sident(e)?', 'directeur g[ée]n[ée]ral', 'directrice g[ée]n[ée]rale', 'managing director', 'associ[ée]e?',
      'partners?', 'assurances?', 'insurance', 'investiss\\p{L}*', 'investment', 'fonds', 'funds?', 'family office', 'private equity',
      'gestion de patrimoine', 'wealth',
    ),
    'suit',
  ],
  [
    words(
      'commercial(e)?', 'sales', 'ventes?', 'vendeu(r|se)', 'agent immobilier', 'agence immobili[eè]re', 'immobilier', 'real estate',
      'realty', 'magasins?', 'boutiques?', 'retail', 'coach', 'sport\\p{L}*', 'fitness', 'salle de sport', 'gym', 'concession(naire)?',
      'car dealer\\p{L}*', 'h[oô]tel\\p{L}*', 'hospitality', 'camping', 'tourisme', 'tourism',
    ),
    'polo',
  ],
  [
    words(
      'rh', 'drh', 'ressources humaines', 'hr', 'human resources', 'recrut\\p{L}*', 'recruit\\p{L}*', 'enseignant(e)?', 'teachers?',
      'professeur(e)?', 'formateur', 'formatrice', 'trainer', '[ée]coles?', 'schools?', 'universit[ée]', 'university', 'associations?', 'ong',
      'ngo', 'comptables?', 'accountant', 'expert-comptable', 'biblioth\\p{L}*', 'librar\\p{L}*',
    ),
    'sweater',
  ],
];

const SENIOR = words(
  'pdg', 'ceo', 'cfo', 'coo', 'cto', 'cmo', 'dg', 'daf', 'drh', 'directeur', 'directrice', 'director', 'pr[ée]sident(e)?',
  'vice-pr[ée]sident(e)?', '(co-?)?fondat(eur|rice)', '(co-?)?founder', 'g[ée]rant(e)?', 'dirigeant(e)?', 'owner', 'associ[ée]e?', 'partner',
  'vp', 'head', 'chief', 'patron(ne)?', 'general manager',
);
const JUNIOR = words('stagiaire', 'interns?', 'junior', 'alternant(e)?', 'apprenti(e)?', '[ée]tudiant(e)?', 'students?', 'assistant(e)?');
// Ceux qui tiennent leur affaire et en font le métier : le gérant d'une plomberie, la fondatrice d'une start-up.
const OWNER = words('g[ée]rant(e)?', 'patron(ne)?', 'owner', 'artisan(e)?', 'exploitant(e)?', 'dirigeant(e)?', '(co-?)?fondat(eur|rice)', '(co-?)?founder');
// Métiers de bureau : l'acheteuse d'un restaurant ou le comptable d'une usine ne portent pas la tenue du secteur.
const OFFICE = words(
  'achats?', 'acheteu(r|se)', 'buyer', 'procurement', 'purchas\\p{L}*', 'comptab\\p{L}*', 'accountant', 'accounting', 'financ\\p{L}*',
  'contr[ôo]leu(r|se) de gestion', 'marketing', 'communication', 'juriste', 'juridique', 'legal', 'administrati\\p{L}*', 'office manager',
  'assistant(e)? de direction', 'executive assistant', 'rh', 'drh', 'ressources humaines', 'hr', 'human resources', 'informatique', 'dsi',
  'cio',
);
const UNIFORMS: readonly Outfit[] = ['coat', 'chef', 'workwear'];

// Âges plausibles d'après le poste : un dirigeant n'a pas vingt ans, un stagiaire n'en a pas soixante.
export function agesForRole(role: string): readonly AvatarAge[] | null {
  if (JUNIOR.test(role)) return ['young'];
  if (SENIOR.test(role)) return ['adult', 'senior'];
  return null;
}

export function outfitFor(avatar: Pick<Avatar, 'id' | 'gender' | 'age'>, role: string, industry = '', company = ''): Outfit {
  const senior = SENIOR.test(role);
  // Le polo habille les vendeurs et le commerce de terrain, pas leur directeur.
  const byRole = OUTFIT_RULES.find(([re, outfit]) => !(senior && outfit === 'polo') && re.test(role))?.[1];
  if (byRole) return byRole;
  // Le secteur, puis le nom de l'entreprise, habillent ceux qui en font le métier : le gérant d'une plomberie porte la
  // tenue de chantier ; le directeur d'une clinique ou d'une start-up, et l'acheteuse d'un restaurant, non.
  const owner = OWNER.test(role);
  const office = OFFICE.test(role);
  const worn = (outfit: Outfit) => {
    if (outfit === 'polo') return !senior;
    if (outfit === 'hoodie') return owner || !senior;
    if (UNIFORMS.includes(outfit)) return owner || (!senior && !office);
    return true;
  };
  for (const source of [industry, company]) {
    const found = OUTFIT_RULES.find(([re, outfit]) => worn(outfit) && re.test(source))?.[1];
    if (found) return found;
  }
  const female = avatar.gender === 'female';
  if (senior) return female ? (avatar.id % 3 === 0 ? 'blouse' : 'suit') : avatar.id % 4 === 0 ? 'shirt' : 'suit';
  if (JUNIOR.test(role) || avatar.age === 'young') return female ? (['blouse', 'tee', 'sweater'] as const)[avatar.id % 3] : (['tee', 'shirt', 'polo'] as const)[avatar.id % 3];
  return female ? (['blouse', 'blouse', 'sweater', 'shirt'] as const)[avatar.id % 4] : (['shirt', 'shirt', 'sweater', 'polo'] as const)[avatar.id % 4];
}

// Visage au repos, avant que le prospect ne parle : sa personnalité, et la mauvaise humeur d'un prospect insultant.
const PERSONALITY_MOOD: Record<Personality, Mood> = {
  friendly: 'smile',
  busy: 'busy',
  skeptical: 'skeptical',
  undecided: 'doubt',
  analytical: 'neutral',
  price_sensitive: 'doubt',
  loyal_to_competitor: 'skeptical',
};

export function restMood(personality: Personality, manners?: Manners): Mood {
  if (manners === 'abusive') return 'annoyed';
  return PERSONALITY_MOOD[personality] ?? 'neutral';
}

// Visage pendant l'appel : le ton de la dernière réplique du prospect, sinon son visage au repos.
const TONE_MOOD: Record<Tone, Mood> = {
  shouts: 'angry',
  angry: 'annoyed',
  sighs: 'tired',
  laughs: 'laugh',
  rushed: 'busy',
  doubt: 'doubt',
  calm: 'neutral',
};

export function toneMood(tone: Tone | undefined, rest: Mood): Mood {
  return tone ? TONE_MOOD[tone] : rest;
}

export type ProspectLook = { avatar: Avatar; outfit: Outfit; mood: Mood };
// Même chose en abrégé, pour une image servie par /api/avatars.
export type AvatarLook = { id: number; outfit: Outfit; mood: Mood };

// Genre par défaut d'un prénom inconnu : le même que celui de la voix (masculine par défaut).
export const DEFAULT_GENDER: AvatarGender = 'male';
