// Le bouton qui replie le menu : tout à gauche de la barre du haut, contre le menu, au même endroit dans les trois versions.
// Il n'y en a qu'un, il ne réagit pas au survol, et la page prend la place gagnée.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
const VERSIONS = ['actuelle', 'violette', 'classique'], BOUTON = '.topbar .tb-replier';
let server, base, dir, db, hub, browser, page;
const erreurs = [];

// Ouvre une version sur une page, avec des réglages d'apparence remis à neuf.
const ouvrir = async (version, id, { largeur = 1440, hauteur = 900, ...reglages } = {}) => {
  await page.setViewportSize({ width: largeur, height: hauteur });
  await page.context().addCookies([{ name: 'bs_version', value: version, url: base }]);
  await page.evaluate((r) => localStorage.setItem('blackstart-ui-v4', JSON.stringify({ scheme: 'light', ...r })), reglages);
  await recharger();
  await page.evaluate((i) => { location.hash = '#/' + i; }, id);
  await page.waitForFunction((i) => window.__bsStore.get().loaded && location.hash === '#/' + i && document.querySelector('#main').innerText.trim().length > 20, id);
};
const recharger = async () => {
  await page.goto(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
};
const bord = () => page.evaluate(() => Math.round(document.querySelector('.main-col').getBoundingClientRect().left));
const mesurer = () => page.evaluate((s) => {
  const b = document.querySelector(s), r = b.getBoundingClientRect(), i = b.querySelector('svg').getBoundingClientRect(), h = document.querySelector('.topbar').getBoundingClientRect();
  return { gauche: Math.round(r.left), largeur: Math.round(r.width), icone: Math.round(i.width), centre: Math.abs(r.top + r.height / 2 - (h.top + h.height / 2)) <= 1, nom: b.getAttribute('aria-label'), bulle: b.title || b.dataset.titre };
}, BOUTON);

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-replier-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Alex Martin');
  await page.fill('input[name=email]', 'alex@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
  await page.getByText('Charger la démo').first().click();
  await page.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
  await page.waitForTimeout(1500); // l'enregistrement de la démo part vers le serveur
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('au même endroit dans les trois versions, un seul bouton : le menu se replie, la page s’élargit, le choix reste', async () => {
  for (const version of VERSIONS) {
    await ouvrir(version, 'prospects');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.version || 'actuelle'), version);
    const ouvert = await mesurer(), large = await bord();
    assert.deepEqual(ouvert, { gauche: 258, largeur: 36, icone: 18, centre: true, nom: 'Replier le menu', bulle: 'Replier le menu' }, version);
    assert.equal(await page.locator('.sidebar', { hasText: /(Re|Dé)plier le menu/ }).count(), 0, `${version} : il reste un bouton dans le menu`);
    if (version !== 'classique') { // la classique laisse la bulle au navigateur
      await page.hover(BOUTON);
      assert.equal(await page.locator('.bulle').innerText(), 'Replier le menu', version);
    }

    await page.click(BOUTON);
    await page.waitForFunction(() => document.querySelector('.main-col').getBoundingClientRect().left === 68);
    assert.deepEqual(await mesurer(), { ...ouvert, gauche: 82, nom: 'Déplier le menu', bulle: 'Déplier le menu' }, version);
    assert.ok(large - await bord() > 170, version);

    await recharger();
    assert.equal(await bord(), 68, `${version} : le menu replié tient après rechargement`);
    await page.click(BOUTON);
    await page.waitForFunction((l) => Math.round(document.querySelector('.main-col').getBoundingClientRect().left) === l, large);
    assert.deepEqual(await mesurer(), ouvert, version);
  }
  assert.deepEqual(erreurs, []);
});

test('ni fond, ni couleur, ni mouvement quand la souris passe dessus ou appuie', async () => {
  const lire = () => page.evaluate((s) => {
    const e = document.querySelector(s), p = ['backgroundColor', 'backgroundImage', 'boxShadow', 'borderTopColor', 'color', 'transform', 'filter', 'opacity', 'width', 'height'];
    return [e, e.querySelector('svg')].map((x) => p.map((n) => `${n} ${getComputedStyle(x)[n]}`));
  }, BOUTON);
  for (const version of VERSIONS) for (const scheme of ['light', 'dark']) {
    await ouvrir(version, 'prospects', { scheme });
    await page.mouse.move(700, 500);
    await page.waitForTimeout(300);
    const repos = await lire();
    assert.ok(repos[0].includes('backgroundColor rgba(0, 0, 0, 0)') && repos[0].includes('backgroundImage none') && repos[0].includes('boxShadow none'), `${version} ${scheme} : ${repos[0]}`);
    await page.hover(BOUTON);
    await page.waitForTimeout(300);
    assert.deepEqual(await lire(), repos, `${version} ${scheme}, survolé`);
    await page.mouse.down();
    await page.waitForTimeout(300);
    assert.deepEqual(await lire(), repos, `${version} ${scheme}, pressé`);
    await page.mouse.move(700, 500);
    await page.mouse.up(); // relâché ailleurs : aucun clic
  }
});

test('tablette : le menu s’ouvre par-dessus la page ; téléphone et menu horizontal : pas de bouton', async () => {
  await ouvrir('actuelle', 'prospects', { largeur: 900, hauteur: 1100 });
  const menu = page.locator('.sidebar.par-dessus');
  assert.equal(await page.getAttribute(BOUTON, 'aria-expanded'), 'false');
  for (const fermer of [() => page.keyboard.press('Escape'), () => page.mouse.click(700, 600)]) {
    await page.click(BOUTON);
    await menu.waitFor();
    assert.equal(await page.getAttribute(BOUTON, 'aria-expanded'), 'true');
    assert.equal(await bord(), 68, 'la page ne bouge pas');
    await fermer();
    await menu.waitFor({ state: 'detached' });
  }
  for (const version of VERSIONS) {
    await ouvrir(version, 'prospects', { largeur: 390, hauteur: 844 });
    assert.equal(await page.locator(BOUTON + ':visible').count(), 0, `${version}, téléphone`);
    await ouvrir(version, 'prospects', { nav: 'horizontal' });
    assert.equal(await page.locator(BOUTON + ':visible').count(), 0, `${version}, menu horizontal`);
  }
  assert.deepEqual(erreurs, []);
});

test('la barre du haut tient : rien ne se touche ni ne dépasse à 1024, 1240 et 1280 px', async () => {
  for (const version of VERSIONS) for (const largeur of [1024, 1240, 1280]) {
    await ouvrir(version, 'dashboard', { largeur, hauteur: 800 });
    await page.waitForTimeout(400); // les dates du tableau de bord se placent dans la barre
    const fautes = await page.evaluate(() => {
      const barre = document.querySelector('.topbar'), limite = barre.getBoundingClientRect().right;
      const l = [...barre.querySelectorAll('button')].filter((e) => e.getClientRects().length && !e.parentElement.closest('button, .menu')).map((e) => ({ nom: e.getAttribute('aria-label') || e.textContent.trim(), ...e.getBoundingClientRect().toJSON() })).sort((a, b) => a.left - b.left);
      return l.flatMap((e, i) => [e.right > limite - 10 && `${e.nom} dépasse`, i && e.left < l[i - 1].right && `${l[i - 1].nom} touche ${e.nom}`]).filter(Boolean);
    });
    assert.deepEqual(fautes, [], `${version}, ${largeur} px`);
  }
});
