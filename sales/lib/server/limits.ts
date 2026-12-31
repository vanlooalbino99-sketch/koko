import 'server-only';
import { hit } from '@/lib/auth/rate-limit';
import { clientIp } from '@/lib/server/context';

// Plafonds des appels coûteux (voix ElevenLabs, analyse Claude, exports). Par compte quand on le connaît,
// sinon par adresse IP. Une seule instance aujourd'hui : le compteur vit en mémoire (voir rate-limit.ts).
export const LIMITS = {
  simulationStart: { limit: 12, windowMs: 10 * 60_000 },
  reanalysis: { limit: 10, windowMs: 60 * 60_000 },
  recording: { limit: 60, windowMs: 10 * 60_000 },
  export: { limit: 20, windowMs: 10 * 60_000 },
  demoAudio: { limit: 120, windowMs: 10 * 60_000 },
  demoVoices: { limit: 60, windowMs: 60_000 },
  // Bilans techniques des appels (test du micro, fin d'appel) : quelques-uns par appel.
  voiceHealth: { limit: 60, windowMs: 10 * 60_000 },
  // Bouton « Générer » : en plus de la limite du jour, pas de rafale (chaque scénario est écrit par Claude).
  scenarioGenerate: { limit: 10, windowMs: 10 * 60_000 },
  // Signaux du suivi des visites : un onglet en envoie environ 25 par 10 minutes ; large pour un bureau partagé.
  track: { limit: 600, windowMs: 10 * 60_000 },
  // Lecture des visites par le CRM (actualisation toutes les 10 secondes, plusieurs onglets).
  analyticsRead: { limit: 600, windowMs: 10 * 60_000 },
  // Rubrique « Comptes SaaS » du CRM : liste (actualisée à la demande) et suspensions / réactivations.
  accountsRead: { limit: 300, windowMs: 10 * 60_000 },
  accountsWrite: { limit: 60, windowMs: 10 * 60_000 },
  // Réponse à la question sur le suivi des visites relié au compte (application, politique de cookies).
  visitConsent: { limit: 20, windowMs: 10 * 60_000 },
} as const;

export type LimitName = keyof typeof LIMITS;

export async function allow(name: LimitName, who?: string): Promise<boolean> {
  const { limit, windowMs } = LIMITS[name];
  return hit(`${name}:${who ?? `ip:${await clientIp()}`}`, limit, windowMs);
}

// Réponse 429 des routes d'API, avec le délai à attendre.
export function tooMany(name: LimitName): Response {
  return new Response(null, { status: 429, headers: { 'retry-after': String(Math.ceil(LIMITS[name].windowMs / 1000)), 'cache-control': 'no-store' } });
}
