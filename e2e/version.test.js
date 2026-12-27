// Réglages › Apparence : passer d'une version du CRM à l'autre (actuelle, classique, violette) et revenir, avec les mêmes
// données ; et, dans la version actuelle, reprendre les icônes d'avant.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, page;
const erreurs = [];
const pret = () => page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
const apparence = async () => {
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.locator('#main button', { hasText: 'Apparence' }).first().click();
  await page.waitForSelector('.ver-choix[data-version]');
};
const choisir = async (version) => {
  await apparence();
  await page.click(`.ver-choix[data-version=${version}]`);
  await page.waitForFunction((v) => (document.documentElement.getAttribute('data-version') || 'actuelle') === v, version);
  await pret();
};

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-version-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(base) && !/ambiance/.test(r.url())) erreurs.push(`${r.status()} ${r.url().slice(base.length)}`); });
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Alex Martin');
  await page.fill('input[name=email]', 'alex@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await pret();
  await page.getByText('Charger la démo').first().click();
  await page.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('la version classique garde les données, et toutes ses pages s’ouvrent', async () => {
  const nombre = await page.evaluate(() => window.__bsStore.get().prospects.length);
  await page.waitForTimeout(1500); // l'enregistrement de la démo part vers le serveur
  await choisir('classique');
  assert.equal(await page.evaluate(() => window.__bsStore.get().prospects.length), nombre);
  const pages = await page.evaluate(() => [...document.querySelectorAll('.sidebar [data-nav]')].map((a) => a.getAttribute('data-nav')));
  assert.ok(pages.length >= 25, pages.join(' '));
  for (const id of pages) {
    await page.evaluate((i) => { location.hash = '#/' + i; }, id);
    await page.waitForFunction((i) => document.querySelector(`.sidebar .active[data-nav=${i}]`) && document.querySelector('#main').innerText.trim().length > 20, id);
  }
  assert.deepEqual(erreurs, []);
});

test('le choix reste après une nouvelle visite, chaque version a ses couleurs, le mode clair ou sombre est commun', async () => {
  await page.goto(base + '/');
  await pret();
  const etat = () => page.evaluate(() => { const s = getComputedStyle(document.documentElement); return { version: document.documentElement.dataset.version || 'actuelle', mode: document.documentElement.dataset.scheme, accent: s.getPropertyValue('--accent').trim().toUpperCase() }; });
  const avant = await etat();
  assert.equal(avant.version, 'classique');
  assert.notEqual(avant.accent, '#0468FF');
  await apparence();
  await page.locator('#main .seg', { hasText: /^\s*Clair\s*$/ }).first().click();
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'light');
  // Le thème BlackStart, choisi par défaut, prend la couleur de chaque version : la pastille des réglages la montre.
  const pastille = () => page.locator('.swatch.on').evaluate((s) => [s.innerText.trim(), getComputedStyle(s.querySelectorAll('.swatch-prev i')[1]).backgroundColor]);
  await choisir('actuelle');
  assert.deepEqual(await etat(), { version: 'actuelle', mode: 'light', accent: '#0468FF' });
  await apparence();
  assert.deepEqual(await pastille(), ['BlackStart', 'rgb(4, 104, 255)']);
  // Un thème choisi dans une version ne change pas les couleurs des autres.
  await page.locator('.swatch', { hasText: 'Menthe' }).click();
  await choisir('violette');
  assert.deepEqual(await etat(), { version: 'violette', mode: 'light', accent: '#6C4EF1' });
  await apparence();
  assert.deepEqual(await pastille(), ['BlackStart', 'rgb(116, 87, 245)']);
  await page.locator('.swatch', { hasText: 'Rubis' }).click();
  await page.locator('#main .seg', { hasText: /^\s*Sombre\s*$/ }).first().click(); // le mode, lui, vaut pour les trois
  await choisir('classique');
  assert.equal((await etat()).mode, 'dark');
  await apparence();
  await page.locator('#main .seg', { hasText: /^\s*Clair\s*$/ }).first().click();
  assert.deepEqual(await etat(), { ...avant, mode: 'light' });
  await choisir('actuelle');
  assert.equal((await etat()).mode, 'light');
  await apparence();
  assert.equal((await pastille())[0], 'Menthe');
  await page.locator('.swatch', { hasText: 'BlackStart' }).first().click();
  assert.deepEqual(await etat(), { version: 'actuelle', mode: 'light', accent: '#0468FF' });
  await choisir('violette');
  await apparence();
  assert.equal((await pastille())[0], 'Rubis');
  await page.locator('.swatch', { hasText: 'BlackStart' }).first().click();
  assert.deepEqual(await etat(), { version: 'violette', mode: 'light', accent: '#6C4EF1' });
  assert.deepEqual(erreurs, []);
});

test('les trois versions au choix, côte à côte ou l’une sous l’autre, jamais deux et une', async () => {
  const rangees = async (width, n) => {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction((n) => new Set([...document.querySelectorAll('.ver-choix[data-version]')].map((c) => Math.round(c.getBoundingClientRect().top))).size === n, n);
  };
  for (const version of ['classique', 'violette', 'actuelle']) {
    await choisir(version);
    await apparence();
    assert.deepEqual(await page.locator('.ver-choix[data-version]').evaluateAll((l) => l.map((c) => [c.dataset.version, c.getAttribute('aria-pressed')])),
      ['actuelle', 'classique', 'violette'].map((v) => [v, String(v === version)]));
    await page.waitForFunction(() => [...document.querySelectorAll('.ver-choix[data-version] img')].every((i) => i.naturalWidth === 640));
    await rangees(1280, 1);
    await rangees(900, 1);
    await rangees(390, 3);
    await rangees(1440, 1);
  }
  assert.deepEqual(erreurs, []);
});

test('icônes d’avant : un clic pour les reprendre, un clic pour revenir, et chaque jeu garde ses réglages', async () => {
  const config = () => page.evaluate(() => fetch('/api/ambiance').then((r) => r.json()).then((r) => r.config || r));
  const etat = () => page.evaluate(() => ({
    jeu: window.bsIcones.jeu(), choix: window.bsIcones.choix(),
    // Icônes du menu qui ne sont pas une image en verre.
    traces: [...document.querySelectorAll('.sidebar [data-nav] .ic')].filter((i) => getComputedStyle(i).backgroundImage === 'none').length,
  }));
  const passer = async (jeu) => {
    await apparence();
    await Promise.all([page.waitForResponse((r) => r.url().includes('/api/ambiance') && r.request().method() !== 'GET' && r.ok()), page.click(`.ver-choix[data-jeu=${jeu}]`)]);
    await page.waitForSelector(`.ver-choix[data-jeu=${jeu}][aria-pressed=true]`);
  };
  await page.evaluate(() => window.bsIcones.choisir('today', 'ph-headset'));
  const neuf = await etat();
  assert.deepEqual([neuf.jeu, neuf.choix], ['nouveau', { today: 'ph-headset' }]);
  assert.ok(neuf.traces >= 25);

  // Tout le menu passe au verre, avec l'icône choisie quand elle existe en image, et le choix survit à une nouvelle visite.
  await passer('avant');
  await page.evaluate(() => window.bsIcones.choisir('clients', 'handshake'));
  await page.reload();
  await pret();
  assert.deepEqual(await etat(), { jeu: 'avant', choix: { clients: 'handshake' }, traces: 0 });
  assert.match(await page.locator('.sidebar [data-nav=clients] .ic').evaluate((i) => getComputedStyle(i).backgroundImage), /\/i\/handshake-64\.webp/);
  // Les icônes des boutons suivent aussi, sans recharger la page.
  await page.waitForFunction(() => window.bsIconesPleinesUi);
  assert.match(await page.evaluate(() => window.bsIcones.plein('trash')), /opacity/);

  // La version classique montre les mêmes et n'écrit que dans les réglages des icônes d'avant.
  await choisir('classique');
  const classique = await page.evaluate(() => ({ choix: window.bsIcones.choix(), traces: [...document.querySelectorAll('.sidebar [data-nav] .ic')].filter((i) => getComputedStyle(i).backgroundImage === 'none').length }));
  assert.deepEqual(classique, { choix: { clients: 'handshake' }, traces: 0 });
  await page.evaluate(() => window.bsIcones.choisir('mail', 'send'));
  await choisir('actuelle');
  await page.waitForFunction(() => window.bsIcones.choix().mail === 'send');

  await passer('nouveau');
  assert.deepEqual(await etat(), neuf);
  const c = await config();
  assert.deepEqual([c.icones, c.iconesStyle.v, c.iconesAncien.icones, c.iconesJeu], [{ today: 'ph-headset' }, 3, { clients: 'handshake', mail: 'send' }, 'nouveau']);
  assert.deepEqual(erreurs, []);
});

test('version violette : mêmes données, ses propres icônes au trait, et les réglages d’icônes des deux autres intacts', async () => {
  const reglages = () => page.evaluate(async () => ({
    serveur: await fetch('/api/ambiance').then((r) => r.json()).then((r) => r.config || r),
    navigateur: ['', '-style', '-avant', '-jeu', '-anim'].map((k) => localStorage.getItem('bs-icones' + k)),
  }));
  const vus = () => page.evaluate(() => {
    const icones = [...document.querySelectorAll('.sidebar [data-nav] .ic')];
    return {
      prospects: window.__bsStore.get().prospects.length, jeu: window.bsIcones.jeu(), choix: window.bsIcones.choix(), animation: document.documentElement.dataset.bsiAnim,
      images: icones.filter((i) => getComputedStyle(i).backgroundImage !== 'none').length, traces: icones.filter((i) => i.querySelector('.ph')).length === icones.length,
      couleurs: new Set(icones.filter((i) => !i.closest('.active')).map((i) => getComputedStyle(i).color)).size,
    };
  });
  // L'attribut change tout de suite, mais la couleur de chaque icône arrive en fondu : on lit une fois le fondu fini.
  const couleursPosees = () => page.waitForFunction(() => document.documentElement.dataset.bsiCouleur === 'multi' && ![...document.querySelectorAll('.sidebar .ic')].some((i) => i.getAnimations().some((a) => a instanceof CSSTransition)));
  // De quoi se voir tout de suite si un réglage débordait : icône choisie, icônes d'avant, une couleur par rubrique, animation.
  await page.evaluate(async () => {
    await window.bsIcones.choisir('tasks', 'ph-robot');
    await window.bsIcones.jeu('avant');
    window.bsIcones.animation('fun');
    const c = await fetch('/api/ambiance').then((r) => r.json()).then((r) => r.config || r);
    await window.bsAmbiance.reglages({ iconesAncien: { ...c.iconesAncien, style: { ...c.iconesAncien.style, forme: 'trait', couleur: 'multi' } } });
  });
  await couleursPosees();
  const avant = await reglages(), actuelle = await vus();
  assert.ok(actuelle.couleurs > 10 && avant.serveur.iconesJeu === 'avant' && avant.navigateur[4] === 'fun');

  const ecritures = [], noter = (r) => { if (r.url().includes('/api/ambiance') && r.method() !== 'GET') ecritures.push(r.method() + ' ' + r.url()); };
  page.on('request', noter);
  await choisir('violette');
  const violette = await vus();
  assert.deepEqual({ ...violette, choix: null }, { prospects: actuelle.prospects, jeu: 'nouveau', choix: null, animation: 'non', images: 0, traces: true, couleurs: 1 });
  assert.equal(violette.choix.tasks, 'ph-list-checks');
  assert.equal(Object.keys(violette.choix).length, 30);
  // Aucun choix d'icônes dans ses réglages, et rien ne les change.
  await apparence();
  assert.equal(await page.locator('[data-jeu]').count(), 0);
  assert.equal(await page.evaluate(async () => {
    const el = document.createElement('div');
    window.bsIcones.monterReglages(el);
    await window.bsIcones.choisir('tasks', 'ph-robot');
    await window.bsIcones.jeu('avant');
    window.bsIcones.animation('survol');
    return el.querySelectorAll('button, input').length;
  }), 0);
  assert.deepEqual(await vus(), violette);
  assert.deepEqual(await reglages(), avant);

  await choisir('classique');
  assert.equal(await page.evaluate(() => window.__bsStore.get().prospects.length), actuelle.prospects);
  await choisir('actuelle');
  await couleursPosees();
  assert.deepEqual(await vus(), actuelle);
  assert.deepEqual(await reglages(), avant);
  assert.deepEqual(ecritures, []);
  page.off('request', noter);
  assert.deepEqual(erreurs, []);
});

test('chaque icône en verre existe en 64 px, en couleur et en neutre, pour le menu', () => {
  const dossier = (d) => readdirSync(new URL(`../app/verre/v1/${d}/`, import.meta.url));
  const noms = (d) => dossier(d).filter((f) => f.endsWith('-64.webp')).sort(), grandes = dossier('i').filter((f) => f.endsWith('-192.webp')).map((f) => f.replace('-192', '-64')).sort();
  assert.ok(grandes.length > 150);
  for (const d of ['i', 'n']) assert.deepEqual(grandes.filter((f) => !noms(d).includes(f)), []);
});
