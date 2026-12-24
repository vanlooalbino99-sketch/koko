// Icônes : une seule famille au contour dans l'interface et le menu, une version « Deux tons » au choix, et
// Réglages › Icônes du menu propose 2 405 icônes chargées à la demande.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-ic2-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('icônes deux tons : interface, sélection active et bibliothèque des Réglages', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Vanloo Albino');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  await page.evaluate(() => document.getElementById('splash')?.remove());

  // Icônes de l'interface au contour : le fond clair est dans le dessin, le style « Deux tons » seul le montre.
  assert.match(await page.evaluate(() => window.bsIcones.plein('phone')), /class="ph-ton"/);
  const fond = () => page.locator('.sidebar .ph-ton').first().evaluate((e) => getComputedStyle(e).display);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-bsi-forme')), 'trait');
  assert.equal(await fond(), 'none');
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.locator('.sn-item', { hasText: 'Icônes du menu' }).click();
  const actif = page.locator('.sn-item.active');
  // La couleur change en douceur : on attend la couleur d'arrivée.
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.sn-item.active')).color === 'rgb(10, 86, 214)');
  assert.equal(await actif.locator('svg .ph').count(), 1);

  // Bibliothèque : chargée à la demande, recherche en français.
  await page.waitForFunction(() => window.bsIcones2Tons && document.querySelectorAll('.bsi-grid .bsi-ic').length > 5, null, { timeout: 20000 });
  assert.equal(Object.keys(await page.evaluate(() => window.bsIcones2Tons.d)).length, 2405);
  await page.fill('[data-q]', 'téléphone');
  await page.waitForFunction(() => document.querySelector('.bsi-grid .bsi-ic[data-ic^="ph-phone"], .bsi-grid .bsi-ic[data-ic^="ix-call"]'));

  // Choisir une icône pour « Formations » : le menu change et garde le style en cours (« Contour » par défaut).
  const nom = await page.locator('.bsi-grid .bsi-ic').first().getAttribute('data-ic');
  await page.locator('.bsi-grid .bsi-ic').first().click();
  await page.waitForFunction((n) => window.bsIcones.choix().formations === n, nom);
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-bsi-forme')), 'trait');
  const svgMenu = () => page.evaluate(() => document.querySelector('.sidebar [data-nav="formations"] svg').innerHTML);
  // (le navigateur réécrit les balises : on compare au même tracé passé par le navigateur)
  await page.waitForFunction((n) => {
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); t.innerHTML = window.bsIcones2Tons.d[n];
    const traces = (x) => [...x.querySelectorAll('path')].map((p) => p.getAttribute('d')).join('|');
    return traces(t) && traces(document.querySelector('.sidebar [data-nav="formations"] svg')) === traces(t);
  }, nom);

  // Après rechargement, l'icône vient du cache de ce navigateur, sans recharger la bibliothèque.
  const avant = await svgMenu();
  await page.reload();
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  await page.evaluate(() => { document.getElementById('splash')?.remove(); location.hash = '#/'; });
  await page.waitForFunction((s) => document.querySelector('.sidebar [data-nav="formations"] svg')?.innerHTML === s, avant);
  assert.equal(await page.evaluate(() => !!window.bsIcones2Tons), false);

  // Le dessin du titre suit la page ouverte par un clic dans le menu, aussi quand l'icône du menu est personnalisée.
  for (const id of ['formations', 'pipeline', 'mail']) {
    await page.click(`.sidebar [data-nav="${id}"]`);
    await page.locator(`.sidebar .nav-item.active[data-nav="${id}"]`).waitFor();
    await page.locator(`.page-head .page-perso[data-perso="${id}"] > svg`).waitFor();
  }

  // Style « Deux tons » : le fond clair des icônes apparaît.
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.locator('.sn-item', { hasText: 'Icônes du menu' }).click();
  await page.getByRole('tab', { name: 'Deux tons', exact: true }).first().click();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-bsi-forme') === 'duo');
  assert.equal(await fond(), 'inline');
  assert.deepEqual(errors, []);
  await ctx.close();
});
