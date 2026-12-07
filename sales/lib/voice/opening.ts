import { createHash } from 'node:crypto';
import type { Locale } from '../domain.ts';
import type { ScenarioContent, ScenarioMeta } from '../scenarios/content.ts';

// Début de chaque appel : la phrase du prospect quand il décroche, et ce qu'il faisait quand le téléphone a sonné
// (variable {{call_moment}} de sa consigne, qui colore ses premières répliques). Les deux sont tirés à chaque appel
// dans un ordre propre au vendeur et au scénario : pas de répétition tant que la liste n'est pas épuisée, deux
// appels de suite ne commencent jamais pareil. Demande du propriétaire (7 décembre) : « des phrases aléatoires, car
// des fois ils disent un peu la même chose au début ».
// La phrase passe par la surcharge first_message de l'agent (autorisée), le moment par une variable dynamique : un
// seul agent sert tous les vendeurs d'une version de scénario.

export const MOMENT_VARIABLE = 'call_moment';
// Valeur par défaut de la variable dans l'agent (appel lancé sans elle, depuis la console ElevenLabs par exemple).
export const DEFAULT_MOMENT = 'Just before this call, you were at your desk, busy with your own work.';
export const RESUME_MOMENT = 'Just before this call, your call with this seller dropped, and they are calling you back.';

type Who = { firstName: string; company: string | null; cold: boolean };
// null : phrase inutilisable pour ce prospect (pas de société connue).
type Line = (w: Who) => string | null;
type Pool = Record<Locale, Line[]>;

const at = (w: Who, fr: boolean) => (fr ? `${w.firstName} à l'appareil` : `${w.firstName} speaking`);

// Appel à froid : il ne connaît pas le numéro.
const COLD: Pool = {
  fr: [
    () => 'Allô, oui ?',
    () => 'Oui, allô ?',
    () => 'Allô ?',
    () => 'Oui, bonjour ?',
    () => "Allô, oui, j'écoute ?",
    () => 'Allô… oui ?',
    () => 'Oui ? Allô ?',
    (w) => `Oui, ${w.firstName}, j'écoute.`,
    (w) => `Oui, c'est ${w.firstName}, je vous écoute.`,
    (w) => (w.company ? `${w.company}, bonjour.` : null),
    (w) => (w.company ? `Allô, ${w.company}, ${at(w, true)}.` : null),
  ],
  en: [
    () => 'Hello?',
    () => 'Hello, yes?',
    () => 'Yes, hello?',
    () => 'Hello… yes?',
    () => "Hello? Who's calling?",
    (w) => `${at(w, false)}.`,
    (w) => `Hello, ${w.firstName} here.`,
    (w) => `Yeah, hi, it's ${w.firstName}.`,
    (w) => (w.company ? `${w.company}, hello?` : null),
    (w) => (w.company ? `${w.company}, ${at(w, false)}.` : null),
  ],
};

// Prospect déjà en contact (rendez-vous, relance, devis…) : il décroche en disant son nom. Rien sur un rendez-vous
// prévu : une relance arrive sans prévenir, et le contexte du scénario le dit mieux que la première phrase.
const EXPECTED: Pool = {
  fr: [
    (w) => `Allô, ${at(w, true)}.`,
    (w) => `Oui, bonjour, ${at(w, true)}.`,
    (w) => `Oui, allô, c'est ${w.firstName}.`,
    (w) => `${w.firstName}, bonjour. Je vous écoute.`,
    (w) => `Allô, oui, ${w.firstName}, bonjour.`,
    (w) => `Bonjour, ${at(w, true)}. Allez-y.`,
    (w) => `Allô ? Oui, ${w.firstName}, j'écoute.`,
    (w) => (w.company ? `Oui, ${w.firstName}, ${w.company}, bonjour.` : null),
    (w) => (w.company ? `Allô, ${w.firstName}, de chez ${w.company}.` : null),
  ],
  en: [
    (w) => `Hi, ${at(w, false)}.`,
    (w) => `Hello, ${w.firstName} here.`,
    (w) => `Hi, it's ${w.firstName}.`,
    (w) => `${at(w, false)}, hi. Go ahead.`,
    (w) => `Hello, yes, ${w.firstName} here.`,
    (w) => `Hello? Yes, ${at(w, false)}.`,
    (w) => (w.company ? `Hi, ${w.firstName} from ${w.company}.` : null),
  ],
};

// Mauvaise ligne : il est en voiture.
const DRIVING: Pool = {
  fr: [
    (w) => `Allô${w.cold ? ', oui' : `, ${at(w, true)}`} ? Je suis en voiture, hein, je vous entends mal.`,
    () => 'Allô ? Attendez, je suis sur la route… Voilà, je vous écoute.',
    () => 'Oui, allô ? Je conduis, là, ça risque de couper.',
    (w) => `Allô ? Je vous entends mal, je suis en voiture… ${w.cold ? 'Oui ?' : `C'est ${w.firstName}.`}`,
    (w) => `${w.cold ? 'Allô' : `Oui, ${w.firstName}`}, je suis en kit mains libres, parlez fort, hein.`,
  ],
  en: [
    (w) => `Hello${w.cold ? '' : `, ${at(w, false)}`}? I'm driving, the line's not great.`,
    () => "Hello? Hang on, I'm on the road… Okay, go ahead.",
    () => "Yeah, hello? I'm driving, so it might cut out.",
    (w) => `Hello? You're breaking up a bit, I'm in the car… ${w.cold ? 'Yes?' : `It's ${w.firstName}.`}`,
    (w) => `${w.cold ? 'Hello' : `Hi, ${w.firstName}`}, I'm on hands-free, speak up a bit.`,
  ],
};

// Distrait : il finit autre chose en décrochant.
const DISTRACTED: Pool = {
  fr: [
    (w) => `Allô ? … Deux secondes… Oui, ${w.cold ? 'allô' : at(w, true)} ?`,
    () => 'Oui, allô ? Attendez, je finis un truc… Voilà. Oui ?',
    () => "Allô ? … Pardon, j'étais sur autre chose. Je vous écoute.",
    (w) => `Oui ? … Excusez-moi, j'avais un mail à finir. ${w.cold ? 'Allô ?' : `${w.firstName}, oui.`}`,
    (w) => `Allô… attendez, je pose ça… Oui, ${w.cold ? 'je vous écoute' : at(w, true)}.`,
  ],
  en: [
    (w) => `Hello? … Hang on… Yes, ${w.cold ? 'hello' : at(w, false)}?`,
    () => 'Yeah, hello? Hold on, just finishing something… Right. Yes?',
    () => 'Hello? … Sorry, I was on something else. Go ahead.',
    (w) => `Yes? … Sorry, I was in the middle of an email. ${w.cold ? 'Hello?' : `${w.firstName}, yes.`}`,
    (w) => `Hello… hang on, let me put this down… Yes, ${w.cold ? "I'm listening" : at(w, false)}.`,
  ],
};

// Grossier, appel à froid : ça s'entend dès le « Allô ».
const RUDE: Pool = {
  fr: [() => "Ouais, c'est pour quoi ?", () => "Ouais ? Qu'est-ce que c'est ?", () => "Allô ! C'est qui ?", () => 'Ouais, allô, faites vite.', () => 'Quoi encore ? Allô ?'],
  en: [() => 'Yeah, what is it?', () => 'Yeah? What do you want?', () => 'Hello! Who is this?', () => 'Yeah, hello, make it quick.', () => 'What now? Hello?'],
};

// Ce qu'il faisait quand le téléphone a sonné (en anglais, comme la consigne). Le prospect l'adapte à son métier.
const COLD_MOMENTS = [
  'you were answering emails at your desk',
  'you were walking between two meetings',
  'you had come back from lunch',
  'you had hung up on another call',
  'you were checking an invoice that does not add up',
  'you were about to call a supplier back',
  'you were sorting out a small problem with a colleague',
  'you were preparing a quote or a document for a client',
  'you were waiting for an important call and thought this was it',
  "you were going through this week's schedule",
  'you had finished a tense phone call',
  'you were having a coffee and checking your messages',
];
const EXPECTED_MOMENTS = [
  'you had come out of another meeting that ran late',
  'you were at your desk, between two tasks',
  'you were going through your emails',
  'you were finishing an email and your mind is still half on it',
  'you were on another call, which has just ended',
  'you had grabbed a coffee',
  'you were looking over a file for a client',
  'you were talking with a colleague, who has just left your office',
];
const DRIVING_MOMENTS = [
  'you are driving, on hands-free, between two appointments',
  'you are driving back to the office, on hands-free',
  'you are stuck in traffic, on hands-free',
  'you are on the motorway, on hands-free, on your way to a client',
  'you are driving to pick up an order, on hands-free',
  'you have just parked and are still in the car, on hands-free',
];

// Ordre propre à la graine (vendeur et scénario), puis l'appel n° n prend l'élément n de cet ordre : aucune répétition
// tant que la liste n'est pas épuisée, et deux vendeurs n'entendent pas la même suite.
export function rotate<T>(list: readonly T[], seed: string, n: number): T {
  if (list.length === 0) throw new Error('liste vide');
  const score = (i: number) => createHash('sha256').update(`${seed}#${i}`).digest().readUInt32BE(0);
  const order = list.map((_, i) => i).sort((a, b) => score(a) - score(b) || a - b);
  const i = ((Math.trunc(n) % list.length) + list.length) % list.length;
  return list[order[i]!]!;
}

// Texte d'un scénario privé dans une phrase dite : pas de variable ElevenLabs ({{…}}), une seule ligne.
const clean = (text: string) => text.replace(/\{\{/g, '{ {').replace(/\}\}/g, '} }').replace(/\s+/g, ' ').trim().slice(0, 200);

function who(meta: ScenarioMeta, content: ScenarioContent): Who {
  const name = content.prospect.name.trim();
  const company = content.prospect.company?.trim() ?? '';
  return {
    firstName: name.split(/\s+/)[0] || name,
    // Une raison sociale trop longue ne se dit pas en décrochant.
    company: company && company.length <= 40 ? company : null,
    cold: meta.family === 'cold_call',
  };
}

function pool(meta: ScenarioMeta, content: ScenarioContent): Pool {
  const traits = content.prospect.traits ?? [];
  if (traits.includes('bad_line')) return DRIVING;
  if (traits.includes('distracted')) return DISTRACTED;
  if (meta.family === 'cold_call' && content.prospect.manners === 'abusive') return RUDE;
  return meta.family === 'cold_call' ? COLD : EXPECTED;
}

// Toutes les phrases possibles pour ce prospect (tests, et choix de l'appel).
export function openingLines(meta: ScenarioMeta, content: ScenarioContent): string[] {
  const w = who(meta, content);
  return pool(meta, content)
    [meta.language].map((line) => line(w))
    .filter((s): s is string => Boolean(s))
    .map(clean);
}

// Phrase du prospect quand il décroche, pour l'appel n° n (0 : premier appel) de ce vendeur sur ce scénario.
export function openingLine(meta: ScenarioMeta, content: ScenarioContent, seed: string, n: number): string {
  return rotate(openingLines(meta, content), `${seed}:line`, n);
}

// Moment où le téléphone sonne, pour l'appel n° n ; tiré dans un autre ordre que la phrase.
export function callMoment(meta: ScenarioMeta, content: ScenarioContent, seed: string, n: number): string {
  if ((content.prospect.traits ?? []).includes('bad_line')) return `Right now, ${rotate(DRIVING_MOMENTS, `${seed}:moment`, n)}.`;
  return `Just before this call, ${rotate(meta.family === 'cold_call' ? COLD_MOMENTS : EXPECTED_MOMENTS, `${seed}:moment`, n)}.`;
}
