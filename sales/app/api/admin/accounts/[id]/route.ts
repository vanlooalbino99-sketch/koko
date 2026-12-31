import { AccountActionSchema, reactivateAccount, suspendAccount } from '@/lib/accounts/admin';
import { analyticsKeyStatus, checkAnalyticsKey } from '@/lib/analytics/key';
import { getDb as getMainDb } from '@/lib/db/client';
import { log } from '@/lib/log';
import { allow, tooMany } from '@/lib/server/limits';

export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// Suspendre ou réactiver un compte depuis le CRM (rubrique « Comptes SaaS »), avec la clé partagée.
//   POST { action: 'suspend', reason?, by? } | { action: 'reactivate', by? }
// by : nom du membre du CRM qui a agi, gardé dans le journal d'audit du SaaS.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const status = analyticsKeyStatus();
  if (status !== 'ok') return json({ error: 'ANALYTICS_API_KEY non définie.' }, 503);
  if (!checkAnalyticsKey(req.headers.get('authorization'))) {
    log('warn', 'accounts_key_refused', {});
    return json({ error: 'Clé invalide.' }, 401);
  }
  if (!(await allow('accountsWrite', 'crm'))) return tooMany('accountsWrite');
  const { id } = await params;
  const parsed = AccountActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'Action inconnue.' }, 400);
  try {
    const db = await getMainDb();
    const body = parsed.data;
    const result = body.action === 'suspend' ? await suspendAccount(db, id, body) : await reactivateAccount(db, id, body);
    if (!result.ok) {
      return result.error === 'protected'
        ? json({ error: 'Compte de l’éditeur : il ne peut pas être suspendu.', code: 'protected' }, 409)
        : json({ error: 'Compte introuvable.', code: 'not_found' }, 404);
    }
    log('info', body.action === 'suspend' ? 'account_suspended' : 'account_reactivated', { userId: id });
    return json({ account: result.account });
  } catch (error) {
    log('error', 'accounts_write_failed', { error: error as Error });
    return json({ error: 'Action impossible.' }, 500);
  }
}
