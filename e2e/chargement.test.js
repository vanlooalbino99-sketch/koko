// Chargement animé du CRM : de la connexion à l'écran prêt, dans une page qui attend, et quand l'hébergeur réveille le
// serveur. Un petit relais joue l'hébergeur : il peut endormir le serveur comme le fait une offre gratuite.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';
import { assemble } from '../scripts/build.mjs';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const COMPTE = { name: 'Alex Martin', email: 'alex@exemple.fr', password: 'motdepasse1' };
let server, base, dir, db, hub, browser, relais, hebergeur, endormi = null;
const errors = [];

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-chargement-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((ok) => { server = made.app.listen(0, '127.0.0.1', ok); });
  base = `http://127.0.0.1:${server.address().port}`;
  await fetch(base + '/api/auth/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify(COMPTE) });
  // Endormi : une page reçoit l'écran de l'hébergeur (503), un appel de données est retenu jusqu'au réveil.
  const relayer = (q, s) => {
    const r = http.request({ host: '127.0.0.1', port: server.address().port, path: q.url, method: q.method, headers: q.headers }, (x) => { s.writeHead(x.statusCode, x.headers); x.pipe(s); });
    r.on('error', () => s.destroy()); q.pipe(r);
  };
  relais = http.createServer((q, s) => {
    if (!endormi) return relayer(q, s);
    if (!/text\/html/.test(q.headers.accept || '')) return endormi.promesse.then(() => relayer(q, s));
    s.writeHead(503, { 'Content-Type': 'text/html', 'x-render-routing': 'hibernate-pending-wake' }); s.end('<title>Écran de l’hébergeur</title>');
  });
  await new Promise((ok) => relais.listen(0, '127.0.0.1', ok));
  hebergeur = `http://127.0.0.1:${relais.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined) });
});
after(async () => {
  await browser?.close(); hub?.close(); relais?.closeAllConnections(); relais?.close(); server?.closeAllConnections(); server?.close(); await db?.close();
  rmSync(dir, { recursive: true, force: true });
});

// Le navigateur note tout ce que le chargement affiche : pourcentages, étapes, instant de l'introduction à l'ouverture.
const noter = () => {
  window.__vu = { pct: [], etapes: [], debut: null };
  new MutationObserver(() => {
    const v = window.__vu, j = document.querySelector('.bscl-jauge'), e = document.querySelector('.bscl-etape'), f = document.querySelector('#splash .bscl-fleche');
    if (f && v.debut === null) { const a = f.getAnimations()[0]; v.debut = a ? Math.round(a.currentTime) : -1; }
    if (j && j.hasAttribute('aria-valuenow') && v.pct.at(-1)?.[0] !== +j.getAttribute('aria-valuenow')) v.pct.push([+j.getAttribute('aria-valuenow'), !!(window.__bsStore && window.__bsStore.get().loaded)]);
    if (e && e.textContent && v.etapes.at(-1) !== e.textContent) v.etapes.push(e.textContent);
  }).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });
};
async function ouvrir(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
  await ctx.addInitScript(noter);
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page };
}
async function connecter(page, adresse = base) {
  await page.goto(adresse + '/connexion');
  await page.fill('input[name=email]', COMPTE.email);
  await page.fill('input[name=password]', COMPTE.password);
  await page.click('button[type=submit]');
}
const pret = (page) => page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));

test('de la connexion au CRM : bouton au travail, une seule introduction, progression réelle', async () => {
  // Sans service worker : il demande la page lui-même, et le réseau lent simulé ici ne le toucherait pas.
  const { ctx, page } = await ouvrir({ serviceWorkers: 'block' });
  let repondre; const verification = new Promise((ok) => { repondre = ok; });
  await page.route('**/api/auth/login', async (r) => { await verification; await r.continue(); });
  await page.route((u) => u.pathname === '/', async (r) => { await new Promise((ok) => setTimeout(ok, 900)); await r.continue(); });
  await connecter(page);
  assert.equal((await page.textContent('button[type=submit] .bscl-mini')).trim(), 'Connexion…');
  repondre();
  await pret(page);
  const vu = await page.evaluate(() => window.__vu);
  assert.ok(vu.debut > 300, `l’introduction continue dans le CRM (reprise à ${vu.debut} ms), elle ne recommence pas`);
  const valeurs = vu.pct.map((p) => p[0]);
  assert.deepEqual(valeurs, [...valeurs].sort((a, b) => a - b), 'le pourcentage ne recule jamais : ' + valeurs);
  assert.equal(valeurs.at(-1), 100);
  assert.ok(vu.pct.every(([v, charge]) => v <= 70 || charge), 'au-delà de 70 %, les données sont vraiment arrivées : ' + JSON.stringify(vu.pct));
  assert.ok(await page.isVisible('.shell, .sidebar'));

  // Mauvais mot de passe : le bouton redevient un bouton.
  await ctx.clearCookies(); await page.unroute('**/api/auth/login');
  await page.goto(base + '/connexion');
  await page.fill('input[name=email]', COMPTE.email); await page.fill('input[name=password]', 'pas le bon'); await page.click('button[type=submit]');
  await page.waitForFunction(() => { const b = document.querySelector('button[type=submit]'); return !b.disabled && b.textContent === 'Se connecter'; });
  assert.equal(await page.locator('#splash').count(), 0);
  await ctx.close();
});

test('réouverture : le chargement part dès que le CRM est prêt, sans rejouer l’introduction entière', async () => {
  const { ctx, page } = await ouvrir();
  await connecter(page); await pret(page);
  await page.addInitScript(() => {
    window.__t = {};
    const suivre = () => {
      if (!window.__t.charge && window.__bsStore && window.__bsStore.get().loaded) window.__t.charge = performance.now();
      if (window.__t.charge && document.getElementById('splash')?.classList.contains('hide')) { window.__t.parti = performance.now(); return; }
      requestAnimationFrame(suivre);
    };
    suivre();
  });
  await page.reload();
  await page.waitForFunction(() => window.__t.parti);
  const t = await page.evaluate(() => window.__t);
  assert.ok(t.parti - t.charge < 6000, `parti ${Math.round(t.parti - t.charge)} ms après les données`);
  await ctx.close();
});

test('page qui attend ses données : le dessin continue quand la page se redessine, puis laisse sa place', async () => {
  const { ctx, page } = await ouvrir();
  await connecter(page); await pret(page);
  let livrer; const attente = new Promise((ok) => { livrer = ok; });
  await page.route('**/api/mail/comptes', async (r) => { await attente; await r.continue(); });
  await page.evaluate(() => { location.hash = '#/mail'; });
  const zone = page.locator('.bscl-zone');
  await zone.waitFor();
  assert.equal((await zone.textContent()).trim(), 'Chargement de votre messagerie…');
  await page.waitForTimeout(700);
  const instant = () => page.evaluate(() => document.querySelector('.bscl-zone .bscl-fleche').getAnimations()[0].currentTime);
  const avant = await instant();
  await page.click('[data-onglet=envoyes]'); await page.waitForTimeout(60);
  assert.ok(await instant() >= avant, 'le dessin ne recommence pas');
  livrer();
  await zone.waitFor({ state: 'detached' });
  await ctx.close();
});

test('serveur endormi par l’hébergeur : notre écran, sans faux pourcentage, puis le CRM s’ouvre seul', async () => {
  const { ctx, page } = await ouvrir();
  await connecter(page, hebergeur); await pret(page);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.close();
  let reveiller; endormi = { promesse: new Promise((ok) => { reveiller = ok; }) };
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(hebergeur + '/');
  await p.waitForFunction(() => document.querySelector('.bscl-etape')?.textContent === 'Démarrage du serveur');
  assert.equal(await p.textContent('.bscl-pct'), '', 'la durée du réveil est inconnue : aucun pourcentage');
  assert.notEqual(await p.title(), 'Écran de l’hébergeur');
  await p.waitForFunction(() => /en veille/.test(document.querySelector('.bscl-etape').textContent));
  endormi = null; reveiller();
  await pret(p);
  const vu = await p.evaluate(() => window.__vu);
  assert.ok(vu.debut > 1500, `l’introduction n’est pas rejouée après le réveil (${vu.debut} ms)`);
  await ctx.close();
});

test('version en un seul fichier : elle s’ouvre sans serveur, le pourcentage ne recule jamais', async () => {
  const fichier = join(dir, 'crm.html'), demandes = [];
  writeFileSync(fichier, assemble());
  const { ctx, page } = await ouvrir();
  page.on('request', (r) => { if (!/^(data|blob):|fonts\.g/.test(r.url())) demandes.push(r.url()); });
  await page.goto('file://' + fichier);
  await page.waitForFunction(() => window.__vu.pct.length && !document.getElementById('splash'));
  const valeurs = await page.evaluate(() => window.__vu.pct.map((p) => p[0]));
  assert.deepEqual(valeurs, [...valeurs].sort((a, b) => a - b), 'le pourcentage ne recule jamais : ' + valeurs);
  assert.equal(valeurs.at(-1), 100);
  assert.deepEqual(demandes, ['file://' + fichier], 'aucun autre appel');
  await ctx.close();
});

test('téléphone et mouvements réduits : le dessin tient dans l’écran et reste immobile', async () => {
  const { ctx, page } = await ouvrir({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  await page.route('**/healthz', () => {}); // le serveur ne répond pas encore : l'écran reste
  await page.goto(base + '/ouverture');
  await page.waitForSelector('#splash .bscl-nom');
  const m = await page.evaluate(() => {
    const r = document.querySelector('.bscl-corps').getBoundingClientRect();
    return { gauche: r.left, droite: innerWidth - r.right, haut: r.top, bas: innerHeight - r.bottom, deborde: document.documentElement.scrollWidth - innerWidth, animations: document.querySelector('.bscl').getAnimations({ subtree: true }).length };
  });
  assert.ok(m.gauche >= 8 && m.droite >= 8 && m.haut >= 8 && m.bas >= 8, JSON.stringify(m));
  assert.equal(m.deborde, 0); assert.equal(m.animations, 0);
  await ctx.close();
});

test('aucune erreur dans les pages', () => assert.deepEqual(errors, []));
