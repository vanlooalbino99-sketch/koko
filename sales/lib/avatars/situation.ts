import type { Manners, Personality } from '../domain.ts';
import type { Tone } from '../voice/emotion.ts';
import type { Avatar, AvatarAge, AvatarGender } from './catalog.ts';
import type { Mood, Outfit } from './render.ts';

// Situation du prospect en image : la tenue de son métier, l'humeur de sa personnalité au repos, puis celle du ton
// qu'il prend pendant l'appel. Rien ici ne lit les comportements cachés (bavard, bluffe…) : le visage n'en dit
// pas plus que la fiche que l'apprenant voit.

// Le poste passe avant le secteur : « Directrice financière » d'une clinique porte un tailleur, pas une blouse.
const OUTFIT_RULES: [RegExp, Outfit][] = [
  [
    /\b(m[ée]decin|docteure?|doctor|infirmi[eè]re?|nurse|pharmacien(ne)?|pharmacist|dentiste|dentist|kin[ée]\w*|v[ée]t[ée]rinaire|veterinar\w*|chirurgien(ne)?|surgeon|sage-femme|midwife|clinique|clinic|h[oô]pital|hospital|ehpad|pharmacie|pharmacy|laboratoire m[ée]dical)\b/i,
    'coat',
  ],
  [
    /\b(cuisini[eè]re?|cook|chef cuisinier|chef de cuisine|restaurat(eur|rice)|restaurant|boulang\w*|p[aâ]tissi\w*|baker\w*|bakery|traiteur|catering|brasserie|bistrot?)\b|\bchef\b(?!\s+(de|d['’]|des|du)\b)/i,
    'chef',
  ],
  [
    /\b(artisan|plombi\w*|plumb\w*|[ée]lectricien(ne)?|electrician|chantier|btp|ma[çc]on(ne)?|menuisi\w*|carpent\w*|couvreur|roofer|m[ée]canicien(ne)?|mechanic|garage|technicien(ne)?|technician|entrep[oô]t|warehouse|usine|factory|ouvri[eè]re?|construction|chauffeur|driver|agricult\w*|farm\w*|paysagiste|landscap\w*|chef d['’]atelier|chef de chantier|conducteur de travaux)\b/i,
    'workwear',
  ],
  [/\b(d[ée]veloppeu(r|se)|developer|dev|devops|startup|start-up|freelance|designer|graphiste|growth|saas|software|logiciel|webmaster|data scientist)\b/i, 'hoodie'],
  [
    /\b(avocat(e)?|lawyer|attorney|notaire|notary|banqu(e|ier|i[eè]re)|bank\w*|daf|cfo|ceo|pdg|dg|pr[ée]sident(e)?|directeur g[ée]n[ée]ral|directrice g[ée]n[ée]rale|managing director|associ[ée]e?|partner|assurances?|insurance|investiss\w*|investment|fonds|fund|family office|private equity|gestion de patrimoine|wealth)\b/i,
    'suit',
  ],
  [
    /\b(commercial(e)?|sales|vente|vendeu(r|se)|agent immobilier|agence immobili[eè]re|immobilier|real estate|magasin|boutique|retail|coach|sport\w*|fitness|salle de sport|gym|concession(naire)?|car dealer|h[oô]tel\w*|camping|tourisme)\b/i,
    'polo',
  ],
  [
    /\b(rh|drh|ressources humaines|hr|human resources|recrut\w*|recruit\w*|enseignant(e)?|teacher|professeur(e)?|formateur|formatrice|trainer|[ée]cole|school|universit[ée]|university|association|ong|ngo|comptable|accountant|expert-comptable|biblioth\w*|librar\w*)\b/i,
    'sweater',
  ],
];

const SENIOR = /\b(pdg|ceo|cfo|coo|cto|dg|daf|drh|directeur|directrice|director|pr[ée]sident(e)?|fondat(eur|rice)|founder|g[ée]rant(e)?|owner|associ[ée]e?|partner|vp|head|chief|patron(ne)?)\b/i;
const JUNIOR = /\b(stagiaire|intern|junior|alternant(e)?|apprenti(e)?|[ée]tudiant(e)?|student|assistant(e)?)\b/i;

// Âges plausibles d'après le poste : un dirigeant n'a pas vingt ans, un stagiaire n'en a pas soixante.
export function agesForRole(role: string): readonly AvatarAge[] | null {
  if (JUNIOR.test(role)) return ['young'];
  if (SENIOR.test(role)) return ['adult', 'senior'];
  return null;
}

export function outfitFor(avatar: Pick<Avatar, 'id' | 'gender' | 'age'>, role: string, industry = ''): Outfit {
  const senior = SENIOR.test(role);
  const byRole = OUTFIT_RULES.find(([re]) => re.test(role))?.[1];
  if (byRole) return byRole;
  // Le secteur habille ceux qui y travaillent ; le directeur d'une clinique, lui, ne porte pas la blouse.
  const byIndustry = OUTFIT_RULES.find(([re]) => re.test(industry))?.[1];
  if (byIndustry && !(senior && byIndustry === 'coat')) return byIndustry;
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
