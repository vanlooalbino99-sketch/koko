import { getDb } from '@/lib/db/client';
import { demoClip, demoVersion } from '@/lib/demo/audio';
import { DemoApiError, demoVoiceApiFromEnv } from '@/lib/demo/eleven';
import { findDemo } from '@/lib/demo/script';
import { demoVoicesFor, premadeFallback } from '@/lib/demo/voices';
import { allow, tooMany } from '@/lib/server/limits';

export const dynamic = 'force-dynamic';

// Une réplique de la démo publique, en MP3. Seules les répliques du script existent : impossible de faire lire
// un autre texte. Synthétisée une fois, puis servie depuis la base.
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const lang = params.get('lang') === 'en' ? 'en' : 'fr';
  const index = Number(params.get('line'));
  // Appel joué (le plombier sans paramètre, comme avant) : seuls les appels écrits à l'avance existent.
  const demo = findDemo(lang, params.get('call'));
  if (!demo || !Number.isInteger(index) || index < 0 || index >= demo.lines.length) return new Response(null, { status: 404 });
  const api = demoVoiceApiFromEnv();
  if (!api) return new Response(null, { status: 404 });
  if (!(await allow('demoAudio'))) return tooMany('demoAudio');
  const db = await getDb();
  let voices = await demoVoicesFor(db, api, lang);
  if (!voices) return new Response(null, { status: 503 });
  try {
    let clip;
    try {
      clip = await demoClip(db, api, lang, index, voices, demo.slug);
    } catch (error) {
      // Voix refusée par l'abonnement ElevenLabs : on change de voix pour ce rôle et on refait la réplique.
      const fallback = error instanceof DemoApiError && error.status === 402 && (await premadeFallback(db, api, lang, demo.lines[index].role, voices));
      if (!fallback) throw error;
      console.error('[demo] voix refusée par ElevenLabs, voix standard du compte à la place', (error as Error).message);
      voices = fallback;
      clip = await demoClip(db, api, lang, index, voices, demo.slug);
    }
    if (!clip) return new Response(null, { status: 404 });
    // Même version demandée que celle en service : l'adresse ne changera plus de contenu.
    const stable = params.get('v') === demoVersion(voices);
    return new Response(new Uint8Array(clip.audio), {
      headers: { 'content-type': clip.mime, 'cache-control': stable ? 'public, max-age=31536000, immutable' : 'no-store' },
    });
  } catch (error) {
    console.error('[demo] synthèse impossible', error instanceof Error ? error.message : error);
    return new Response(null, { status: 503 });
  }
}
