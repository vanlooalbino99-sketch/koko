import type { CallDirection, DecisionPower, Difficulty, Family, Locale, Manners, Personality, Skill, Trait } from '../domain.ts';

// Tirage au sort du cadre d'un scénario généré : sens, niveau, type d'appel, caractère du prospect, comportements et
// rebondissement. Demande du propriétaire (9 décembre 2026) : une génération « en mode aléatoire », « des scénarios
// toujours nouveaux ». Le tirage évite ce que la personne a reçu dernièrement ; Claude écrit ensuite le texte.

export type Rng = () => number;

// Générateur reproductible pour les tests (mulberry32).
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
}

export function weighted<T>(rng: Rng, entries: readonly (readonly [T, number])[]): T {
  const total = entries.reduce((s, [, w]) => s + Math.max(0, w), 0);
  let x = rng() * total;
  for (const [value, w] of entries) {
    x -= Math.max(0, w);
    if (x < 0) return value;
  }
  return entries[entries.length - 1]![0];
}

// ---------------------------------------------------------------------------------------------------------------
// Types d'appel, dans chaque sens. La situation est décrite en anglais pour Claude, comme ses autres consignes.

type FamilyFrame = { minutes: number; weights: Partial<Record<Skill, number>>; angle: string };

export const OUTBOUND_FAMILIES: Record<Family, FamilyFrame> = {
  cold_call: {
    minutes: 6,
    weights: { opening: 5, questioning: 4, needs_discovery: 4, active_listening: 3, closing: 4, clarity: 3 },
    angle:
      'A cold outbound call to a prospect who matches the ideal customer and has never heard of the trainee or the offer. Goal for the trainee: an opener that earns attention, a few questions that reveal a real stake, and a precise next step (a meeting or a demo with a date).',
  },
  discovery: {
    minutes: 8,
    weights: { questioning: 5, needs_discovery: 5, active_listening: 4, reformulation: 4, qualification: 3, closing: 2 },
    angle:
      'A planned discovery call with a prospect who agreed to talk after a first contact (a form, an event, a referral). They describe their situation but stay on the surface. Goal for the trainee: dig until the real need, the stakes and the way they decide are clear, then agree on the next step.',
  },
  qualification: {
    minutes: 7,
    weights: { questioning: 4, qualification: 5, needs_discovery: 4, active_listening: 3, clarity: 3, closing: 3 },
    angle:
      'An outbound call to a lead who showed some interest, but whose budget, timing, decision maker and real need are unknown. Goal for the trainee: qualify honestly without interrogating, then either book a precise next step or politely let go.',
  },
  demo: {
    minutes: 9,
    weights: { value_proposition: 5, clarity: 5, reformulation: 3, active_listening: 3, objection_handling: 3, closing: 3 },
    angle:
      'A call to present the offer to a prospect who asked to see how it works, with specific doubts about their own case. Goal for the trainee: tailor the presentation to their situation instead of reciting features, check that they follow, and get agreement on a trial, an order or a next meeting.',
  },
  objection_handling: {
    minutes: 8,
    weights: { needs_discovery: 4, value_proposition: 4, objection_handling: 5, reformulation: 3, negotiation: 3, closing: 3 },
    angle:
      'A follow-up call to a prospect who showed interest but now raises several objections (price, timing, a cheaper alternative, keeping things as they are). Goal for the trainee: uncover the real blocker behind the stated objections, answer with substance and move to a dated next step.',
  },
  closing: {
    minutes: 9,
    weights: { value_proposition: 4, objection_handling: 4, negotiation: 3, closing: 5, active_listening: 3, silence_management: 3 },
    angle:
      'A decisive call with a prospect who has seen a proposal and must now decide. They hesitate, compare and test the trainee. Goal for the trainee: get a clear yes (signature, order or payment) with a start date, without giving value away.',
  },
  follow_up: {
    minutes: 7,
    weights: { opening: 3, questioning: 4, active_listening: 4, objection_handling: 4, closing: 4, clarity: 3 },
    angle:
      'A follow-up call after a quote, a demo or a meeting: the prospect went quiet or keeps postponing. Goal for the trainee: understand what changed, give a reason to act now and get a firm date for the decision.',
  },
  negotiation: {
    minutes: 9,
    weights: { negotiation: 5, value_proposition: 4, objection_handling: 4, silence_management: 4, closing: 4, active_listening: 3 },
    angle:
      'A negotiation call: the prospect wants the offer but pushes hard on price, terms or extras, sometimes with a competing quote. Goal for the trainee: defend the value, trade each concession for something in return and close on terms that stay profitable.',
  },
  renewal: {
    minutes: 8,
    weights: { active_listening: 5, reformulation: 4, value_proposition: 4, objection_handling: 4, negotiation: 3, closing: 4 },
    angle:
      'A call to an existing customer whose contract or subscription ends soon and who is tempted to stop, downgrade or switch. Goal for the trainee: understand their real experience, fix what went wrong, show the value delivered and secure the renewal (ideally with more).',
  },
};

// Pas d'appel à froid quand c'est le client qui appelle.
export const INBOUND_FAMILIES: Partial<Record<Family, FamilyFrame>> = {
  discovery: {
    minutes: 6,
    weights: { opening: 4, active_listening: 4, questioning: 4, needs_discovery: 5, value_proposition: 3, closing: 3, clarity: 4 },
    angle:
      'An inbound call: a potential customer who matches the ideal customer calls after seeing an ad, the website or a recommendation, with a vague question. Goal for the trainee (the advisor answering): welcome them, understand the real need behind the question, explain the right offer simply and turn the call into a concrete next step (an order, a quote or an appointment).',
  },
  qualification: {
    minutes: 6,
    weights: { questioning: 5, qualification: 5, active_listening: 4, clarity: 3, closing: 3 },
    angle:
      'An inbound call from someone who asks for a price or a quote straight away. Goal for the trainee (the advisor answering): find out whether the caller is a real fit (need, budget, timing, who decides) without sounding like an interrogation, then lead them to the right offer and a next step.',
  },
  demo: {
    minutes: 7,
    weights: { clarity: 5, value_proposition: 4, reformulation: 4, active_listening: 4, needs_discovery: 3, closing: 3 },
    angle:
      'An inbound call from a customer who wants to understand how the offer works for their own case before buying, and who is lost in the options. Goal for the trainee (the advisor answering): explain clearly with the caller\'s own words and examples, check understanding and lead them to a choice.',
  },
  objection_handling: {
    minutes: 8,
    weights: { active_listening: 4, needs_discovery: 4, reformulation: 3, value_proposition: 4, objection_handling: 5, closing: 4 },
    angle:
      'An inbound call: a prospect who already received a quote or a price calls back with doubts (price, commitment, a competitor, fear of choosing wrong). Goal for the trainee (the advisor answering): reassure with substance, handle each hesitation and get a firm decision or a precise next step instead of a polite "I will think about it".',
  },
  closing: {
    minutes: 7,
    weights: { active_listening: 4, value_proposition: 3, objection_handling: 4, closing: 5, clarity: 4 },
    angle:
      'An inbound call from a customer who is almost ready to buy and calls to settle the last details, but one unexpected worry can still make them postpone. Goal for the trainee (the advisor answering): confirm the fit, remove the last doubt and complete the sale (order, booking or payment) during the call.',
  },
  follow_up: {
    minutes: 6,
    weights: { active_listening: 5, reformulation: 4, clarity: 4, objection_handling: 3, closing: 3 },
    angle:
      'An inbound call from a customer chasing an order, a quote or an earlier request that takes longer than expected. Goal for the trainee (the advisor answering): find out exactly where things stand, reassure with a concrete date and, when it fits, move the sale forward.',
  },
  negotiation: {
    minutes: 8,
    weights: { negotiation: 5, value_proposition: 4, objection_handling: 4, silence_management: 3, closing: 4 },
    angle:
      'An inbound call from a customer who wants to buy but asks for a discount, a free extra or better terms, sometimes quoting a competitor. Goal for the trainee (the advisor answering): hold the value, trade any concession for a commitment and close the deal.',
  },
  renewal: {
    minutes: 9,
    weights: { opening: 3, active_listening: 5, reformulation: 4, objection_handling: 5, negotiation: 4, closing: 4 },
    angle:
      'An inbound call from an unhappy existing customer: something went wrong (a delay, a mistake, a bill, a disappointing result) and they call annoyed, ready to cancel or leave for a competitor. Goal for the trainee (the advisor answering): calm them, understand precisely what happened, offer a concrete solution with a date and keep the customer.',
  },
};

export function familiesFor(direction: CallDirection): Family[] {
  return Object.keys(direction === 'inbound' ? INBOUND_FAMILIES : OUTBOUND_FAMILIES) as Family[];
}

export function familyFrame(direction: CallDirection, family: Family): FamilyFrame {
  return (direction === 'inbound' ? INBOUND_FAMILIES[family] : OUTBOUND_FAMILIES[family]) ?? OUTBOUND_FAMILIES[family];
}

// Série de l'inscription : du plus simple au plus exigeant, un type d'appel tiré au sort dans chaque niveau.
export const LEVEL_FAMILIES: Record<CallDirection, Record<Difficulty, Family[]>> = {
  outbound: {
    beginner: ['cold_call', 'discovery', 'qualification'],
    intermediate: ['objection_handling', 'follow_up', 'demo'],
    expert: ['closing', 'negotiation', 'renewal'],
  },
  inbound: {
    beginner: ['discovery', 'demo', 'qualification'],
    intermediate: ['objection_handling', 'follow_up', 'closing'],
    expert: ['renewal', 'negotiation'],
  },
};

// ---------------------------------------------------------------------------------------------------------------
// Rebondissements : ce qui rend chaque appel différent. Le texte anglais va à Claude ; le texte français ou anglais
// sert au modèle de secours (une information cachée de plus).

export type Twist = {
  key: string;
  directions: CallDirection[];
  // Types d'appel où il a du sens ; absent : tous.
  fits?: Family[];
  en: string;
  text: Record<Locale, string>;
};

const BOTH: CallDirection[] = ['outbound', 'inbound'];

export const TWISTS: Twist[] = [
  {
    key: 'competitor_call',
    directions: BOTH,
    en: 'A competitor contacted them a few days ago with a cheaper offer.',
    text: { fr: 'Un concurrent l\'a contacté il y a quelques jours avec une offre moins chère.', en: 'A competitor contacted them a few days ago with a cheaper offer.' },
  },
  {
    key: 'burned_before',
    directions: BOTH,
    en: 'They were let down by a similar provider before and now distrust promises.',
    text: { fr: 'Un prestataire du même genre l\'a déjà déçu : il se méfie des promesses.', en: 'A similar provider let them down before: they distrust promises.' },
  },
  {
    key: 'hard_deadline',
    directions: BOTH,
    en: 'They face a hard deadline within the next two weeks.',
    text: { fr: 'Il a une échéance ferme dans les deux semaines.', en: 'They face a hard deadline within two weeks.' },
  },
  {
    key: 'budget_freeze',
    directions: BOTH,
    en: 'Their budget was just frozen or cut, but the problem is still there.',
    text: { fr: 'Son budget vient d\'être gelé ou réduit, mais le problème reste entier.', en: 'Their budget was just frozen or cut, but the problem remains.' },
  },
  {
    key: 'new_boss',
    directions: BOTH,
    en: 'A new manager or partner just arrived and reviews every expense.',
    text: { fr: 'Un nouveau responsable vient d\'arriver et passe chaque dépense au crible.', en: 'A new manager just arrived and reviews every expense.' },
  },
  {
    key: 'on_the_move',
    directions: BOTH,
    en: 'They take the call between two things (driving, on site, in a shop) and have little time.',
    text: { fr: 'Il prend l\'appel entre deux tâches (en voiture, sur place, en boutique) et a peu de temps.', en: 'They take the call between two tasks (driving, on site, in a shop) and have little time.' },
  },
  {
    key: 'referral',
    directions: BOTH,
    fits: ['cold_call', 'discovery', 'qualification', 'demo', 'objection_handling', 'closing', 'follow_up', 'negotiation'],
    en: 'They were referred by a happy customer and expect special treatment for it.',
    text: { fr: 'Il vient de la part d\'un client satisfait et attend un traitement de faveur.', en: 'A happy customer referred them and they expect special treatment.' },
  },
  {
    key: 'said_no_before',
    directions: ['outbound'],
    fits: ['cold_call', 'discovery', 'qualification', 'follow_up'],
    en: 'They said no six months ago; something important changed since, which they do not mention first.',
    text: { fr: 'Il a dit non il y a six mois ; depuis, quelque chose d\'important a changé, qu\'il ne dit pas d\'emblée.', en: 'They said no six months ago; something important changed since, which they do not mention first.' },
  },
  {
    key: 'not_the_decider',
    directions: BOTH,
    en: 'They are not the real decision maker, but act as if they were at first.',
    text: { fr: 'Ce n\'est pas lui qui décide vraiment, mais il fait comme si au début.', en: 'They are not the real decision maker, but act as if at first.' },
  },
  {
    key: 'partner_must_agree',
    directions: BOTH,
    en: 'A partner, spouse or associate must agree before any decision.',
    text: { fr: 'Un associé ou un conjoint doit être d\'accord avant toute décision.', en: 'A partner or spouse must agree before any decision.' },
  },
  {
    key: 'overwhelmed_growth',
    directions: BOTH,
    en: 'Their activity grows fast and they are overwhelmed: interested but impatient.',
    text: { fr: 'Son activité grandit vite et il est débordé : intéressé, mais impatient.', en: 'Their activity grows fast and they are overwhelmed: interested but impatient.' },
  },
  {
    key: 'lost_key_customer',
    directions: BOTH,
    en: 'They just lost a key customer or employee and are under pressure.',
    text: { fr: 'Il vient de perdre un client ou un salarié clé et il est sous pression.', en: 'They just lost a key customer or employee and are under pressure.' },
  },
  {
    key: 'wrong_expectation',
    directions: BOTH,
    fits: ['cold_call', 'discovery', 'qualification', 'demo', 'objection_handling', 'closing'],
    en: 'They misunderstood the offer (from an ad or a friend) and expect something it does not do.',
    text: { fr: 'Il a mal compris l\'offre (publicité, bouche-à-oreille) et attend quelque chose qu\'elle ne fait pas.', en: 'They misunderstood the offer and expect something it does not do.' },
  },
  {
    key: 'price_seen_online',
    directions: BOTH,
    fits: ['cold_call', 'discovery', 'qualification', 'demo', 'objection_handling', 'negotiation', 'closing'],
    en: 'They saw a price online and find it too expensive before even talking.',
    text: { fr: 'Il a vu un prix en ligne et le trouve trop cher avant même d\'en parler.', en: 'They saw a price online and find it too expensive before even talking.' },
  },
  {
    key: 'three_quotes',
    directions: BOTH,
    fits: ['qualification', 'demo', 'objection_handling', 'negotiation', 'closing', 'follow_up'],
    en: 'They have three quotes on their desk and compare them line by line.',
    text: { fr: 'Il a trois devis sur son bureau et les compare ligne par ligne.', en: 'They have three quotes on their desk and compare them line by line.' },
  },
  {
    key: 'no_time_to_change',
    directions: BOTH,
    en: 'They like the idea but dread the time it takes to change their habits.',
    text: { fr: 'L\'idée lui plaît, mais il redoute le temps qu\'il faudra pour changer ses habitudes.', en: 'They like the idea but dread the time needed to change their habits.' },
  },
  {
    key: 'contract_fear',
    directions: BOTH,
    en: 'They are afraid of being locked in by a long commitment or hidden fees.',
    text: { fr: 'Il a peur d\'être bloqué par un long engagement ou des frais cachés.', en: 'They fear being locked in by a long commitment or hidden fees.' },
  },
  {
    key: 'tech_fear',
    directions: BOTH,
    en: 'They fear it is too complicated for them or their team.',
    text: { fr: 'Il craint que ce soit trop compliqué pour lui ou son équipe.', en: 'They fear it is too complicated for them or their team.' },
  },
  {
    key: 'peak_season',
    directions: BOTH,
    en: 'Their busiest season starts very soon.',
    text: { fr: 'Sa saison la plus chargée commence très bientôt.', en: 'Their busiest season starts very soon.' },
  },
  {
    key: 'internal_disagreement',
    directions: BOTH,
    en: 'Two people on their side disagree about the need.',
    text: { fr: 'Deux personnes de son côté ne sont pas d\'accord sur le besoin.', en: 'Two people on their side disagree about the need.' },
  },
  {
    key: 'bad_review',
    directions: BOTH,
    en: 'They read a bad online review about the trainee\'s company.',
    text: { fr: 'Il a lu un mauvais avis en ligne sur votre entreprise.', en: 'They read a bad online review about your company.' },
  },
  {
    key: 'upsell_chance',
    directions: BOTH,
    fits: ['renewal', 'follow_up', 'negotiation', 'closing'],
    en: 'They are already a customer: there is a real chance to sell them more if the call goes well.',
    text: { fr: 'Il est déjà client : il y a une vraie occasion de lui vendre plus si l\'appel se passe bien.', en: 'They are already a customer: a real chance to sell more if the call goes well.' },
  },
  {
    key: 'late_delivery',
    directions: ['inbound'],
    fits: ['follow_up', 'renewal'],
    en: 'Something they ordered is late and nobody warned them.',
    text: { fr: 'Une commande est en retard et personne ne l\'a prévenu.', en: 'Something they ordered is late and nobody warned them.' },
  },
  {
    key: 'billing_mistake',
    directions: ['inbound'],
    fits: ['follow_up', 'renewal', 'negotiation'],
    en: 'They received a bill with a wrong amount.',
    text: { fr: 'Il a reçu une facture avec un mauvais montant.', en: 'They received a bill with a wrong amount.' },
  },
  {
    key: 'urgent_problem',
    directions: ['inbound'],
    fits: ['discovery', 'qualification', 'closing', 'renewal'],
    en: 'They call with an urgent problem that must be solved today.',
    text: { fr: 'Il appelle pour un problème urgent à régler aujourd\'hui.', en: 'They call with an urgent problem to solve today.' },
  },
];

export function twistByKey(key: string | undefined): Twist | undefined {
  return key ? TWISTS.find((t) => t.key === key) : undefined;
}

export function twistsFor(direction: CallDirection, family: Family): Twist[] {
  return TWISTS.filter((t) => t.directions.includes(direction) && (!t.fits || t.fits.includes(family)));
}

// ---------------------------------------------------------------------------------------------------------------
// Caractère du prospect selon le niveau.

const PERSONALITY_BY_LEVEL: Record<Difficulty, [Personality, number][]> = {
  beginner: [
    ['friendly', 4],
    ['undecided', 2],
    ['analytical', 2],
  ],
  intermediate: [
    ['price_sensitive', 3],
    ['undecided', 2],
    ['analytical', 2],
    ['busy', 2],
    ['loyal_to_competitor', 2],
    ['skeptical', 1],
  ],
  expert: [
    ['skeptical', 3],
    ['busy', 2],
    ['loyal_to_competitor', 2],
    ['price_sensitive', 2],
    ['analytical', 1],
  ],
};

const MANNERS_BY_LEVEL: Record<Difficulty, [Manners, number][]> = {
  beginner: [
    ['polite', 4],
    ['standard', 1],
  ],
  intermediate: [
    ['standard', 3],
    ['polite', 2],
  ],
  expert: [
    ['standard', 4],
    ['polite', 1],
  ],
};

// Comportements humains tirés selon le niveau (au plus 3, jamais deux fois le même).
const TRAITS_BY_LEVEL: Record<Difficulty, { pool: Trait[]; min: number; max: number }> = {
  beginner: { pool: ['chatty', 'joker', 'distracted'], min: 0, max: 1 },
  intermediate: { pool: ['chatty', 'distracted', 'fake_yes', 'bluffer', 'sarcastic', 'suspicious', 'bad_line', 'joker'], min: 1, max: 2 },
  expert: { pool: ['interrupts', 'suspicious', 'bad_day', 'sarcastic', 'bluffer', 'fake_yes', 'distracted'], min: 2, max: 3 },
};

const DECISION_BY_LEVEL: Record<Difficulty, [DecisionPower, number][]> = {
  beginner: [
    ['decider', 3],
    ['influencer', 1],
  ],
  intermediate: [
    ['decider', 2],
    ['influencer', 2],
    ['committee', 1],
  ],
  expert: [
    ['decider', 2],
    ['committee', 2],
    ['influencer', 1],
  ],
};

// Niveau tiré selon l'expérience de la personne : surtout le sien, parfois un cran au-dessus ou en dessous.
const LEVEL_BY_EXPERIENCE: Record<Difficulty, [Difficulty, number][]> = {
  beginner: [
    ['beginner', 5],
    ['intermediate', 4],
    ['expert', 1],
  ],
  intermediate: [
    ['beginner', 2],
    ['intermediate', 5],
    ['expert', 3],
  ],
  expert: [
    ['beginner', 1],
    ['intermediate', 4],
    ['expert', 5],
  ],
};

// ---------------------------------------------------------------------------------------------------------------
// Le tirage.

export type Frame = {
  // Modèle de secours correspondant (sens et niveau).
  key: string;
  direction: CallDirection;
  difficulty: Difficulty;
  family: Family;
  minutes: number;
  personality: Personality;
  decisionPower: DecisionPower;
  manners: Manners;
  traits: Trait[];
  weights: Partial<Record<Skill, number>>;
  angle: string;
  twist?: string;
};

// Ce qui a déjà été écrit pour la personne (le plus récent d'abord) : le tirage s'en écarte.
export type PastFrame = { direction?: string; difficulty?: string; family?: string; personality?: string; twist?: string };

export type FrameChoice = {
  direction?: CallDirection;
  difficulty?: Difficulty;
  family?: Family;
};

function avoidRecent<T>(options: T[], recent: (T | undefined)[]): T[] {
  const seen = new Set(recent.filter((x): x is T => x !== undefined));
  const fresh = options.filter((o) => !seen.has(o));
  return fresh.length ? fresh : options;
}

function sample<T>(rng: Rng, pool: readonly T[], n: number): T[] {
  const left = [...pool];
  const out: T[] = [];
  while (out.length < n && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]!);
  return out;
}

export function frameKey(direction: CallDirection, difficulty: Difficulty): string {
  return `${direction === 'inbound' ? 'in' : 'out'}-${difficulty}`;
}

// Les compétences choisies à l'inscription pèsent au moins 4.
export function withGoals(weights: Partial<Record<Skill, number>>, goals: readonly string[] | null | undefined): Partial<Record<Skill, number>> {
  return { ...weights, ...Object.fromEntries((goals ?? []).map((g) => [g, Math.max(4, weights[g as Skill] ?? 0)])) };
}

export function drawFrame(
  rng: Rng,
  opts: {
    choice?: FrameChoice;
    // Sens que la personne travaille (profil) quand elle ne choisit pas.
    directions: CallDirection[];
    experience?: string | null;
    goals?: readonly string[] | null;
    history?: PastFrame[];
    // Types d'appel permis pour ce niveau (série de l'inscription) ; absent : tous ceux du sens.
    familiesByLevel?: boolean;
  },
): Frame {
  const history = opts.history ?? [];
  const choice = opts.choice ?? {};
  const profiled = opts.directions.length ? opts.directions : (['outbound'] as CallDirection[]);
  // Un type d'appel choisi sans sens choisi : seulement les sens où il existe (l'appel à froid est toujours sortant),
  // même si le profil ne travaille que l'autre sens.
  const fitting = choice.family ? profiled.filter((d) => familiesFor(d).includes(choice.family!)) : profiled;
  const directions = fitting.length ? fitting : (['outbound', 'inbound'] as CallDirection[]).filter((d) => familiesFor(d).includes(choice.family!));
  // Sens : le choix de la personne, sinon celui de son profil, en alternant quand elle travaille les deux.
  const direction =
    choice.direction ??
    weighted(
      rng,
      directions.map((d) => [d, 1 / (1 + history.slice(0, 6).filter((h) => h.direction === d).length)] as const),
    );
  const experience = (['beginner', 'intermediate', 'expert'] as const).find((e) => e === opts.experience) ?? 'intermediate';
  const difficulty = choice.difficulty ?? weighted(rng, LEVEL_BY_EXPERIENCE[experience]);
  // Type d'appel : le choix de la personne (s'il existe dans ce sens), sinon un type absent des derniers scénarios.
  const allowed = opts.familiesByLevel ? LEVEL_FAMILIES[direction][difficulty] : familiesFor(direction);
  const family =
    choice.family && familiesFor(direction).includes(choice.family)
      ? choice.family
      : pick(
          rng,
          avoidRecent(
            allowed,
            history
              .filter((h) => h.direction === direction)
              .slice(0, 3)
              .map((h) => h.family as Family | undefined),
          ),
        );
  const base = familyFrame(direction, family);
  const lastPersonality = history[0]?.personality as Personality | undefined;
  const personalities = PERSONALITY_BY_LEVEL[difficulty].filter(([p]) => p !== lastPersonality);
  const personality = weighted(rng, personalities.length ? personalities : PERSONALITY_BY_LEVEL[difficulty]);
  const traitRule = TRAITS_BY_LEVEL[difficulty];
  const traits = sample(rng, traitRule.pool, traitRule.min + Math.floor(rng() * (traitRule.max - traitRule.min + 1)));
  const twist = pick(
    rng,
    avoidRecent(
      twistsFor(direction, family),
      history.slice(0, 12).map((h) => twistByKey(h.twist)),
    ),
  );
  const decisionPower: DecisionPower = twist.key === 'not_the_decider' ? 'influencer' : weighted(rng, DECISION_BY_LEVEL[difficulty]);
  const minutes = Math.min(12, Math.max(4, base.minutes + (difficulty === 'beginner' ? -1 : difficulty === 'expert' ? 1 : 0)));
  return {
    key: frameKey(direction, difficulty),
    direction,
    difficulty,
    family,
    minutes,
    personality,
    decisionPower,
    manners: weighted(rng, MANNERS_BY_LEVEL[difficulty]),
    traits,
    weights: withGoals(base.weights, opts.goals),
    angle: base.angle,
    twist: twist.key,
  };
}

// Ce qui est gardé avec un scénario généré : le tirage (pour ne pas le refaire) et, pour le bouton « Générer », la
// demande de la personne (pour « Générer un autre » avec les mêmes choix).
export type GenerationRequest = {
  // Langue de l'appel choisie dans le générateur ; absente : la langue de l'interface.
  language?: Locale;
  direction?: CallDirection;
  difficulty?: Difficulty;
  family?: Family;
  offer?: string;
  customer?: string;
  situation?: string;
};

export type GenerationRecord = {
  direction: CallDirection;
  difficulty: Difficulty;
  family: Family;
  personality: Personality;
  twist?: string;
  writer: 'claude' | 'template';
  request?: GenerationRequest;
};
