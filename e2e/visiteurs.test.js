// Analyse › Visiteurs en direct : visites du SaaS (faux SaaS local) en direct, carte, chiffres, parcours d'une
// personne, ajout aux prospects. BS_SHOTS=dossier : captures d'écran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const SHOTS = process.env.BS_SHOTS || '';
const KEY = 'cle-saas-e2e-0123456789abcdefgh';
let server, base, dir, db, hub, browser, page, saas;
const asks = [];
let liveExtra = false; // arrivée d'un visiteur à Lyon et changement de page de Nadia

const now = () => new Date().toISOString();
const ago = (s) => new Date(Date.now() - s * 1000).toISOString();
const NADIA = { id: '6f1d2c3b-1a2b-4c3d-8e9f-0a1b2c3d4e5f', name: 'Nadia Kamau', email: 'nadia@kamau-telecom.co.ke', org: 'Kamau Telecom', plan: 'advanced', createdAt: ago(86400 * 3) };
const NADIA_NAV = 'u:' + NADIA.id + ':desktop:Chrome:macOS';
const DEBUT = { nadia: ago(260), paris: ago(90), dakar: ago(30) }; // une visite garde son heure de début
function live() {
  const visitors = [
      { id: NADIA_NAV, user: NADIA, path: liveExtra ? '/scenarios' : '/dashboard', title: liveExtra ? 'Scénarios' : 'Tableau de bord', country: 'KE', region: 'Nairobi County', city: 'Nairobi', lat: -1.29, lon: 36.82, device: 'desktop', browser: 'Chrome', os: 'macOS', source: 'LinkedIn', sessionStartedAt: DEBUT.nadia, lastSeenAt: ago(5), sessionPages: 4, sessions: 3, firstSeenAt: ago(86400 * 4), demo: false },
      { id: 'navAnonParis000000001', user: null, path: '/pricing', title: 'Offres', country: 'FR', region: 'Ile-de-France', city: 'Paris', lat: 48.86, lon: 2.35, device: 'mobile', browser: 'Safari', os: 'iOS', source: 'Google', sessionStartedAt: DEBUT.paris, lastSeenAt: ago(8), sessionPages: 2, sessions: 1, firstSeenAt: ago(90), demo: false },
      { id: 'navAnonDakar000000001', user: null, path: '/', title: 'AI Closer Pro', country: 'SN', region: 'Dakar', city: 'Dakar', lat: 14.69, lon: -17.44, device: 'mobile', browser: 'Chrome', os: 'Android', source: 'Facebook', sessionStartedAt: DEBUT.dakar, lastSeenAt: ago(2), sessionPages: 1, sessions: 1, firstSeenAt: ago(30), demo: false },
  ];
  if (liveExtra) visitors.push({ id: 'navAnonLyon0000000001', user: null, path: '/pricing', title: 'Offres', country: 'FR', region: 'Auvergne-Rhône-Alpes', city: 'Lyon', lat: 45.76, lon: 4.84, device: 'desktop', browser: 'Firefox', os: 'Windows', source: 'Google', sessionStartedAt: ago(3), lastSeenAt: ago(1), sessionPages: 1, sessions: 1, firstSeenAt: ago(3), demo: false });
  return { at: now(), total: visitors.length, loggedIn: 1, visitors };
}
function overview(days) {
  return {
    days, from: ago(86400 * days), to: now(), timeZone: 'UTC', unit: days === 1 ? 'hour' : 'day',
    totals: { visitors: 42, sessions: 51, pageviews: 133, members: 6, signups: 4, returning: 9, avgPageSeconds: 74 },
    series: [], pages: [{ path: '/', title: 'AI Closer Pro', views: 61, visitors: 40 }, { path: '/pricing', title: 'Offres', views: 30, visitors: 25 }],
    sources: [{ source: 'Google', sessions: 21, visitors: 19 }, { source: 'LinkedIn', sessions: 12, visitors: 10 }],
    countries: [{ country: 'FR', visitors: 25, pageviews: 80 }, { country: 'KE', visitors: 9, pageviews: 30 }],
    cities: [{ city: 'Paris', country: 'FR', lat: 48.86, lon: 2.35, visitors: 18, members: 2 }, { city: 'Nairobi', country: 'KE', lat: -1.29, lon: 36.82, visitors: 7, members: 1 }],
    devices: [{ device: 'desktop', visitors: 25 }, { device: 'mobile', visitors: 15 }, { device: 'tablet', visitors: 2 }],
  };
}
const PEOPLE = { more: false, people: [
  { key: NADIA.id, user: { id: NADIA.id, name: NADIA.name, email: NADIA.email }, lastSeenAt: ago(5), firstSeenAt: ago(86400 * 4), sessions: 3, pageviews: 14, devices: 1, city: 'Nairobi', country: 'KE', device: 'desktop', lastPath: '/dashboard', firstSource: 'LinkedIn', live: true },
  { key: 'navAnonParis000000001', user: null, lastSeenAt: ago(8), firstSeenAt: ago(90), sessions: 1, pageviews: 2, devices: 1, city: 'Paris', country: 'FR', device: 'mobile', lastPath: '/pricing', firstSource: 'Google', live: true },
] };
const PERSON = {
  key: NADIA.id, live: true,
  user: { ...NADIA, lastLoginAt: ago(300), simulations: 5, completedCalls: 3 },
  devices: [{ id: NADIA_NAV, country: 'KE', region: 'Nairobi County', city: 'Nairobi', lat: -1.29, lon: 36.82, device: 'desktop', browser: 'Chrome', os: 'macOS', language: 'fr-FR', firstSeenAt: ago(86400 * 4), lastSeenAt: ago(5), firstSource: 'LinkedIn', firstPath: '/', sessions: 3, pageviews: 14, currentPath: '/dashboard' }],
  views: [
    { device: NADIA_NAV, session: 's3', path: '/dashboard', title: 'Tableau de bord', source: null, campaign: null, country: 'KE', city: 'Nairobi', seconds: 40, at: ago(60), anonymous: false },
    { device: NADIA_NAV, session: 's3', path: '/scenarios', title: 'Scénarios', source: 'Accès direct', campaign: null, country: 'KE', city: 'Nairobi', seconds: 200, at: ago(260), anonymous: false },
    { device: NADIA_NAV, session: 's1', path: '/scenarios', title: 'Scénarios', source: null, campaign: null, country: 'KE', city: 'Nairobi', seconds: 75, at: ago(86400 * 4 - 120), anonymous: false },
    { device: NADIA_NAV, session: 's1', path: '/dashboard', title: 'Tableau de bord', source: 'LinkedIn', campaign: 'lancement', country: 'KE', city: 'Nairobi', seconds: 120, at: ago(86400 * 4), anonymous: false },
  ],
};

before(async () => {
  saas = createServer((req, res) => {
    const u = new URL(req.url, 'http://saas');
    asks.push({ view: u.searchParams.get('view'), auth: req.headers.authorization, q: u.searchParams.get('q'), kind: u.searchParams.get('kind') });
    res.setHeader('content-type', 'application/json');
    if (req.headers.authorization !== `Bearer ${KEY}`) { res.statusCode = 401; return res.end('{}'); }
    const v = u.searchParams.get('view');
    if (v === 'live') return res.end(JSON.stringify(live()));
    if (v === 'overview') return res.end(JSON.stringify(overview(Number(u.searchParams.get('days')))));
    if (v === 'people') {
      const kind = u.searchParams.get('kind'), q = (u.searchParams.get('q') || '').toLowerCase();
      const list = PEOPLE.people.filter((p) => (kind === 'members' ? p.user : kind === 'anonymous' ? !p.user : true) && (!q || JSON.stringify(p).toLowerCase().includes(q)));
      return res.end(JSON.stringify({ more: false, people: list }));
    }
    if (v === 'person') return res.end(JSON.stringify(PERSON));
    res.statusCode = 400; res.end('{}');
  });
  await new Promise((r) => saas.listen(0, r));
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-visiteurs-'));
  const made = await createApp({ dataDir: dir, visiteurs: { saasUrl: `http://127.0.0.1:${saas.address().port}`, saasKey: KEY } });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'fr-FR' });
  await ctx.addInitScript(() => { localStorage.setItem('blackstart-ui-v4', JSON.stringify({ scheme: 'light' })); });
  page = await ctx.newPage();
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Vanloo Albino');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  await page.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); saas?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('Analyse › Visiteurs en direct : qui est là, où, chiffres, parcours et ajout aux prospects', async () => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const menu = await page.locator('nav a, nav button, aside a, aside button').allTextContents();
  assert.ok(menu.some((t) => /Visiteurs en direct/.test(t)), 'Visiteurs en direct dans le menu');
  await page.evaluate(() => { location.hash = '#/visiteurs'; });
  await page.waitForSelector('.bsv-nowit');
  assert.equal(await page.textContent('.bsv-root .page-title'), 'Visiteurs en direct');
  // Chiffres du moment et de la période.
  await page.waitForFunction(() => { // compteurs arrivés : le texte ne bouge plus depuis 0,8 s
    const t = document.querySelector('.bsv-kpis').textContent;
    if (t !== window.__texte) { window.__texte = t; window.__depuis = performance.now(); }
    return /42/.test(t) && performance.now() - window.__depuis > 800;
  });
  const kpis = await page.textContent('.bsv-kpis');
  assert.match(kpis, /En ligne maintenant\s*3\s*dont 1 client identifié/);
  assert.match(kpis, /Pages vues\s*133/);
  assert.match(kpis, /Inscriptions\s*4/);
  // Liste « En ce moment » : le compte connecté d'abord, avec sa page, son lieu et sa source.
  const first = await page.textContent('.bsv-nowit:first-child');
  assert.match(first, /Nadia Kamau/);
  assert.match(first, /Tableau de bord/);
  assert.match(first, /Nairobi, Kenya/);
  assert.match(first, /LinkedIn/);
  assert.equal(await page.locator('.bsv-nowit').count(), 3);
  assert.match(await page.textContent('.bsv-now'), /Visiteur anonyme/);
  // Rappel : le nom n'apparaît qu'avec l'accord du client, donné dans l'application.
  assert.match(await page.textContent('.bsv-now'), /Nom affiché seulement pour les clients qui ont accepté le suivi/);
  assert.match(await page.textContent('.bsv-status'), /En direct/);
  assert.match(await page.textContent('.bsv-sources'), /Google/);
  assert.match(await page.textContent('.bsv-repartition'), /France/);
  // Pages de la période, avec les personnes qui s'y trouvent en ce moment.
  const accueil = page.locator('.bsv-pages .ligne', { hasText: 'Accueil' });
  await accueil.locator(':scope > b', { hasText: /^61\s*vues$/ }).waitFor(); // le nombre monte à l'ouverture
  assert.equal(await accueil.locator('.bsv-ici').textContent(), '1');
  // La clé du SaaS ne quitte jamais le serveur du CRM.
  assert.ok(!(await page.content()).includes(KEY));
  assert.ok(asks.every((a) => a.auth === `Bearer ${KEY}`));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'visiteurs-en-direct.png') });

  // Carte : globe satellite par défaut (si le navigateur a WebGL, sinon carte satellite plate), bascule Carte /
  // Satellite mémorisée, et en zoomant le globe laisse la place à la carte détaillée.
  const vue = () => page.evaluate(() => document.querySelector('.bsv-canvas').getAttribute('data-projection'));
  const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl'));
  assert.equal(await page.locator('.bsv-mapcard.sat').count(), 1, 'fond satellite par défaut');
  assert.equal(await page.getAttribute('[data-fond=satellite]', 'aria-pressed'), 'true');
  if (webgl) await page.waitForFunction(() => document.querySelector('.bsv-canvas').getAttribute('data-projection') === 'globe');
  await page.click('[data-fond=vecteur]');
  assert.equal(await page.evaluate(() => localStorage.getItem('bs-visiteurs-fond')), 'vecteur');
  assert.equal(await page.locator('.bsv-mapcard.sat').count(), 0);
  assert.equal(await page.getAttribute('[data-fond=vecteur]', 'aria-pressed'), 'true');
  await page.waitForFunction(() => document.querySelector('.bsv-canvas').getAttribute('data-projection') === 'carte');
  await page.click('[data-fond=satellite]');
  assert.equal(await page.evaluate(() => localStorage.getItem('bs-visiteurs-fond')), 'satellite');
  if (webgl) {
    await page.waitForFunction(() => document.querySelector('.bsv-canvas').getAttribute('data-projection') === 'globe');
    for (let i = 0; i < 8; i++) { await page.click('[data-z="1.6"]'); await page.waitForTimeout(120); }
    await page.waitForFunction(() => document.querySelector('.bsv-canvas').getAttribute('data-projection') === 'carte');
    await page.click('[data-act=monde]');
    await page.waitForFunction(() => document.querySelector('.bsv-canvas').getAttribute('data-projection') === 'globe');
  } else assert.equal(await vue(), 'carte');

  // Repères précis (comme la carte des clients) : une personne = petit repère (anneau et point central, sans nombre),
  // avec le nom du lieu et une ligne de détail (qui, sur quelle page) ; bulle d'aide : ville, région, pays.
  const etat = () => page.evaluate(() => document.querySelector('.bsv-canvas').bsCarte.etat());
  await page.waitForFunction(() => document.querySelector('.bsv-canvas').bsCarte.etat().etiquettes.length >= 3);
  const e = await etat();
  for (const k of ['l:-1.29,36.82', 'l:48.86,2.35', 'l:14.69,-17.44']) {
    const l = e.lieux.find((x) => x.key === k);
    assert.ok(l && l.n === 1 && l.groupe === 1 && l.r < 10, 'repère précis ' + k + ' ' + JSON.stringify(e.lieux));
  }
  const detail = Object.fromEntries(e.etiquettes.map((x) => [x.nom, x.detail]));
  assert.equal(detail.Nairobi, 'Nadia Kamau · Tableau de bord');
  assert.equal(detail.Paris, 'Visiteur anonyme · Offres');
  assert.equal(detail.Dakar, 'Visiteur anonyme · Accueil');
  // Bulle d'aide du repère de Nairobi. Le globe peut encore finir son vol (images lentes sans carte graphique) :
  // on relit la position du repère avant chaque essai.
  const box = await page.locator('.bsv-canvas').boundingBox();
  let bulle = false;
  for (let i = 0; i < 40 && !bulle; i++) {
    const l = (await etat()).lieux.find((x) => x.key === 'l:-1.29,36.82');
    await page.mouse.move(box.x + l.x + (i % 2), box.y + l.y);
    bulle = await page.waitForSelector('.bsv-tip:not([hidden])', { timeout: 400 }).then(() => true, () => false);
  }
  assert.ok(bulle, 'bulle d’aide sur le repère de Nairobi');
  assert.match(await page.textContent('.bsv-tip'), /Nairobi, Kenya/);
  await page.mouse.move(box.x + 6, box.y + box.height - 6);
  // Survoler une personne de la liste allume son lieu : « Visiteur anonyme · Offres » au-dessus de Paris.
  await page.hover('.bsv-nowit[data-key="navAnonParis000000001"]');
  await page.waitForFunction(() => document.querySelector('.bsv-canvas').bsCarte.etat().pings.some((p) => p.texte === 'Visiteur anonyme · Offres' && p.lon === 2.35 && p.lat === 48.86));
  await page.mouse.move(box.x + 6, box.y + box.height - 6);
  // En direct : une arrivée et un changement de page s'affichent au-dessus du lieu, comme une activité de la carte.
  liveExtra = true;
  await page.waitForTimeout(4200); // le serveur du CRM garde la réponse du SaaS 4 secondes
  await page.evaluate(() => document.querySelector('[data-bsv]').bsvRafraichir());
  await page.waitForFunction(() => {
    const p = document.querySelector('.bsv-canvas').bsCarte.etat().pings;
    return p.some((x) => x.texte === 'Nouveau visiteur · Offres' && x.lon === 4.84 && x.lat === 45.76) && p.some((x) => x.texte === 'Nadia Kamau · Scénarios' && x.lon === 36.82);
  }, null, { timeout: 15000 });
  // Les mêmes événements dans l'activité récente, et le compte à jour.
  const fil = await page.textContent('.bsv-activite');
  assert.match(fil, /Nadia Kamau\s*Ouvre Scénarios/);
  assert.match(fil, /Visiteur anonyme\s*Arrivée par Google, sur Offres/);
  assert.doesNotMatch(fil, /Fin de visite/); // tout le monde est encore là
  assert.match(await page.textContent('.bsv-enligne'), /En ligne maintenant\s*4/);
  assert.equal(await page.locator('.bsv-minutes .bsv-barres span').count(), 30);
  liveExtra = false;

  // Période : 7 jours.
  await page.click('.page-actions .seg >> text=7 jours');
  await page.waitForFunction(() => /Visiteurs jour par jour/.test(document.querySelector('.bsv-chart').textContent));
  assert.ok(asks.some((a) => a.view === 'overview'));
  // Historique : filtre et recherche.
  await page.click('[data-kind="members"]');
  await page.waitForFunction(() => document.querySelectorAll('.bsv-tr[data-key]').length === 1);
  await page.click('[data-kind="all"]');
  await page.fill('.bsv-search input', 'paris');
  await page.waitForFunction(() => document.querySelectorAll('.bsv-tr[data-key]').length === 1 && /Visiteur anonyme/.test(document.querySelector('.bsv-tr[data-key]').textContent));

  // Parcours de Nadia (ses pages connectée, visite par visite), puis ajout aux prospects.
  await page.click('.bsv-nowit:first-child');
  await page.waitForSelector('.bsv-tl');
  const panel = await page.textContent('.bsv-drawer');
  assert.match(panel, /nadia@kamau-telecom\.co\.ke/);
  assert.match(panel, /Kamau Telecom/);
  assert.match(panel, /Forfait\s*Pro/);
  assert.match(panel, /Simulations\s*5/);
  assert.match(panel, /LinkedIn \(lancement\)/);
  assert.equal(await page.locator('.bsv-sess').count(), 2);
  assert.equal(await page.locator('.bsv-sess ul>li').count(), 4);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'visiteurs-parcours.png') });
  await page.click('.bsv-dcrm >> text=Ajouter');
  await page.waitForSelector('.bsv-dcrm >> text=Ouvrir la fiche');
  const p = await page.evaluate(() => window.__bsStore.get().prospects.find((x) => x.email === 'nadia@kamau-telecom.co.ke'));
  assert.equal(p.contact, 'Nadia Kamau');
  assert.equal(p.entreprise, 'Kamau Telecom');
  assert.equal(p.ville, 'Nairobi');
  assert.equal(p.canal, 'SaaS AI Closer Pro');
  assert.equal(p.priorite, 'haute');
  assert.deepEqual(p.tags, ['SaaS', 'Pro']);
  // Échap ferme le tiroir et rend le focus à la personne choisie ; quitter la rubrique le retire de la page.
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.bsv-drawer'));
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-key')), NADIA.id);
  await page.click('.bsv-nowit:first-child');
  await page.waitForSelector('.bsv-drawer .bsv-tl');
  await page.evaluate(() => { location.hash = '#/prospects'; });
  await page.waitForFunction(() => !document.querySelector('.bsv-drawer'));
  assert.deepEqual(errors, []);
});

test('téléphone : rubrique lisible sans débordement horizontal', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { location.hash = '#/visiteurs'; });
  await page.waitForSelector('.bsv-nowit');
  await page.waitForTimeout(400);
  const { over, out } = await page.evaluate(() => {
    const W = document.documentElement.clientWidth, out = [];
    for (const el of document.querySelectorAll('.bsv-root *')) { const b = el.getBoundingClientRect(); if (b.right > W + 1 && b.width > 0) out.push(el.tagName + '.' + String(el.className).slice(0, 30) + ' ' + Math.round(b.right)); }
    return { over: document.documentElement.scrollWidth - W, out: out.slice(0, 6) };
  });
  assert.ok(over <= 1, 'débordement de ' + over + ' px : ' + out.join(', '));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, 'visiteurs-telephone.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 950 });
});
