// Les deux cartes (« Carte des clients » et « Visiteurs en direct ») dans les trois versions du CRM : molette, glisser, clic
// sur un groupe, sur une ville ou sur un lieu où plusieurs personnes se trouvent, et gestes du téléphone.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const KEY = 'cle-saas-e2e-0123456789abcdefgh';
let server, base, dir, db, hub, browser, etatConnecte, saas;

const il = (s) => new Date(Date.now() - s * 1000).toISOString();
const NADIA = { id: '6f1d2c3b-1a2b-4c3d-8e9f-0a1b2c3d4e5f', name: 'Nadia Kamau', email: 'nadia@exemple.co.ke', org: 'Kamau Telecom', plan: 'advanced', createdAt: il(86400 * 3) };
const NAIROBI = { country: 'KE', region: 'Nairobi County', city: 'Nairobi', lat: -1.29, lon: 36.82 };
const PARIS = { country: 'FR', region: 'Ile-de-France', city: 'Paris', lat: 48.86, lon: 2.35 };
const visite = (id, user, path, title, lieu) => ({ id, user, path, title, ...lieu, device: 'desktop', browser: 'Chrome', os: 'macOS', source: 'Google', sessionStartedAt: il(200), sessionPages: 2, sessions: 1, firstSeenAt: il(200), lastSeenAt: il(4), seconds: 20 });
const DIRECT = [
  visite(`u:${NADIA.id}:desktop:Chrome:macOS`, NADIA, '/dashboard', 'Tableau de bord', NAIROBI),
  visite('navAnonNairobi0000001', null, '/pricing', 'Offres', NAIROBI),
  visite('navAnonParis000000001', null, '/', 'AI Closer Pro', PARIS),
];
// À l'échelle de la France, Lyon et ses voisines ne font qu'un groupe ; les autres villes sont seules.
const FICHES = ['Lyon', 'Lyon', 'Lyon', 'Villeurbanne', 'Bron', 'Paris', 'Paris', 'Marseille', 'Bordeaux', 'Lille'].map((ville, i) => ({ id: 'e2e-' + i, entreprise: 'Société ' + (i + 1), ville, statut: i % 3 ? 'a_appeler' : 'client_signe', events: [], tags: [] }));
const PERIODE = {
  days: 1, from: il(86400), to: il(0), timeZone: 'UTC', unit: 'hour', series: [], sources: [], countries: [], cities: [], devices: [], pages: [],
  totals: { visitors: 3, sessions: 3, pageviews: 6, members: 1, signups: 0, returning: 0, avgPageSeconds: 20 },
};

before(async () => {
  saas = createServer((req, res) => {
    const vue = new URL(req.url, 'http://saas').searchParams.get('view');
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(vue === 'live' ? { at: il(0), total: 3, loggedIn: 1, visitors: DIRECT } : vue === 'overview' ? PERIODE : { more: false, people: [] }));
  });
  await new Promise((r) => saas.listen(0, r));
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-cartes-'));
  const made = await createApp({ dataDir: dir, visiteurs: { saasUrl: `http://127.0.0.1:${saas.address().port}`, saasKey: KEY } });
  ({ db, hub } = made);
  await new Promise((r) => { server = made.app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined) });
  const ctx = await browser.newContext({ locale: 'fr-FR' }), page = await ctx.newPage();
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Vanloo Albino');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/', { timeout: 60000 });
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded, null, { timeout: 60000 });
  const version = await page.evaluate(() => window.bsEquipe.etat().version);
  await page.evaluate((prospects) => window.__bsStore.set({ prospects }), FICHES);
  await page.waitForFunction((v) => { const s = window.bsEquipe.etat(); return s.version > v && !s.enAttente; }, version, { timeout: 30000 }); // enregistré
  etatConnecte = await ctx.storageState();
  await ctx.close();
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); saas?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

// Une page du CRM dans la version voulue, et de quoi lire sa carte. Le plan plutôt que le satellite : pas d'image à attendre.
async function ouvrir(version, options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 760 }, locale: 'fr-FR', reducedMotion: 'reduce', storageState: etatConnecte, ...options });
  if (version !== 'actuelle') await ctx.addCookies([{ name: 'bs_version', value: version, url: base }]);
  await ctx.addInitScript(() => { localStorage.setItem('bs-visiteurs-fond', 'vecteur'); if (!localStorage.getItem('bs-carte-vue')) localStorage.setItem('bs-carte-vue', 'carte'); });
  const page = await ctx.newPage(), erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'), null, { timeout: 60000 });
  return {
    page, erreurs, fermer: () => ctx.close(),
    async carte(rubrique, toile, lieux) {
      await page.evaluate((r) => { location.hash = '#/' + r; }, rubrique);
      await page.waitForFunction(([t, n]) => { const c = document.querySelector(t); return c && c.bsCarte && !c.bsCarte.etat().vol && c.bsCarte.etat().lieux.length >= n; }, [toile, lieux], { timeout: 30000 });
      await page.locator(toile).evaluate((c) => c.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(500); // le cadrage de l'ouverture
      const etat = () => page.locator(toile).evaluate((c) => c.bsCarte.etat());
      const calme = async () => { await page.waitForTimeout(80); await page.waitForFunction((t) => !document.querySelector(t).bsCarte.etat().vol, toile); await page.waitForTimeout(80); return etat(); };
      const defilement = () => page.locator(toile).evaluate((c) => { let s = 0; for (let e = c; e; e = e.parentElement) s += e.scrollTop; return Math.round(s); });
      const point = async (x, y) => { const b = await page.locator(toile).boundingBox(); return [b.x + x, b.y + y]; };
      // Un lieu visible, sous aucune commande de la carte.
      const libre = (e, l) => l.x > 30 && l.y > 30 && l.x < e.taille[0] - 30 && l.y < e.taille[1] - 30 && !e.pris.some((r) => l.x > r.x && l.x < r.x + r.w && l.y > r.y && l.y < r.y + r.h);
      return { etat, calme, defilement, point, libre };
    },
  };
}

for (const version of ['actuelle', 'classique', 'violette']) {
  test(`version ${version} : la carte des clients`, async () => {
    const { page, erreurs, carte, fermer } = await ouvrir(version);
    const c = await carte('carte', '.bsc-canvas', 2);
    // La molette fait défiler la page ; avec Ctrl, elle zoome la carte et la page ne bouge pas.
    let e = await c.calme(), [x, y] = await c.point(e.taille[0] * 0.55, e.taille[1] * 0.45), haut = await c.defilement();
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 60);
    await page.waitForTimeout(400);
    assert.notEqual(await c.defilement(), haut, 'la molette fait défiler la page');
    assert.equal((await c.etat()).k, e.k, 'la molette seule ne zoome pas');
    haut = await c.defilement();
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    await page.keyboard.up('Control');
    await page.waitForTimeout(300);
    assert.ok((await c.etat()).k > e.k * 1.2, 'Ctrl + molette zoome');
    assert.equal(await c.defilement(), haut, 'et la page ne bouge pas');
    // Un groupe s'ouvre d'un clic.
    await page.click('.bsc-tools [data-act=home]');
    e = await c.calme();
    const groupe = e.lieux.find((l) => l.groupe > 1 && c.libre(e, l));
    assert.ok(groupe, 'un groupe à l’écran : ' + JSON.stringify(e.lieux));
    await page.mouse.click(...await c.point(groupe.x, groupe.y));
    const ouvert = await c.calme();
    assert.ok(ouvert.k > e.k * 1.05, 'le groupe s’ouvre');
    assert.ok(!ouvert.lieux.some((l) => l.key === groupe.key), 'ses villes sont séparées');
    // En vue réaliste, cliquer sur une ville la choisit et garde la vue réaliste.
    await page.click('.bsc-mode [data-vue=reel]');
    e = await c.calme();
    const ville = e.lieux.find((l) => l.groupe === 1 && c.libre(e, l));
    assert.ok(ville, 'une ville seule à l’écran : ' + JSON.stringify(e.lieux));
    await page.mouse.click(...await c.point(ville.x, ville.y));
    await page.waitForSelector('.bsc-spot:not([hidden]) b');
    assert.equal(await page.getAttribute('.bsc-mode [data-vue=reel]', 'aria-pressed'), 'true', 'la vue réaliste reste choisie');
    assert.equal(await page.evaluate(() => localStorage.getItem('bs-carte-vue')), 'reel');
    // La ville choisie dans la liste vient au centre, sans se fondre dans sa voisine.
    if (version !== 'classique') await page.click('[data-act=unsel]'); // la ville choisie avait pris la place de la liste
    await page.click('.bsc-place >> nth=0');
    e = await c.calme();
    const nom = await page.textContent('.bsc-spot b');
    assert.ok(e.etiquettes.some((t) => t.nom === nom), nom + ' à l’écran : ' + JSON.stringify(e.etiquettes.map((t) => t.nom)));
    assert.deepEqual(erreurs, []);
    await fermer();
  });

  test(`version ${version} : les visiteurs en direct`, async () => {
    const { page, erreurs, carte, fermer } = await ouvrir(version);
    const c = await carte('visiteurs', '.bsv-canvas', 2);
    // Glisser vers la gauche : on va vers l'est.
    let e = await c.calme(), [x, y] = await c.point(e.taille[0] * 0.6, e.taille[1] * 0.35);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 120, y, { steps: 6 });
    await page.waitForTimeout(120);
    await page.mouse.up();
    assert.ok((await c.calme()).centre.lon > e.centre.lon, 'la carte suit la main');
    // Deux personnes à Nairobi : le clic dit qui, et sur quelle page.
    await page.click('[data-act=cadrer]');
    e = await c.calme();
    const nairobi = e.lieux.find((l) => l.key === 'l:-1.29,36.82');
    assert.equal(nairobi?.n, 2, JSON.stringify(e.lieux));
    await page.mouse.click(...await c.point(nairobi.x, nairobi.y));
    await page.waitForSelector('.bsv-lieu:not([hidden])');
    const panneau = await page.textContent('.bsv-lieu');
    assert.match(panneau, /Nairobi/);
    assert.match(panneau, /Nadia Kamau\s*Tableau de bord/);
    assert.match(panneau, /Visiteur anonyme/);
    await page.click('.bsv-lieu header button');
    await page.waitForFunction(() => !document.querySelector('.bsv-lieu:not([hidden])'));
    assert.deepEqual(erreurs, []);
    await fermer();
  });
}

for (const version of ['actuelle', 'classique']) { // la version violette a la page de la version actuelle
  test(`version ${version}, sur un téléphone : la page défile sous le doigt et le lieu choisi reste visible`, async () => {
    const { page, erreurs, carte, fermer } = await ouvrir(version, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const c = await carte('visiteurs', '.bsv-canvas', 2);
    const cdp = await page.context().newCDPSession(page), doigt = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    let e = await c.calme(), [x, y] = await c.point(e.taille[0] / 2, e.taille[1] * 0.7);
    const haut = await c.defilement();
    await doigt('touchStart', [{ x, y }]);
    for (let i = 1; i <= 12; i++) { await doigt('touchMove', [{ x, y: y - i * 12 }]); await page.waitForTimeout(16); }
    await doigt('touchEnd', []);
    await page.waitForTimeout(600);
    assert.ok(await c.defilement() > haut + 60, 'la page défile');
    assert.deepEqual((await c.etat()).centre, e.centre, 'la carte ne bouge pas');
    // Un appui sur Nairobi ouvre la liste des personnes, et elle seule ; Nairobi reste au-dessus.
    await page.locator('.bsv-canvas').evaluate((t) => t.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    e = await c.etat();
    const nairobi = e.lieux.find((l) => l.key === 'l:-1.29,36.82');
    await page.touchscreen.tap(...await c.point(nairobi.x, nairobi.y));
    await page.waitForSelector('.bsv-lieu:not([hidden])');
    e = await c.calme();
    const l = e.lieux.find((i) => i.key === 'l:-1.29,36.82'), panneau = await page.locator('.bsv-lieu').boundingBox(), [, py] = await c.point(l.x, l.y);
    assert.ok(py + l.r < panneau.y, 'Nairobi au-dessus de son panneau : ' + Math.round(py) + ' et ' + Math.round(panneau.y));
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.bsv-drawer:not([hidden])').count(), 0, 'le même appui n’ouvre pas aussi un parcours');
    assert.deepEqual(erreurs, []);
    await fermer();
  });
}
