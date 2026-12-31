import { analyticsKeyStatus, checkAnalyticsKey } from '@/lib/analytics/key';
import { geoipReady } from '@/lib/analytics/geo';
import { liveVisitors, overview, people, person } from '@/lib/analytics/report';
import { getDb as getMainDb } from '@/lib/db/client';
import { log } from '@/lib/log';
import { allow, tooMany } from '@/lib/server/limits';

export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Lecture des visites par le serveur du CRM (onglet « Visiteurs »), protégée par ANALYTICS_API_KEY.
//   ?view=live                         visiteurs en ce moment
//   ?view=overview&days=7&tz=…         chiffres de la période (jours comptés dans le fuseau du CRM)
//   ?view=people&q=…&kind=…&offset=…   personnes (comptes et visiteurs anonymes)
//   ?view=person&key=…                 historique d'une personne
export async function GET(req: Request) {
  const status = analyticsKeyStatus();
  if (status !== 'ok') return json({ error: status === 'short' ? 'ANALYTICS_API_KEY trop courte (24 caractères au moins).' : 'ANALYTICS_API_KEY non définie.' }, 503);
  if (!checkAnalyticsKey(req.headers.get('authorization'))) {
    log('warn', 'analytics_key_refused', {});
    return json({ error: 'Clé invalide.' }, 401);
  }
  if (!(await allow('analyticsRead', 'crm'))) return tooMany('analyticsRead');
  const url = new URL(req.url);
  const view = url.searchParams.get('view') ?? 'live';
  try {
    const db = await getMainDb();
    if (view === 'live') return json({ ...(await liveVisitors(db)), geoip: geoipReady() });
    if (view === 'overview') return json(await overview(db, Number(url.searchParams.get('days') ?? 1), url.searchParams.get('tz') ?? 'UTC'));
    if (view === 'people') {
      const kind = url.searchParams.get('kind');
      return json(
        await people(db, {
          q: url.searchParams.get('q') ?? '',
          kind: kind === 'members' || kind === 'anonymous' ? kind : 'all',
          offset: Number(url.searchParams.get('offset') ?? 0) || 0,
          limit: Number(url.searchParams.get('limit') ?? 50) || 50,
        }),
      );
    }
    if (view === 'person') {
      const found = await person(db, url.searchParams.get('key') ?? '');
      return found ? json(found) : json({ error: 'Personne introuvable.' }, 404);
    }
    return json({ error: 'Vue inconnue.' }, 400);
  } catch (error) {
    log('error', 'analytics_read_failed', { view, error: error as Error });
    return json({ error: 'Lecture impossible.' }, 500);
  }
}
