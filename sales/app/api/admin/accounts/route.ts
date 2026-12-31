import { listAccounts, STATUSES, type AccountStatus } from '@/lib/accounts/admin';
import { analyticsKeyStatus, checkAnalyticsKey } from '@/lib/analytics/key';
import { getDb as getMainDb } from '@/lib/db/client';
import { log } from '@/lib/log';
import { allow, tooMany } from '@/lib/server/limits';

export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Comptes créés sur le SaaS, lus par le serveur du CRM (rubrique « Comptes SaaS »). Même clé partagée que la
// lecture des visites (ANALYTICS_API_KEY ici, SAAS_ANALYTICS_KEY côté CRM), jamais envoyée au navigateur.
//   GET ?q=…&status=all|active|suspended&offset=…&limit=…
export async function GET(req: Request) {
  const status = analyticsKeyStatus();
  if (status !== 'ok') return json({ error: status === 'short' ? 'ANALYTICS_API_KEY trop courte (24 caractères au moins).' : 'ANALYTICS_API_KEY non définie.' }, 503);
  if (!checkAnalyticsKey(req.headers.get('authorization'))) {
    log('warn', 'accounts_key_refused', {});
    return json({ error: 'Clé invalide.' }, 401);
  }
  if (!(await allow('accountsRead', 'crm'))) return tooMany('accountsRead');
  const url = new URL(req.url);
  const s = url.searchParams.get('status');
  try {
    return json(
      await listAccounts(await getMainDb(), {
        q: url.searchParams.get('q') ?? '',
        status: (STATUSES as readonly string[]).includes(s ?? '') ? (s as AccountStatus) : 'all',
        offset: Number(url.searchParams.get('offset') ?? 0) || 0,
        limit: Number(url.searchParams.get('limit') ?? 50) || 50,
      }),
    );
  } catch (error) {
    log('error', 'accounts_read_failed', { error: error as Error });
    return json({ error: 'Lecture impossible.' }, 500);
  }
}
