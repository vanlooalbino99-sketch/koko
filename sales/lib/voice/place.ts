// Pays du prospect, pour lui donner l'accent de chez lui : un directeur des opérations de Dakar parle français
// avec l'accent d'Afrique de l'Ouest, une fondatrice de Lagos l'anglais du Nigeria. Sans lieu reconnu, le prospect
// garde l'accent par défaut de sa langue (France pour le français, États-Unis ou Royaume-Uni pour l'anglais).
// « africa » : un pays d'Afrique sans voix propre (accent d'Afrique de l'Ouest ou centrale, le plus souvent).
export type Place = 'ng' | 'gh' | 'ke' | 'za' | 'africa';

// Noms sans accents ni majuscules (voir plain) : le \b de JavaScript ne reconnaît pas les lettres accentuées.
const PLACES: [Place, RegExp][] = [
  ['ng', /\b(nigeria|nigerian|nigeriane?|lagos|abuja|ibadan|port harcourt|kano|enugu)\b/],
  ['gh', /\b(ghana|ghanaian|ghaneenne?|accra|kumasi|takoradi)\b/],
  ['ke', /\b(kenya|kenyan|kenyane?|nairobi|mombasa|kisumu|nakuru|eldoret)\b/],
  ['za', /\b(south africa|south african|afrique du sud|sud-africaine?|johannesburg|cape town|durban|pretoria|soweto)\b/],
  [
    'africa',
    /\b(senegal|senegalaise?|dakar|thies|touba|ziguinchor|abidjan|cote d'ivoire|ivoirienne?|yamoussoukro|bouake|cameroun|cameroon|camerounaise?|douala|yaounde|bamako|malienne?|ouagadougou|burkina faso|niamey|lome|togolaise?|cotonou|porto-novo|beninoise?|conakry|guineenne?|libreville|gabonaise?|brazzaville|kinshasa|lubumbashi|congolaise?|rdc|kigali|rwanda|bujumbura|burundi|antananarivo|madagascar|malgache|nouakchott|n'djamena|tchad|bangui|kampala|ouganda|uganda|dar es salaam|tanzanie|tanzania|addis-abeba|addis ababa|ethiopie|ethiopia)\b/,
  ],
];

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’`]/g, "'");

function placeIn(text: string): Place | null {
  const t = plain(text);
  for (const [place, re] of PLACES) if (re.test(t)) return place;
  return null;
}

// Lieu du prospect : sa société et son profil public d'abord (là où il vit et travaille), puis le contexte de
// l'appel seulement s'ils ne disent rien (le contexte peut citer un fournisseur ou un client lointain).
export function prospectPlace(content: { context?: string; prospect: { company?: string; publicProfile?: string } }): Place | null {
  return placeIn(`${content.prospect.company ?? ''} | ${content.prospect.publicProfile ?? ''}`) ?? placeIn(content.context ?? '');
}

// Lieu d'une voix d'après son accent ElevenLabs (« fr-african », « en-nigerian »…) ; null : accent par défaut.
export function voicePlace(accent: string | null | undefined): Place | null {
  const a = plain(accent ?? '');
  if (/nigeria/.test(a)) return 'ng';
  if (/ghana/.test(a)) return 'gh';
  if (/kenya/.test(a)) return 'ke';
  if (/south[- ]?africa/.test(a)) return 'za';
  if (/africa/.test(a) && !/american/.test(a)) return 'africa';
  return null;
}
