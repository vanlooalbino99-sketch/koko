import { VoiceProviderError } from './provider.ts';

// Voix qu'ElevenLabs refuse pour un prospect vocal : voix de la bibliothèque absente du compte (« voice_not_found »),
// voix retirée du compte, voix dont l'auteur a activé la modération en direct (« voice_live_moderated_not_allowed »,
// interdite aux agents). Vu en production le 7 décembre 2026 : sans ce registre, le prospect gardait sa voix
// enregistrée et chaque appel échouait (« le service voix ne répond pas »).
// Une voix refusée est écartée du choix pendant 6 heures (puis réessayée : l'auteur a pu lever la modération), et le
// prospect en reçoit une autre.
const TTL_MS = 6 * 60 * 60 * 1000;
// Nom propre au prospect vocal : __bsRefusedVoices est déjà pris par les voix de la démo (lib/demo/voices.ts, un Set).
const store = ((globalThis as typeof globalThis & { __bsRefusedAgentVoices?: Map<string, number> }).__bsRefusedAgentVoices ??= new Map());

export function refuseVoice(id: string) {
  store.set(id, Date.now());
}

export function isRefusedVoice(id: string | null | undefined): boolean {
  if (!id) return false;
  const at = store.get(id);
  if (at === undefined) return false;
  if (Date.now() - at < TTL_MS) return true;
  store.delete(id);
  return false;
}

// Erreur d'ElevenLabs qui vise la voix demandée, et non la configuration du prospect, la clé ou une panne.
const VOICE_ERROR = /"(?:code|status)":"voice_[a-z_]+"|voice_id [\w-]+ was not found|cannot be used for agents/i;

export function voiceRejected(err: unknown): boolean {
  if (!(err instanceof VoiceProviderError)) return false;
  if (/invalid_api_key|authentication_error/.test(err.message)) return false;
  return VOICE_ERROR.test(err.message);
}
