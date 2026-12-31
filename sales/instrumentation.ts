import type { Instrumentation } from 'next';
import { log } from './lib/log.ts';

// Suivi des erreurs : toute exception non rattrapée d'une page, d'une action ou d'une route d'API est écrite
// dans le journal de Render sous forme structurée (route, méthode, type de rendu, identifiant d'erreur affiché
// à l'utilisateur) au lieu d'une trace brute perdue au milieu des autres lignes.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  log('error', 'request_failed', {
    method: request.method,
    path: request.path.split('?')[0],
    route: context.routePath,
    kind: context.routeType,
    digest: (error as { digest?: string }).digest,
    error: error as Error,
  });
};

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    log('info', 'server_started', { commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7), node: process.version });
    // Voix du compte ElevenLabs lues dès le démarrage : le premier appel ne les attend pas, et le journal dit tout de
    // suite quelles voix françaises les prospects prendront (une voix ajoutée au compte compte sans mise en ligne).
    // Délai dépassé au démarrage (réseau pas encore prêt, 7 décembre) : un second essai une minute plus tard.
    if (process.env.ELEVENLABS_API_KEY?.trim()) {
      void import('./lib/voice/catalog.ts')
        .then(async (m) => {
          await m.listVoices();
          if (!m.voicesListed()) setTimeout(() => void m.listVoices(), 60_000);
        })
        .catch(() => undefined);
    }
    process.on('unhandledRejection', (reason) => log('error', 'unhandled_rejection', { error: reason instanceof Error ? reason : String(reason) }));
  }
}
