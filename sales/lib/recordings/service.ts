import { and, desc, eq, isNull, lt, or } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { simulations } from '../db/schema.ts';
import { recordingPath, type RecordingStore } from './storage.ts';

// Lit l'audio d'une conversation chez le fournisseur de voix (null : pas encore prêt ou effacé).
export type AudioSource = (conversationId: string) => Promise<{ body: Uint8Array; contentType: string } | null>;

// Au-delà, on arrête de réessayer : l'audio reste écoutable par le relais tant que le fournisseur le garde.
export const MAX_RECORDING_ATTEMPTS = 6;
// L'audio arrive chez le fournisseur quelques secondes à quelques minutes après la fin de l'appel.
const RETRY_AFTER_MS = 2 * 60 * 1000;

export function elevenLabsAudio(env: NodeJS.ProcessEnv = process.env): AudioSource | null {
  const key = env.ELEVENLABS_API_KEY?.trim();
  if (!key) return null;
  const base = env.ELEVENLABS_API_BASE?.trim() || 'https://api.elevenlabs.io';
  return async (conversationId) => {
    const res = await fetch(`${base}/v1/convai/conversations/${encodeURIComponent(conversationId)}/audio`, {
      headers: { 'xi-api-key': key },
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return null;
    const body = new Uint8Array(await res.arrayBuffer());
    return body.byteLength ? { body, contentType: res.headers.get('content-type') ?? 'audio/mpeg' } : null;
  };
}

// Appels terminés dont l'audio n'est pas encore copié chez nous et qu'il est temps de (re)tenter.
function pendingWhere(now: Date) {
  return and(
    eq(simulations.status, 'completed'),
    isNull(simulations.recordingPath),
    lt(simulations.recordingAttempts, MAX_RECORDING_ATTEMPTS),
    or(isNull(simulations.recordingTriedAt), lt(simulations.recordingTriedAt, new Date(now.getTime() - RETRY_AFTER_MS))),
  );
}

// Copie l'enregistrement d'un appel terminé dans notre stockage. Renvoie le chemin enregistré, ou null.
// Sans effet si la copie existe, si l'appel n'est pas terminé, ou si un essai récent a déjà eu lieu.
export async function archiveRecording(db: Db, store: RecordingStore, audio: AudioSource, simulationId: string, now = new Date()) {
  // On réserve l'essai avant de télécharger : deux requêtes simultanées ne copient pas deux fois.
  const [sim] = await db
    .update(simulations)
    .set({ recordingTriedAt: now })
    .where(and(eq(simulations.id, simulationId), pendingWhere(now)))
    .returning({ id: simulations.id, organizationId: simulations.organizationId, conversationId: simulations.providerConversationId, attempts: simulations.recordingAttempts });
  if (!sim) return null;
  const fail = async (reason: string) => {
    await db.update(simulations).set({ recordingAttempts: sim.attempts + 1 }).where(eq(simulations.id, sim.id));
    console.error('[recording] copie de l’enregistrement impossible', JSON.stringify({ simulationId: sim.id, attempt: sim.attempts + 1, reason }));
    return null;
  };
  if (!sim.conversationId) return fail('no_conversation');
  try {
    const file = await audio(sim.conversationId);
    if (!file) return fail('audio_not_ready');
    const path = recordingPath(sim.organizationId, sim.id);
    await store.put(path, file.body, file.contentType);
    await db.update(simulations).set({ recordingPath: path }).where(eq(simulations.id, sim.id));
    return path;
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'error');
  }
}

// Rattrape les appels d'un vendeur (ou de toute la plateforme sans userId) dont l'audio n'est pas encore chez nous,
// les plus récents d'abord, quelques-uns à la fois pour ne pas ralentir le serveur.
export async function archivePendingRecordings(
  db: Db,
  store: RecordingStore,
  audio: AudioSource,
  options: { userId?: string; limit?: number; now?: Date } = {},
) {
  const now = options.now ?? new Date();
  const rows = await db
    .select({ id: simulations.id })
    .from(simulations)
    .where(and(pendingWhere(now), options.userId ? eq(simulations.userId, options.userId) : undefined))
    .orderBy(desc(simulations.createdAt))
    .limit(options.limit ?? 3);
  let stored = 0;
  for (const row of rows) if (await archiveRecording(db, store, audio, row.id, now)) stored++;
  return stored;
}
