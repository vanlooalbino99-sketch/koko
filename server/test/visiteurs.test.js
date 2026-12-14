// Rubrique « Visiteurs » : le serveur du CRM lit les visites du SaaS avec sa clé, sans jamais la donner au navigateur.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { testApp } from './helpers.js';
import { visiteursRoutes } from '../src/routes/visiteurs.js';
import express from 'express';

const KEY = 'cle-saas-de-test-0123456789abcdef';
let saas, saasUrl, calls = [], made, server, base, admin, marie, marieId;
const JSONH = { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' };
const call = (cookie, method, path, body) => fetch(base + path, { method, headers: { ...JSONH, Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });

before(async () => {
  // Faux SaaS : vérifie la clé et renvoie la vue demandée.
  saas = createServer((req, res) => {
    calls.push({ url: req.url, auth: req.headers.authorization });
    res.setHeader('content-type', 'application/json');
    if (req.headers.authorization !== `Bearer ${KEY}`) { res.statusCode = 401; return res.end(JSON.stringify({ error: 'Clé invalide.' })); }
    const u = new URL(req.url, 'http://x');
    if (u.searchParams.get('view') === 'live') return res.end(JSON.stringify({ at: new Date().toISOString(), total: 1, loggedIn: 1, visitors: [{ id: 'v1', user: { id: 'u1', name: 'Nadia', email: 'nadia@exemple.fr' }, city: 'Nairobi', country: 'KE' }] }));
    res.end(JSON.stringify({ view: u.searchParams.get('view'), params: Object.fromEntries(u.searchParams) }));
  });
  await new Promise((r) => saas.listen(0, r));
  saasUrl = `http://127.0.0.1:${saas.address().port}`;
  made = await testApp({ visiteurs: { saasUrl, saasKey: KEY } });
  await new Promise((r) => { server = made.app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  let r = await fetch(base + '/api/auth/setup', { method: 'POST', headers: JSONH, body: JSON.stringify({ name: 'Admin', email: 'admin@exemple.fr', password: 'motdepasse-solide-1' }) });
  admin = r.headers.get('set-cookie').split(';')[0];
  r = await call(admin, 'POST', '/api/users', { name: 'Marie Curie', email: 'marie@exemple.fr', password: 'motdepasse-solide-2', role: 'membre' });
  marieId = (await r.json()).user.id;
  r = await fetch(base + '/api/auth/login', { method: 'POST', headers: JSONH, body: JSON.stringify({ email: 'marie@exemple.fr', password: 'motdepasse-solide-2' }) });
  marie = r.headers.get('set-cookie').split(';')[0];
});
after(async () => { server.close(); saas.close(); await made.cleanup(); });

test('lecture des visites : clé envoyée au SaaS, jamais au navigateur', async () => {
  let r = await call(admin, 'GET', '/api/visiteurs/etat');
  assert.deepEqual(await r.json(), { configure: true, saas: saasUrl, raison: null });
  r = await call(admin, 'GET', '/api/visiteurs/live');
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.equal(JSON.parse(text).visitors[0].user.name, 'Nadia');
  assert.ok(!text.includes(KEY));
  assert.equal(calls.at(-1).auth, `Bearer ${KEY}`);
  // Seuls les paramètres prévus passent.
  r = await call(admin, 'GET', '/api/visiteurs/overview?days=7&tz=Africa%2FNairobi&view=people&autre=1');
  assert.deepEqual((await r.json()).params, { view: 'overview', days: '7', tz: 'Africa/Nairobi' });
  r = await call(admin, 'GET', '/api/visiteurs/person?key=abc');
  assert.deepEqual((await r.json()).params, { view: 'person', key: 'abc' });
  assert.equal((await call(admin, 'GET', '/api/visiteurs/inconnue')).status, 404);
});

test('accès : connexion exigée, rubrique ouverte par l’administrateur', async () => {
  assert.equal((await fetch(base + '/api/visiteurs/live', { headers: JSONH })).status, 401);
  assert.equal((await call(marie, 'GET', '/api/visiteurs/live')).status, 200);
  await call(admin, 'PATCH', `/api/users/${marieId}`, { acces: ['today', 'prospects'] });
  const r = await call(marie, 'GET', '/api/visiteurs/live');
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, 'acces');
});

async function mini(opts) {
  const app = express();
  app.use('/v', visiteursRoutes(opts));
  const s = await new Promise((res) => { const x = app.listen(0, () => res(x)); });
  return { url: `http://127.0.0.1:${s.address().port}/v`, close: () => s.close() };
}

test('sans clé : lien non configuré ; clé refusée, SaaS endormi ou injoignable : message clair', async () => {
  let m = await mini({ saasUrl: 'https://saas.exemple', saasKey: null });
  assert.equal((await (await fetch(m.url + '/etat')).json()).raison, 'SAAS_ANALYTICS_KEY manquante.');
  let r = await fetch(m.url + '/live');
  assert.equal(r.status, 503);
  assert.equal((await r.json()).code, 'config');
  m.close();
  m = await mini({ saasUrl: 'https://saas.exemple', saasKey: 'courte' });
  assert.match((await (await fetch(m.url + '/etat')).json()).raison, /trop courte/);
  m.close();

  m = await mini({ saasUrl, saasKey: 'mauvaise-cle-de-test-0123456789' });
  r = await fetch(m.url + '/live');
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'cle');
  m.close();

  // Page de réveil de l'hébergeur (HTML) : réponse sans données.
  m = await mini({ saasUrl: 'https://saas.exemple', saasKey: KEY, fetchImpl: async () => new Response('<html>Service waking up</html>', { status: 200 }) });
  r = await fetch(m.url + '/live');
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'reveil');
  m.close();

  m = await mini({ saasUrl: 'https://saas.exemple', saasKey: KEY, fetchImpl: async () => { const e = new Error('délai'); e.name = 'TimeoutError'; throw e; } });
  r = await fetch(m.url + '/live');
  assert.equal(r.status, 504);
  assert.match((await r.json()).error, /se réveille/);
  m.close();
});

test('plusieurs onglets : une seule demande au SaaS toutes les 4 secondes', async () => {
  let n = 0, t = 0;
  const m = await mini({ saasUrl: 'https://saas.exemple', saasKey: KEY, now: () => t, fetchImpl: async () => { n++; return new Response(JSON.stringify({ total: n }), { status: 200 }); } });
  await fetch(m.url + '/live'); await fetch(m.url + '/live');
  assert.equal(n, 1);
  t = 5000;
  assert.equal((await (await fetch(m.url + '/live')).json()).total, 2);
  m.close();
});
