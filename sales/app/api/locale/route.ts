import { setUserLocale } from '@/lib/auth/service';
import { getDb } from '@/lib/db/client';
import { LOCALES, isOneOf } from '@/lib/domain';
import { requestHosts, sameOrigin, sameOriginPath } from '@/lib/forms';
import { getAuth, setLocaleCookie } from '@/lib/server/context';

export const dynamic = 'force-dynamic';

// Changement de langue par un formulaire classique, suivi d'un rechargement complet de la page d'origine.
// Pas d'action serveur ici : la version de React livrée avec Next 15.5 abandonne parfois le nouveau rendu du
// tableau de bord après une action (la page restait dans l'ancienne langue).
export async function POST(req: Request) {
  const hosts = requestHosts(req.headers);
  if (!sameOrigin(req.headers.get('origin'), hosts)) return new Response(null, { status: 403 });
  const form = await req.formData().catch(() => null);
  const locale = form?.get('locale');
  if (isOneOf(LOCALES, locale)) {
    await setLocaleCookie(locale);
    const auth = await getAuth();
    if (auth && !auth.demo) await setUserLocale(await getDb(), auth.user.id, locale);
  }
  // Adresse relative : le navigateur revient sur la page qu'il affichait, sans exposer l'hôte interne.
  const back = sameOriginPath(req.headers.get('referer'), hosts) ?? '/';
  return new Response(null, { status: 303, headers: { location: back, 'cache-control': 'no-store' } });
}
