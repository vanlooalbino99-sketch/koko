import { z } from 'zod';
import { libraryVoiceName } from './library.ts';
import { voicePlace, type Place } from './place.ts';

// Voix disponibles dans le compte ElevenLabs (voix prêtes à l'emploi et voix ajoutées par le compte), pour
// choisir celle du prospect d'un scénario. La liste est gardée 10 minutes en mémoire ; la clé reste côté serveur.
export type Voice = {
  id: string;
  name: string;
  previewUrl: string | null;
  hint: string;
  gender: string | null;
  accent: string | null;
  age?: string | null;
  // premade, generated, professional, cloned… : une voix clonée (celle du vendeur) ne sert jamais de prospect.
  category?: string | null;
  // Français de France ou du Canada (québécois) parlé nativement, d'après les étiquettes, la langue vérifiée et la description.
  variant?: FrenchVariant;
  // Pays de l'accent (Nigeria, Ghana, Kenya, Afrique de l'Ouest…) ; null : accent par défaut de la langue.
  place?: Place | null;
  // Voix de la bibliothèque ElevenLabs utilisée sans être dans le compte (voir library.ts).
  library?: boolean;
  // Modération en direct activée par l'auteur de la voix : ElevenLabs l'interdit aux agents, jamais de prospect.
  moderated?: boolean;
};

export type FrenchVariant = 'france' | 'canada' | null;
const CANADA = /canad|qu[ée]b[ée]c|qu[ée]becois|acadi|montr[ée]al|fr-ca\b/i;
const FRANCE = /parisian|paris|france|metropolitan|fr-fr\b/i;

type Verified = { language?: string | null; accent?: string | null; locale?: string | null };
export type VoiceSignals = {
  accent?: string | null;
  language?: string | null;
  locale?: string | null;
  name?: string | null;
  description?: string | null;
  verified?: Verified[] | null;
};

// Variante du français que la voix parle nativement. Les voix toutes faites d'ElevenLabs sont anglaises : elles
// savent parler français (« fr-FR » parmi leurs nombreuses langues vérifiées), mais avec leur accent anglais ou
// américain, que l'on entend comme québécois. Elles ne comptent donc pas comme voix de France : seule une voix
// étiquetée française (accent, langue, description) ou vérifiée en français seulement en est une.
export function frenchVariant(v: VoiceSignals): FrenchVariant {
  const verified = v.verified ?? [];
  const french = verified.filter((l) => l.language?.toLowerCase().startsWith('fr'));
  const own = [v.accent, v.language, v.locale, v.name, v.description].filter(Boolean).join(' | ');
  const verifiedText = french.flatMap((l) => [l.accent, l.locale]).filter(Boolean).join(' | ');
  if (CANADA.test(own) || CANADA.test(verifiedText)) return 'canada';
  const accent = v.accent?.toLowerCase().trim() ?? '';
  const labelled = FRANCE.test(own) || accent === 'french' || accent === 'standard french' || /^fr\b/i.test(v.language?.trim() ?? '');
  const onlyFrench = french.length > 0 && french.length === verified.length;
  return labelled || onlyFrench ? 'france' : null;
}

const VoicesSchema = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      name: z.string(),
      preview_url: z.string().nullish(),
      category: z.string().nullish(),
      description: z.string().nullish(),
      labels: z.record(z.string(), z.string().nullish()).nullish(),
      verified_languages: z
        .array(z.object({ language: z.string().nullish(), accent: z.string().nullish(), locale: z.string().nullish() }))
        .nullish(),
      // Réglages de partage d'une voix venue de la bibliothèque ; une forme inattendue ne doit pas perdre la liste.
      sharing: z.object({ live_moderation_enabled: z.boolean().nullish() }).nullish().catch(null),
    }),
  ),
});

export const VOICE_ID = /^[A-Za-z0-9_-]{8,64}$/;
const TTL_MS = 10 * 60 * 1000;
const cache = globalThis as { __bsVoices?: { at: number; voices: Voice[] }; __bsVoicesRefresh?: Promise<Voice[]> };

export async function listVoices(): Promise<Voice[]> {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return [];
  const cached = cache.__bsVoices;
  if (cached && Date.now() - cached.at < TTL_MS) return cached.voices;
  // Liste lue il y a plus de 10 minutes : servie tout de suite et relue en arrière-plan, une seule fois à la fois.
  // Ouvrir l'écran d'appel ou lancer l'appel n'attend donc jamais ElevenLabs ; une voix ajoutée au compte est prise
  // dès la relecture suivante.
  if (cached) {
    cache.__bsVoicesRefresh ??= fetchVoices(key).finally(() => {
      cache.__bsVoicesRefresh = undefined;
    });
    return cached.voices;
  }
  return fetchVoices(key);
}

// Lecture de la liste chez ElevenLabs ; en cas d'échec, la dernière liste connue (ou aucune) est gardée.
async function fetchVoices(key: string): Promise<Voice[]> {
  const cached = cache.__bsVoices;
  const base = process.env.ELEVENLABS_API_BASE?.trim() || 'https://api.elevenlabs.io';
  try {
    const res = await fetch(`${base}/v1/voices`, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) throw new Error(`ElevenLabs GET /v1/voices → ${res.status}`);
    const voices = VoicesSchema.parse(await res.json())
      .voices.filter((v) => VOICE_ID.test(v.voice_id))
      .map((v) => ({
        id: v.voice_id,
        name: v.name.slice(0, 80),
        previewUrl: v.preview_url?.startsWith('https://') ? v.preview_url : null,
        hint: [v.labels?.gender, v.labels?.accent, v.labels?.age]
          .filter((x): x is string => Boolean(x))
          .join(', ')
          .slice(0, 80),
        gender: v.labels?.gender?.toLowerCase() ?? null,
        accent: v.labels?.accent?.toLowerCase() ?? null,
        age: v.labels?.age?.toLowerCase() ?? null,
        category: v.category?.toLowerCase() ?? null,
        place: voicePlace(v.labels?.accent),
        moderated: v.sharing?.live_moderation_enabled === true,
        variant: frenchVariant({
          accent: v.labels?.accent,
          language: v.labels?.language,
          locale: v.labels?.locale,
          name: v.name,
          description: v.description?.slice(0, 300),
          verified: v.verified_languages,
        }),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!cached) {
      // Une fois par démarrage : quelles voix françaises natives les prospects peuvent prendre (genre et âge, pour
      // vérifier l'accent et la répartition). Les voix clonées (celle du vendeur) sont à part : jamais de prospect.
      const fr = voices.filter((v) => v.variant);
      const usable = fr.filter((v) => v.category !== 'cloned' && !v.moderated);
      const label = (v: Voice) => `${v.name} (${[v.gender ?? '?', v.age].filter(Boolean).join(', ')})`;
      console.log(
        '[voice] voix du compte',
        JSON.stringify({
          total: voices.length,
          france: usable.filter((v) => v.variant === 'france').map(label),
          canada: usable.filter((v) => v.variant === 'canada').map(label),
          clonees: fr.filter((v) => v.category === 'cloned').map((v) => v.name),
          interdites_aux_agents: voices.filter((v) => v.moderated).map((v) => v.name),
        }),
      );
    }
    cache.__bsVoices = { at: Date.now(), voices };
    return voices;
  } catch (error) {
    // Clé sans droit de lecture des voix, réseau : le scénario garde la voix par défaut.
    console.error('[voice] liste des voix indisponible', error instanceof Error ? error.message : error);
    return cached?.voices ?? [];
  }
}

// Vrai dès que la liste des voix du compte a été lue une fois depuis le démarrage : sinon ElevenLabs n'a pas encore
// répondu (délai dépassé, panne) et les voix du compte sont inconnues.
export const voicesListed = () => Boolean(cache.__bsVoices);

export async function voiceName(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  return (await listVoices()).find((v) => v.id === id)?.name ?? libraryVoiceName(id);
}
