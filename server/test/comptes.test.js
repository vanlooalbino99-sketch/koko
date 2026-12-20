// Rubrique « Comptes SaaS » : le serveur du CRM liste, suspend et réactive les comptes du SaaS avec sa clé,
// sans jamais la donner au navigateur ; seuls les administrateurs du CRM peuvent suspendre ou réactiver.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import { testApp } from './helpers.js';
import { comptesRoutes } from '../src/routes/comptes.js';

const KEY = 'cle-saas-de-test-0123456789abcdef';
const ID = '3f6c1d2e-8a4b-4c5d-9e0f-112233445566';
let saas, saasUrl, calls = [], made, server, base, admin, marie, marieId;
const JSONH = { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' };
const call = (cookie, method, path, body) => fetch(base + path, { method, headers: { ...JSONH, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });

before(async () => {
  // Faux SaaS : vérifie la clé, renvoie la liste ou applique l'action.
  saas = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      calls.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: raw ? JSON.parse(raw) : null });
      res.setHeader('content-type', 'application/json');
      if (req.headers.authorization !== `Bearer ${KEY}`) { res.statusCode = 401; return res.end(JSON.stringify({ error: 'Clé invalide.' })); }
      const u = new URL(req.url, 'http://x');
      if (req.method === 'GET' && u.pathname === '/api/admin/accounts') {
        return res.end(JSON.stringify({ accounts: [{ id: ID, name: 'Nadia', email: 'nadia@exemple.fr', suspendedAt: null }], total: 1, counts: { all: 1, active: 1, suspended: 0 }, params: Object.fromEntries(u.searchParams) }));
      }
      if (req.method === 'POST' && u.pathname === `/api/admin/accounts/${ID}`) {
        const b = JSON.parse(raw);
        return res.end(JSON.stringify({ account: { id: ID, name: 'Nadia', suspendedAt: b.action === 'suspend' ? new Date().toISOString() : null, suspendedReason: b.reason ?? null, suspendedBy: b.by ?? null } }));
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Compte introuvable.', code: 'not_found' }));
    });
  });
  await new Promise((r) => saas.listen(0, r));
  saasUrl = `http://127.0.0.1:${saas.address().port}`;
  made = await testApp({ visiteurs: { saasUrl, saasKey: KEY } });
  await new Promise((r) => { server = made.app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  let r = await fetch(base + '/api/auth/setup', { method: 'POST', headers: JSONH, body: JSON.stringify({ name: 'Albino', email: 'admin@exemple.fr', password: 'motdepasse-solide-1' }) });
  admin = r.headers.get('set-cookie').split(';')[0];
  r = await call(admin, 'POST', '/api/users', { name: 'Marie Curie', email: 'marie@exemple.fr', password: 'motdepasse-solide-2', role: 'membre' });
  marieId = (await r.json()).user.id;
  r = await fetch(base + '/api/auth/login', { method: 'POST', headers: JSONH, body: JSON.stringify({ email: 'marie@exemple.fr', password: 'motdepasse-solide-2' }) });
  marie = r.headers.get('set-cookie').split(';')[0];
});
after(async () => { server.close(); saas.close(); await made.cleanup(); });

test('liste des comptes : clé envoyée au SaaS, jamais au navigateur, paramètres filtrés', async () => {
  let r = await call(admin, 'GET', '/api/comptes-saas/etat');
  assert.deepEqual(await r.json(), { configure: true, saas: saasUrl, admin: true, raison: null });
  r = await call(admin, 'GET', '/api/comptes-saas/liste?q=nadia&status=suspended&offset=50&autre=1');
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.ok(!text.includes(KEY));
  assert.deepEqual(JSON.parse(text).params, { q: 'nadia', status: 'suspended', offset: '50' });
  assert.equal(calls.at(-1).auth, `Bearer ${KEY}`);
});

test('suspendre puis réactiver : motif et nom de l’administrateur transmis au SaaS', async () => {
  let r = await call(admin, 'POST', `/api/comptes-saas/${ID}/suspendre`, { motif: '  Impayé depuis 2 mois ' });
  assert.equal(r.status, 200);
  assert.ok((await r.json()).account.suspendedAt);
  assert.deepEqual(calls.at(-1).body, { action: 'suspend', reason: 'Impayé depuis 2 mois', by: 'Albino' });
  r = await call(admin, 'POST', `/api/comptes-saas/${ID}/reactiver`, {});
  assert.equal((await r.json()).account.suspendedAt, null);
  assert.deepEqual(calls.at(-1).body, { action: 'reactivate', by: 'Albino' });
  // Identifiant mal formé : refusé sans appeler le SaaS ; compte inconnu du SaaS : 404 relayé.
  const n = calls.length;
  assert.equal((await call(admin, 'POST', '/api/comptes-saas/../suspendre', {})).status, 404);
  assert.equal((await call(admin, 'POST', '/api/comptes-saas/pas-un-id/suspendre', {})).status, 404);
  assert.equal(calls.length, n);
  r = await call(admin, 'POST', '/api/comptes-saas/00000000-0000-4000-8000-000000000000/suspendre', {});
  assert.equal(r.status, 404);
  assert.equal((await r.json()).code, 'not_found');
});

test('accès : connexion exigée, membre en lecture seule, rubrique fermée par l’administrateur', async () => {
  assert.equal((await fetch(base + '/api/comptes-saas/liste', { headers: JSONH })).status, 401);
  assert.equal((await call(marie, 'GET', '/api/comptes-saas/liste')).status, 200);
  assert.equal((await (await call(marie, 'GET', '/api/comptes-saas/etat')).json()).admin, false);
  const n = calls.length;
  let r = await call(marie, 'POST', `/api/comptes-saas/${ID}/suspendre`, {});
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, 'admin');
  assert.equal((await call(marie, 'POST', `/api/comptes-saas/${ID}/reactiver`, {})).status, 403);
  assert.equal(calls.length, n, 'rien n’est parti vers le SaaS');
  // Sans l'en-tête anti-CSRF, aucune écriture.
  r = await fetch(base + `/api/comptes-saas/${ID}/suspendre`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: admin }, body: '{}' });
  assert.equal(r.status, 403);
  await call(admin, 'PATCH', `/api/users/${marieId}`, { acces: ['today', 'prospects'] });
  r = await call(marie, 'GET', '/api/comptes-saas/liste');
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, 'acces');
});

async function mini(opts) {
  const app = express();
  app.use((req, _res, next) => { req.user = { role: 'admin', name: 'Albino' }; next(); });
  app.use(express.json());
  app.use('/c', comptesRoutes(opts));
  const s = await new Promise((res) => { const x = app.listen(0, () => res(x)); });
  return { url: `http://127.0.0.1:${s.address().port}/c`, close: () => s.close() };
}

test('sans clé, clé refusée, SaaS pas à jour ou endormi : message clair', async () => {
  let m = await mini({ saasUrl: 'https://saas.exemple', saasKey: null });
  assert.equal((await (await fetch(m.url + '/etat')).json()).raison, 'SAAS_ANALYTICS_KEY manquante.');
  let r = await fetch(m.url + '/liste');
  assert.equal(r.status, 503);
  assert.equal((await r.json()).code, 'config');
  m.close();

  m = await mini({ saasUrl, saasKey: 'mauvaise-cle-de-test-0123456789' });
  r = await fetch(m.url + '/liste');
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'cle');
  m.close();

  m = await mini({ saasUrl: 'https://saas.exemple', saasKey: KEY, fetchImpl: async () => new Response('<html>404</html>', { status: 404 }) });
  r = await fetch(m.url + '/liste');
  assert.equal((await r.json()).code, 'version');
  m.close();

  m = await mini({ saasUrl: 'https://saas.exemple', saasKey: KEY, fetchImpl: async () => new Response('<html>Service waking up</html>', { status: 200 }) });
  r = await fetch(m.url + '/liste');
  assert.equal((await r.json()).code, 'reveil');
  m.close();

  m = await mini({ saasUrl: 'https://saas.exemple', saasKey: KEY, fetchImpl: async () => { const e = new Error('délai'); e.name = 'TimeoutError'; throw e; } });
  r = await fetch(m.url + `/${ID}/suspendre`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 504);
  assert.match((await r.json()).error, /se réveille/);
  m.close();
});
