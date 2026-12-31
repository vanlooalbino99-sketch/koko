import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { audit } from '../audit.ts';
import { platformAdminEmails } from '../auth/service.ts';
import type { Db } from '../db/client.ts';

// Comptes du SaaS vus depuis le CRM (rubrique « Comptes SaaS ») : liste, suspension et réactivation.
// Appelé seulement par la route app/api/admin/accounts, protégée par la clé partagée avec le serveur du CRM.
// Suspendre un compte : plus de connexion (message « compte suspendu » après le bon mot de passe), toutes ses
// sessions sont supprimées et getAuthContext refuse aussi toute session restante. Ses données restent intactes,
// son abonnement Stripe éventuel n'est pas touché. Réactiver : il se reconnecte avec son mot de passe habituel.

type Row = Record<string, unknown>;

async function rows(db: Db, query: SQL): Promise<Row[]> {
  const res = (await db.execute(query)) as unknown as { rows?: Row[] } | Row[];
  return Array.isArray(res) ? res : (res.rows ?? []);
}

const num = (v: unknown) => (v == null ? 0 : Number(v));
const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const STATUSES = ['all', 'active', 'suspended'] as const;
export type AccountStatus = (typeof STATUSES)[number];

export type SaasAccount = {
  id: string;
  name: string;
  email: string;
  createdAt: string | null;
  lastLoginAt: string | null;
  org: string | null;
  orgKind: string | null;
  plan: string | null;
  role: string | null;
  unlimited: boolean;
  simulations: number;
  completedCalls: number;
  // Compte de l'éditeur (is_platform_admin ou PLATFORM_ADMIN_EMAILS) : jamais suspendable depuis le CRM.
  protected: boolean;
  suspendedAt: string | null;
  suspendedReason: string | null;
  suspendedBy: string | null;
};

// Premier espace rejoint : celui créé à l'inscription (personnel), ou l'équipe qui l'a invité.
const FIELDS = sql`
  u.id, u.name, u.email, u.created_at, u.last_login_at, u.is_platform_admin,
  u.suspended_at, u.suspended_reason, u.suspended_by,
  o.name as org_name, o.kind as org_kind, o.plan as org_plan, o.unlimited as org_unlimited, m.role as org_role,
  (select count(*) from simulations s where s.user_id = u.id) as simulations,
  (select count(*) from simulations s where s.user_id = u.id and s.status = 'completed') as completed`;
const FROM = sql`from users u
  left join lateral (select m.organization_id, m.role from memberships m where m.user_id = u.id order by m.created_at limit 1) m on true
  left join organizations o on o.id = m.organization_id`;

function account(r: Row, admins: string[]): SaasAccount {
  const email = String(r.email ?? '');
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    email,
    createdAt: iso(r.created_at),
    lastLoginAt: iso(r.last_login_at),
    org: (r.org_name as string) ?? null,
    orgKind: (r.org_kind as string) ?? null,
    plan: (r.org_plan as string) ?? null,
    role: (r.org_role as string) ?? null,
    unlimited: Boolean(r.org_unlimited),
    simulations: num(r.simulations),
    completedCalls: num(r.completed),
    protected: Boolean(r.is_platform_admin) || admins.includes(email),
    suspendedAt: iso(r.suspended_at),
    suspendedReason: (r.suspended_reason as string) ?? null,
    suspendedBy: (r.suspended_by as string) ?? null,
  };
}

export async function listAccounts(
  db: Db,
  opts: { q?: string; status?: AccountStatus; offset?: number; limit?: number } = {},
): Promise<{ accounts: SaasAccount[]; total: number; counts: { all: number; active: number; suspended: number }; offset: number; limit: number }> {
  const q = (opts.q ?? '').trim().slice(0, 120).toLowerCase();
  const status = opts.status ?? 'all';
  const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 50) || 50, 1), 100);
  const offset = Math.max(Math.trunc(opts.offset ?? 0) || 0, 0);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const search = q ? sql`(lower(u.name) like ${like} or u.email like ${like} or lower(coalesce(o.name, '')) like ${like})` : sql`true`;
  const state = status === 'active' ? sql`u.suspended_at is null` : status === 'suspended' ? sql`u.suspended_at is not null` : sql`true`;
  const [list, [c]] = await Promise.all([
    rows(db, sql`select ${FIELDS} ${FROM} where ${search} and ${state} order by u.suspended_at desc nulls last, u.created_at desc limit ${limit} offset ${offset}`),
    rows(
      db,
      sql`select count(*) as all_n, count(*) filter (where u.suspended_at is null) as active_n, count(*) filter (where u.suspended_at is not null) as suspended_n
      ${FROM} where ${search}`,
    ),
  ]);
  const counts = { all: num(c?.all_n), active: num(c?.active_n), suspended: num(c?.suspended_n) };
  const admins = platformAdminEmails();
  return { accounts: list.map((r) => account(r, admins)), total: counts[status], counts, offset, limit };
}

export async function getAccount(db: Db, id: string): Promise<SaasAccount | null> {
  if (!UUID.test(id)) return null;
  const [r] = await rows(db, sql`select ${FIELDS} ${FROM} where u.id = ${id}`);
  return r ? account(r, platformAdminEmails()) : null;
}

export const AccountActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('suspend'), reason: z.string().trim().max(300).optional(), by: z.string().trim().max(120).optional() }),
  z.object({ action: z.literal('reactivate'), by: z.string().trim().max(120).optional() }),
]);
export type AccountAction = z.infer<typeof AccountActionSchema>;

export type ActionResult = { ok: true; account: SaasAccount } | { ok: false; error: 'not_found' | 'protected' };

export async function suspendAccount(db: Db, id: string, opts: { reason?: string; by?: string } = {}): Promise<ActionResult> {
  const found = await getAccount(db, id);
  if (!found) return { ok: false, error: 'not_found' };
  if (found.protected) return { ok: false, error: 'protected' };
  const reason = opts.reason?.trim() || null;
  const by = opts.by?.trim() || null;
  await db.transaction(async (tx) => {
    // Déjà suspendu : on garde la date d'origine, le motif peut être corrigé.
    await tx.execute(sql`update users set suspended_at = coalesce(suspended_at, now()), suspended_reason = ${reason}, suspended_by = ${by}, updated_at = now() where id = ${id}`);
    await tx.execute(sql`delete from sessions where user_id = ${id}`);
    await audit(tx, { action: 'user.suspended', targetType: 'user', targetId: id, metadata: { by, reason, source: 'crm' } });
  });
  return { ok: true, account: (await getAccount(db, id))! };
}

export async function reactivateAccount(db: Db, id: string, opts: { by?: string } = {}): Promise<ActionResult> {
  const found = await getAccount(db, id);
  if (!found) return { ok: false, error: 'not_found' };
  const by = opts.by?.trim() || null;
  await db.transaction(async (tx) => {
    await tx.execute(sql`update users set suspended_at = null, suspended_reason = null, suspended_by = null, updated_at = now() where id = ${id}`);
    await audit(tx, { action: 'user.reactivated', targetType: 'user', targetId: id, metadata: { by, source: 'crm' } });
  });
  return { ok: true, account: (await getAccount(db, id))! };
}
