// Réglages › Apparence › Version du CRM : passer à la version classique et revenir, avec les mêmes données.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, page;
const erreurs = [];
const pret = () => page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
const choisir = async (version) => {
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.locator('#main button', { hasText: 'Apparence' }).first().click();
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
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.locator('#main button', { hasText: 'Apparence' }).first().click();
  await page.locator('#main .seg', { hasText: /^\s*Clair\s*$/ }).first().click();
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'light');
  await choisir('actuelle');
  assert.deepEqual(await etat(), { version: 'actuelle', mode: 'light', accent: '#0468FF' });
  await choisir('classique');
  assert.deepEqual(await etat(), { ...avant, mode: 'light' });
  await choisir('actuelle');
  assert.deepEqual(erreurs, []);
});
