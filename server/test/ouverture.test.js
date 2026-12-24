// Ouverture du CRM : page légère et scripts en cache, écran d'attente sans donnée, service worker qui le montre quand
// l'hébergeur réveille le serveur, et chargement animé (texte, reprise, progression réelle).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { testApp } from './helpers.js';
import { assemble } from '../../scripts/build.mjs';

const lire = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const app = await testApp();
const srv = app.app.listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const base = `http://127.0.0.1:${srv.address().port}`;
test.after(async () => { srv.close(); srv.closeAllConnections(); await app.cleanup(); });

const demander = (p, o = {}) => fetch(base + p, { redirect: 'manual', ...o });
const compte = await demander('/api/auth/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify({ name: 'Alex', email: 'alex@exemple.fr', password: 'motdepasse1' }) });
const cookie = compte.headers.get('set-cookie').split(';')[0];

test('version classique : choisie par le cookie, ses scripts sont servis et gardés comme les autres', async () => {
  const [actuelle, classique, inconnue] = await Promise.all(['', '; bs_version=classique', '; bs_version=../../data'].map(async (c) => (await demander('/', { headers: { cookie: cookie + c } })).text()));
  assert.doesNotMatch(actuelle, /data-version="classique"/);
  assert.match(classique, /<html [^>]*data-version="classique"/);
  assert.equal(inconnue, actuelle);
  const adresses = [...classique.matchAll(/<script(?: id="[^"]+")? src="([^"]+)" defer/g)].map((m) => m[1]);
  assert.ok(adresses.some((a) => a.startsWith('/classique/')) && adresses.some((a) => a.startsWith('/app/')), 'ses fichiers, et ceux qui n’ont pas changé');
  for (const a of adresses) {
    const r = await demander(a);
    assert.equal(r.status, 200, a);
    assert.match(r.headers.get('cache-control'), /immutable/, a);
  }
});

test('le CRM arrive en page légère : chargement d’abord, scripts séparés, versionnés et gardés par le navigateur', async () => {
  const html = await (await demander('/', { headers: { cookie } })).text();
  assert.ok(html.length < 400_000, `page de ${html.length} octets`);
  assert.ok(html.indexOf('id="splash"') < html.indexOf('bs-langue.js'), 'le chargement est posé avant les scripts');
  const adresses = [...html.matchAll(/<script(?: id="[^"]+")? src="([^"]+)" defer/g)].map((m) => m[1]);
  assert.ok(adresses.length > 40, `${adresses.length} scripts`);
  const coeur = adresses.findIndex((a) => /app\.min\.js/.test(a));
  assert.ok(coeur > adresses.findLastIndex((a) => /\/modules\//.test(a)), 'le cœur arrive après les modules');
  for (const a of [adresses[0], adresses[coeur]]) {
    const r = await demander(a), js = await r.text();
    assert.equal(r.status, 200, a);
    assert.match(r.headers.get('cache-control'), /immutable/);
    assert.equal(new URL(a, base).searchParams.get('v'), createHash('sha256').update(js).digest('hex').slice(0, 10), 'la version est celle du contenu');
  }
  // Empreinte d'une autre version (mise en ligne en cours) : servie, mais pas gardée.
  const ailleurs = await demander(adresses[0].replace(/v=.*/, 'v=0000000000'));
  assert.equal(ailleurs.status, 200); assert.equal(ailleurs.headers.get('cache-control'), 'no-cache');
  // La progression affichée est le poids réel des scripts : leur somme fait bien 100 %.
  const total = +/attendu\((\d+)\)/.exec(html)[1], lus = [...html.matchAll(/demarrage\.charge\((\d+)\)/g)].reduce((n, m) => n + +m[1], 0);
  assert.equal(lus, total);
});

test('la page de connexion prépare le CRM : mêmes scripts demandés d’avance, chargement prêt à s’ouvrir', async () => {
  const html = await (await demander('/connexion')).text(), crm = await (await demander('/', { headers: { cookie } })).text();
  const avance = [...html.matchAll(/<link rel="prefetch" as="script" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(avance, [...crm.matchAll(/<script(?: id="[^"]+")? src="([^"]+)" defer/g)].map((m) => m[1]));
  assert.match(html, /BlackStartLoader\.plein\(/);
});

test('version en un seul fichier : tout est dedans, aucun appel au serveur', () => {
  const html = assemble();
  assert.doesNotMatch(html, /<script[^>]+src="\/app\//);
  assert.doesNotMatch(html, /<script[^>]+src="(core|modules)\//);
  assert.ok(html.indexOf('window.BlackStartLoader =') < html.indexOf('id="bs-langue"'));
});

test('écran d’attente : sans compte, sans donnée, sans ressource extérieure', async () => {
  const r = await demander('/ouverture'), html = await r.text();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-cache');
  assert.match(html, /name="robots" content="noindex"/);
  assert.doesNotMatch(html, /BS_SERVER|(src|href)=/, 'ni donnée ni fichier à demander');
});

test('le serveur se reconnaît : une réponse du CRM n’est jamais prise pour celle de l’hébergeur', async () => {
  for (const p of ['/connexion', '/healthz', '/api/rien', '/']) assert.ok((await demander(p)).headers.get('x-blackstart'), p);
  assert.match((await demander('/healthz')).headers.get('cache-control'), /no-store/);
});

// Service worker joué dans un faux navigateur : cache, réseau et horloge tenus par le test.
async function navigateur() {
  const r = await demander('/sw.js'), code = await r.text(), ecran = await (await demander('/ouverture')).text();
  const boites = new Map(), ecoutes = {}, minuteries = [];
  const boite = (nom) => { if (!boites.has(nom)) boites.set(nom, new Map()); const m = boites.get(nom); return { add: async (q) => { m.set(new URL(q.url, base).pathname, new Response(ecran)); }, put: async (u, x) => { m.set(u, x); }, delete: async (u) => m.delete(u), match: async (u) => m.get(u) }; };
  const caches = { open: async (n) => boite(n), keys: async () => [...boites.keys()], delete: async (n) => boites.delete(n), match: async (u) => { for (const m of boites.values()) if (m.has(u)) return m.get(u).clone(); } };
  const ctx = { self: { addEventListener: (t, f) => { ecoutes[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } }, caches, URL, Promise, Request: class { constructor(u) { this.url = u; } }, setTimeout: (f, ms, v) => { minuteries.push({ ms, sonne: () => f(v) }); }, fetch: (q) => ctx.reseau(q), reseau: null };
  vm.runInNewContext(code, ctx);
  const cycle = async (t) => { const p = []; ecoutes[t]({ waitUntil: (x) => p.push(x) }); await Promise.all(p); };
  const ouvrir = (chemin, o = {}) => { let rep = null; ecoutes.fetch({ request: { url: base + chemin, mode: 'navigate', method: 'GET', ...o }, respondWith: (x) => { rep = x; } }); return rep; };
  return { entete: r.headers, code, ecran, boites, boite, minuteries, ctx, cycle, ouvrir };
}
const reponse = (status, entetes = {}) => ({ status, headers: new Headers(entetes), texte: 'hébergeur ' + status });

test('service worker : renouvelé avec l’écran, il ne garde que lui', async () => {
  const n = await navigateur();
  assert.equal(n.entete.get('cache-control'), 'no-cache');
  assert.doesNotMatch(n.code.split('*/')[1], /EMPREINTE/);
  assert.ok(n.code.includes('blackstart-ouverture-' + createHash('sha256').update(n.ecran).digest('hex').slice(0, 12)));
  n.boites.set('blackstart-ouverture-ancien', new Map()); n.boites.set('autre', new Map());
  await n.cycle('install'); await n.cycle('activate');
  assert.equal(n.boites.has('blackstart-ouverture-ancien'), false, 'l’ancien écran est effacé');
  assert.equal(n.boites.has('autre'), true, 'rien d’autre n’est touché');
  assert.deepEqual([...n.boites.get([...n.boites.keys()].find((k) => k.startsWith('blackstart')))?.keys()], ['/ouverture']);
  // Tout sauf l'ouverture du CRM passe à côté de lui.
  assert.equal(n.ouvrir('/api/data/x', { mode: 'cors' }), null);
  assert.equal(n.ouvrir('/api/auth/logout'), null);
  assert.equal(n.ouvrir('/', { method: 'POST' }), null);
});

test('service worker : serveur éveillé, sa réponse ; serveur endormi, lent ou coupé, l’écran animé', async () => {
  const n = await navigateur(); await n.cycle('install'); await n.cycle('activate');
  const essai = async (reseau, chemin = '/') => { n.ctx.reseau = reseau; const r = await n.ouvrir(chemin); return r.texte || (await r.text() === n.ecran ? 'écran' : 'autre'); };
  assert.equal(await essai(async () => reponse(200, { 'X-Blackstart': '1' })), 'hébergeur 200');
  assert.equal(await essai(async () => reponse(503, { 'x-render-routing': 'hibernate-pending-wake' })), 'écran');
  assert.equal(await essai(async () => reponse(502), '/connexion'), 'écran');
  assert.equal(await essai(async () => reponse(503, { 'X-Blackstart': '1' })), 'hébergeur 503', 'une erreur du CRM reste visible');
  assert.equal(await essai(async () => { throw new Error('coupé'); }), 'écran');
  // Réseau muet : l'écran arrive quand le délai sonne, pas avant.
  n.minuteries.length = 0; n.ctx.reseau = () => new Promise(() => {});
  const muet = n.ouvrir('/'); await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(n.minuteries.length, 1); n.minuteries[0].sonne();
  assert.equal(await (await muet).text(), n.ecran);
  // L'écran vient d'avoir une réponse du serveur : la page suivante est attendue, sans délai ni boucle.
  await n.boite([...n.boites.keys()][0]).put('/ouverture/pret', new Response(''));
  n.minuteries.length = 0; let livrer; n.ctx.reseau = () => new Promise((ok) => { livrer = ok; });
  const attendu = n.ouvrir('/'); await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(n.minuteries.length, 0); livrer(reponse(200, { 'X-Blackstart': '1' }));
  assert.equal((await attendu).texte, 'hébergeur 200');
});

test('écran d’attente : une demande restée sans réponse ne bloque pas l’ouverture', async () => {
  let maintenant = 1_000_000, battre, ouvert = 0; const demandes = [], dits = [];
  const page = { window: { BlackStartLoader: { mot: (c) => c, plein: () => ({ inconnu: (t) => dits.push(t) }) }, addEventListener() {} }, navigator: { onLine: true }, location: { pathname: '/', reload: () => { ouvert++; } }, Date: { now: () => maintenant }, setInterval: (f) => { battre = f; }, fetch: () => new Promise((ok) => demandes.push(ok)), Promise };
  vm.runInNewContext(lire('app/core/ouverture.js'), page);
  const passer = (s) => { for (let i = 0; i < s; i += 2.5) { maintenant += 2500; battre(); } };
  passer(12.5); assert.equal(demandes.length, 1, 'une seule demande pendant que l’hébergeur réveille le serveur');
  passer(5); assert.equal(demandes.length, 2, 'perdue : une autre part');
  passer(50); assert.deepEqual([...new Set(dits)], ['serveur', 'reveil', 'long']);
  demandes.at(-1)({ ok: true, json: () => ({ ok: true }) }); demandes[0]({ ok: true, json: () => ({ ok: true }) });
  await new Promise((ok) => setTimeout(ok, 10));
  assert.equal(ouvert, 1, 'le CRM ne s’ouvre qu’une fois');
});

test('chargement : texte échappé, mêmes mots en anglais, dessin repris quand la page se redessine', async () => {
  const charger = (langue) => {
    const elements = new Map(), w = { matchMedia: () => ({ matches: false }) };
    const ctx = { window: w, document: { getElementById: (id) => elements.get(id) || null, documentElement: { getAttribute: () => null } }, localStorage: { getItem: () => langue }, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, matchMedia: w.matchMedia, setTimeout() {}, requestAnimationFrame() {}, Promise, Date, Math, JSON, String };
    vm.runInNewContext(lire('app/core/chargeur.js'), ctx);
    return { L: w.BlackStartLoader, elements };
  };
  const fr = charger('fr').L, en = charger('en').L;
  assert.match(fr.mini('<b>Envoi</b>…'), /&lt;b&gt;Envoi&lt;\/b&gt;…/);
  assert.match(fr.mini(), /aria-label="Chargement…"/);
  assert.match(en.zone(), /<span>Loading…<\/span>/);
  for (const c of ['connexion', 'serveur', 'reveil', 'long', 'coupe', 'modules', 'donnees', 'affichage', 'pret']) assert.notEqual(fr.mot(c), en.mot(c), c);
  // Même attente redessinée : même HTML, donc même dessin ; attente finie puis nouvelle : autre dessin.
  const { L, elements } = charger('fr'), a = L.zone('Chargement des mails…'), id = /id="(bscl\d+)"/.exec(a)[1], el = { isConnected: true };
  elements.set(id, el); await new Promise((ok) => setTimeout(ok, 5));
  assert.equal(L.zone('Chargement des mails…'), a);
  el.isConnected = false;
  assert.notEqual(L.zone('Chargement des mails…'), a);
});
