import { createHash } from 'node:crypto';
import type { Locale } from '../domain.ts';
import { listVoices, voicesListed, type Voice } from './catalog.ts';
import { guessGender, type Gender } from './gender.ts';
import { libraryClosed, libraryVoices } from './library.ts';
import { isRefusedVoice } from './refused.ts';
import { prospectPlace, type Place } from './place.ts';
import { prospectKey, type ProspectProfile } from './prospect-key.ts';

export { prospectKey, type ProspectProfile };

// Ce que le choix de la voix lit dans le contenu d'un scénario : la voix imposée, le prospect et le contexte (pour
// l'accent de son pays).
export type VoiceContent = { voiceId?: string; context?: string; prospect: ProspectProfile & { publicProfile?: string } };

// Voix ElevenLabs par défaut du prospect : « fr », « en », et par genre « fr_female », « en_male »… Sans réglage,
// l'agent garde la voix par défaut d'ElevenLabs, qui parle les deux langues avec le modèle multilingue.
// pool : les voix du compte ElevenLabs et celles de la bibliothèque (library.ts), pour donner à chaque prospect sa
// propre voix.
// assigned : la voix déjà attribuée à ce prospect (voir assignProspectVoice).
// partial : ElevenLabs n'a pas donné la liste des voix du compte (délai dépassé, panne) ; pool ne contient que la
// bibliothèque, et une voix du compte déjà attribuée est gardée sans être vérifiée (voir withProspectVoice).
export type VoiceDefaults = Partial<Record<Locale | `${Locale}_${Gender}`, string>> & { pool?: Voice[]; assigned?: string; partial?: boolean };

const LOCALES: Locale[] = ['fr', 'en'];
const ENV_GENDER: Record<Gender, string> = { female: 'FEMALE', male: 'MALE' };

export function configuredVoices(): VoiceDefaults {
  const voices: VoiceDefaults = {};
  for (const l of LOCALES) {
    const any = process.env[`ELEVENLABS_VOICE_${l.toUpperCase()}`]?.trim();
    if (any) voices[l] = any;
    for (const g of ['female', 'male'] as const) {
      const v = process.env[`ELEVENLABS_VOICE_${l.toUpperCase()}_${ENV_GENDER[g]}`]?.trim();
      if (v) voices[`${l}_${g}`] = v;
    }
  }
  return voices;
}

export function defaultVoice(voices: VoiceDefaults, language: Locale, gender: Gender | null): string | undefined {
  return (gender ? voices[`${language}_${gender}`] : undefined) ?? voices[language];
}

// Voix du compte du bon genre, l'accent de la langue d'abord ; l'ordre alphabétique garde le même choix d'un appel à l'autre.
export function pickGendered(voices: Voice[], language: Locale, gender: Gender): string | undefined {
  const ok = voices.filter((v) => v.gender === gender);
  return (language === 'fr' ? byFrenchAccent(ok) : ok.filter((v) => v.accent && /american|british|english/.test(v.accent)).concat(ok))[0]?.id;
}

// Prospect français : une voix de France avant tout (accent parisien ou français standard), sinon une autre voix
// française qui n'est pas québécoise, sinon ce qui reste, les voix québécoises en dernier.
export function byFrenchAccent(list: Voice[]): Voice[] {
  const france = list.filter((v) => v.variant === 'france');
  if (france.length) return france;
  const french = list.filter((v) => v.variant !== 'canada' && v.accent && ACCENT.fr.test(v.accent));
  if (french.length) return french;
  const rest = list.filter((v) => v.variant !== 'canada');
  return rest.length ? rest : list;
}

// Réglages complétés avec les voix du compte : une prospecte a une voix de femme même si la voix par défaut de la
// langue est masculine, et inversement. Une voix choisie dans l'environnement reste prioritaire.
export function completeVoices(env: VoiceDefaults, account: Voice[]): VoiceDefaults {
  const voices: VoiceDefaults = { ...env };
  for (const l of LOCALES) {
    const base = env[l] ? account.find((v) => v.id === env[l]) : undefined;
    for (const g of ['female', 'male'] as const) {
      if (voices[`${l}_${g}`]) continue;
      // Voix par défaut sans genre connu : on la suppose masculine (voix des prospects avant ce réglage).
      const baseGender = base?.gender ?? (env[l] ? 'male' : null);
      if (baseGender === g) continue;
      // Sans voix par défaut, ElevenLabs prend sa voix masculine : seules les prospectes ont besoin d'une voix.
      if (!env[l] && g === 'male') continue;
      const id = pickGendered(account, l, g);
      if (id) voices[`${l}_${g}`] = id;
    }
  }
  return voices;
}

// Voix des prospects : celles du compte (hors voix interdites aux agents ou refusées par ElevenLabs, voir
// refused.ts) et, sur demande, celles de la bibliothèque.
export async function resolvedVoices(): Promise<VoiceDefaults> {
  const key = Boolean(process.env.ELEVENLABS_API_KEY?.trim());
  const listed = await listVoices();
  const account = listed.filter((v) => !v.moderated && !isRefusedVoice(v.id));
  const voices = usableVoices({ ...completeVoices(configuredVoices(), account), pool: [...account, ...(key ? libraryVoices(listed) : [])] });
  if (key && !voicesListed()) voices.partial = true;
  return voices;
}

const DEFAULT_KEYS = ['fr', 'en', 'fr_female', 'fr_male', 'en_female', 'en_male'] as const;

// Réglages sans les voix qu'ElevenLabs vient de refuser (voix par défaut de l'environnement comprises) : le prospect
// en prend une autre, ou la voix par défaut d'ElevenLabs s'il n'en reste aucune.
export function usableVoices(voices: VoiceDefaults): VoiceDefaults {
  const kept: VoiceDefaults = { ...voices };
  for (const k of DEFAULT_KEYS) if (isRefusedVoice(kept[k])) delete kept[k];
  if (isRefusedVoice(kept.assigned)) delete kept.assigned;
  if (kept.pool) kept.pool = kept.pool.filter((v) => !isRefusedVoice(v.id) && !v.moderated && !(v.library && libraryClosed()));
  return kept;
}

const ACCENT: Record<Locale, RegExp> = { fr: /french|fran|parisian/, en: /american|british|english|australian|irish|scottish/ };
const SENIOR = /\b(pdg|ceo|cfo|coo|cto|dg|directeur|directrice|director|pr[ée]sident|pr[ée]sidente|fondateur|fondatrice|founder|g[ée]rant|g[ée]rante|owner|associ[ée]|partner|vp|head|chief|patron|patronne)\b/i;
const JUNIOR = /\b(stagiaire|intern|junior|assistant|assistante|alternant|alternante|apprenti|apprentie|coordinat\w*|charg[ée])\b/i;

// Âge de voix plausible d'après le poste : un dirigeant a une voix mûre, un stagiaire une voix jeune.
function ageFor(role: string): RegExp | null {
  if (SENIOR.test(role)) return /middle|old|mature/;
  if (JUNIOR.test(role)) return /young/;
  return null;
}

// Garde le sous-ensemble qui correspond s'il laisse encore du choix (2 voix ou plus), sinon toute la liste.
const prefer = (list: Voice[], ok: (v: Voice) => boolean) => {
  const kept = list.filter(ok);
  return kept.length >= 2 ? kept : list;
};

// Anglophone : les voix qui parlent français nativement (de France, d'Afrique ou du Québec) sont écartées.
function nativeEnglish(list: Voice[]): Voice[] {
  const english = list.filter((v) => !v.variant);
  return english.length ? english : list;
}

// Accent du pays du prospect : une voix du même pays, sinon une autre voix d'Afrique. Un prospect sans lieu
// reconnu (Paris, Londres, Chicago…) ne prend jamais l'accent d'un autre pays : s'il ne reste que celles-là (liste
// du compte indisponible), il garde la voix par défaut de sa langue.
export function byPlace(list: Voice[], place: Place | null): Voice[] {
  if (!place) return list.filter((v) => !v.place);
  const same = list.filter((v) => v.place === place);
  if (same.length) return same;
  const elsewhere = list.filter((v) => v.place);
  return elsewhere.length ? elsewhere : list;
}

// Voix qui conviennent au prospect : bon genre (masculin si le prénom est inconnu), voix native de sa langue, accent
// de son pays, puis âge du poste préféré quand il en reste au moins deux. Les voix clonées (le vendeur) sont écartées.
export function prospectCandidates(pool: Voice[], language: Locale, prospect: ProspectProfile, gender: Gender | null, place: Place | null = null): Voice[] {
  let list = pool.filter((v) => v.gender === (gender ?? 'male') && v.category !== 'cloned');
  if (list.length === 0) return [];
  list = byPlace(language === 'fr' ? byFrenchAccent(list) : nativeEnglish(list), place);
  if (language !== 'fr' && !place) list = prefer(list, (v) => Boolean(v.accent && ACCENT[language].test(v.accent)));
  const age = ageFor(prospect.role ?? '');
  if (age) list = prefer(list, (v) => Boolean(v.age && age.test(v.age)));
  return list;
}

// Ordre propre au prospect (tiré de sa clé) : départage les voix également utilisées, et sert de choix stable
// quand la base n'est pas disponible.
export function rankFor(list: Voice[], key: string): Voice[] {
  const score = (id: string) => createHash('sha256').update(`${key}#${id}`).digest().readUInt32BE(0);
  return [...list].sort((a, b) => score(a.id) - score(b.id) || a.id.localeCompare(b.id));
}

export function pickProspectVoice(pool: Voice[], language: Locale, prospect: ProspectProfile, gender: Gender | null, place: Place | null = null): string | undefined {
  return rankFor(prospectCandidates(pool, language, prospect, gender, place), prospectKey(language, prospect))[0]?.id;
}

// Voix du prospect d'un scénario : celle choisie dans le scénario, sinon sa voix à lui parmi celles du compte,
// sinon la voix par défaut de la langue (et du genre).
export function prospectVoiceId(voices: VoiceDefaults, language: Locale, content: VoiceContent): string | undefined {
  if (content.voiceId) return content.voiceId;
  if (voices.assigned) return voices.assigned;
  const gender = guessGender(content.prospect.name);
  return pickProspectVoice(voices.pool ?? [], language, content.prospect, gender, prospectPlace(content)) ?? defaultVoice(voices, language, gender);
}
