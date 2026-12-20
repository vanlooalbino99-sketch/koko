import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { eq } from 'drizzle-orm';
import { getAccount, listAccounts, reactivateAccount, suspendAccount, AccountActionSchema } from '../lib/accounts/admin.ts';
import { getAuthContext, logIn } from '../lib/auth/service.ts';
import { auditLog, sessions, users } from '../lib/db/schema.ts';
import type { Db } from '../lib/db/client.ts';
import { newUser, testDb } from './helpers.ts';

let db: Db;
let close: () => Promise<void>;
before(async () => ({ db, close } = await testDb()));
after(() => close());

test('comptes SaaS : liste avec espace, forfait et recherche', async () => {
  const { auth, email } = await newUser(db, 'Gaspard');
  const all = await listAccounts(db, { q: 'gaspard' });
  assert.equal(all.total, 1);
  const [a] = all.accounts;
  assert.equal(a.id, auth.user.id);
  assert.equal(a.email, email);
  assert.equal(a.org, 'Gaspard');
  assert.equal(a.plan, 'free');
  assert.equal(a.role, 'owner');
  assert.equal(a.suspendedAt, null);
  assert.equal(a.protected, false);
  assert.equal((await listAccounts(db, { q: 'personne-inconnue' })).total, 0);
  // Les jokers SQL tapés dans la recherche restent du texte.
  assert.equal((await listAccounts(db, { q: '%' })).total, 0);
});

test('suspension : sessions coupées, connexion refusée avec un message dédié, puis réactivation', async () => {
  const { auth, token, email } = await newUser(db, 'Hortense');
  assert.ok(await getAuthContext(db, token));
  const res = await suspendAccount(db, auth.user.id, { reason: 'Impayé', by: 'albino' });
  assert.equal(res.ok, true);
  assert.ok(res.ok && res.account.suspendedAt);
  assert.equal(res.ok && res.account.suspendedReason, 'Impayé');
  assert.equal(res.ok && res.account.suspendedBy, 'albino');
  assert.equal(await getAuthContext(db, token), null, 'la session ouverte ne vaut plus rien');
  assert.equal((await db.select().from(sessions).where(eq(sessions.userId, auth.user.id))).length, 0);
  assert.deepEqual(await logIn(db, email, 'motdepasse-solide'), { suspended: true });
  assert.equal(await logIn(db, email, 'faux-mot-de-passe'), null, 'mauvais mot de passe : rien sur l’état du compte');
  const suspended = await listAccounts(db, { status: 'suspended', q: 'hortense' });
  assert.equal(suspended.total, 1);
  assert.equal((await listAccounts(db, { status: 'active', q: 'hortense' })).total, 0);

  const back = await reactivateAccount(db, auth.user.id, { by: 'albino' });
  assert.ok(back.ok && back.account.suspendedAt === null && back.account.suspendedReason === null);
  const again = await logIn(db, email, 'motdepasse-solide');
  assert.ok(again?.token);
  assert.ok(await getAuthContext(db, again.token));
  const events = (await db.select().from(auditLog).where(eq(auditLog.targetId, auth.user.id))).map((e) => e.action);
  assert.ok(events.includes('user.suspended') && events.includes('user.login_suspended') && events.includes('user.reactivated'));
});

test('suspension : compte de l’éditeur protégé, identifiant inconnu refusé', async () => {
  const { auth } = await newUser(db, 'Editeur');
  await db.update(users).set({ isPlatformAdmin: true }).where(eq(users.id, auth.user.id));
  assert.deepEqual(await suspendAccount(db, auth.user.id), { ok: false, error: 'protected' });
  assert.equal((await getAccount(db, auth.user.id))?.suspendedAt, null);
  assert.deepEqual(await suspendAccount(db, '00000000-0000-4000-8000-000000000000'), { ok: false, error: 'not_found' });
  assert.deepEqual(await reactivateAccount(db, 'pas-un-uuid'), { ok: false, error: 'not_found' });
});

test('actions acceptées depuis le CRM', () => {
  assert.equal(AccountActionSchema.safeParse({ action: 'suspend', reason: 'x', by: 'albino' }).success, true);
  assert.equal(AccountActionSchema.safeParse({ action: 'reactivate' }).success, true);
  assert.equal(AccountActionSchema.safeParse({ action: 'delete' }).success, false);
  assert.equal(AccountActionSchema.safeParse({ action: 'suspend', reason: 'x'.repeat(301) }).success, false);
});
