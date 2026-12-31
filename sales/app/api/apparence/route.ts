import { APPARENCES } from '@/lib/apparence';
import { isOneOf } from '@/lib/domain';
import { requestHosts, sameOrigin, sameOriginPath } from '@/lib/forms';
import { setApparenceCookie } from '@/lib/server/context';

export const dynamic = 'force-dynamic';

// Choix de l'apparence (Réglages) : formulaire classique, puis rechargement complet de la page d'origine, comme pour
// la langue. Rien n'est écrit en base : le choix reste sur l'appareil.
export async function POST(req: Request) {
  const hosts = requestHosts(req.headers);
  if (!sameOrigin(req.headers.get('origin'), hosts)) return new Response(null, { status: 403 });
  const form = await req.formData().catch(() => null);
  const apparence = form?.get('apparence');
  if (isOneOf(APPARENCES, apparence)) await setApparenceCookie(apparence);
  const back = sameOriginPath(req.headers.get('referer'), hosts) ?? '/';
  return new Response(null, { status: 303, headers: { location: back, 'cache-control': 'no-store' } });
}
