import { getDb } from '@/lib/server/db';
import { getAuth } from '@/lib/server/context';
import { getSimulation } from '@/lib/simulations/service';
import { allow, tooMany } from '@/lib/server/limits';
import { recordingStoreFromEnv } from '@/lib/recordings/storage';
import { scheduleRecordingArchive } from '@/lib/server/recordings';

export const dynamic = 'force-dynamic';

// Enregistrement audio d'un appel terminé, réservé à la personne qui a passé l'appel. Servi depuis notre stockage
// (copie durable) quand elle existe, sinon relayé depuis ElevenLabs, dont la clé reste sur le serveur.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuth();
  if (!auth) return new Response(null, { status: 401 });
  if (!(await allow('recording', auth.user.id))) return tooMany('recording');
  const db = await getDb();
  const sim = await getSimulation(db, auth, (await params).id);
  if (!sim || sim.status !== 'completed') return new Response(null, { status: 404 });
  const headers = (type: string | null) => ({ 'content-type': type ?? 'audio/mpeg', 'cache-control': 'private, max-age=3600' });

  const store = recordingStoreFromEnv();
  if (sim.recordingPath && store) {
    try {
      const stored = await store.get(sim.recordingPath);
      if (stored?.body) return new Response(stored.body, { headers: headers(stored.headers.get('content-type')) });
    } catch (error) {
      console.error('[recording] lecture de la copie impossible', error instanceof Error ? error.message : error);
    }
  }

  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!sim.providerConversationId || !key) return new Response(null, { status: 404 });
  if (!sim.recordingPath) await scheduleRecordingArchive(db, auth.user.id);
  const base = process.env.ELEVENLABS_API_BASE?.trim() || 'https://api.elevenlabs.io';
  try {
    const res = await fetch(`${base}/v1/convai/conversations/${encodeURIComponent(sim.providerConversationId)}/audio`, {
      headers: { 'xi-api-key': key },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok || !res.body) return new Response(null, { status: 404 });
    return new Response(res.body, { headers: headers(res.headers.get('content-type')) });
  } catch {
    return new Response(null, { status: 502 });
  }
}
