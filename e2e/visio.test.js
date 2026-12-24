// Visio de l'équipe entre deux vrais navigateurs (caméra et micro simulés) : appel d'un groupe, appel direct d'un membre,
// images gardées quand l'appel change ou quand on change de page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, alex, camille;
const erreurs = [];

async function ouvrir(nom, email, premier) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['camera', 'microphone'] });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => erreurs.push(`${nom} : ${e.message}`));
  await page.goto(base + '/connexion');
  if (premier) await page.fill('input[name=name]', nom);
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
  return page;
}
const aller = async (page, id) => { await page.evaluate((i) => { location.hash = '#/' + i; }, id); await page.locator(`.sidebar .nav-item.active[data-nav=${id}]`).waitFor(); };
// Les deux images sont vivantes : la sienne et celle de l'autre personne.
const enImage = (page, n) => page.waitForFunction((n) => {
  const v = [...document.querySelectorAll('.bsm-call .bsm-tile:not(.sans) video')];
  return v.length === n && v.every((x) => x.videoWidth > 0 && !x.paused);
}, n);

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-visio-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  alex = await ouvrir('Alex Martin', 'alex@exemple.fr', true);
  const r = await alex.evaluate(() => fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'blackstart' }, body: JSON.stringify({ name: 'Camille Rousseau', email: 'camille@exemple.fr', password: 'motdepasse1', role: 'membre' }) }).then((x) => x.status));
  assert.equal(r, 201);
  camille = await ouvrir('Camille Rousseau', 'camille@exemple.fr');
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('groupe : création depuis la page Groupes, puis visio à deux', async () => {
  await aller(alex, 'groupes');
  await alex.locator('#main button', { hasText: 'Nouveau groupe' }).first().click();
  await alex.fill('.bsm-modal [name=nom]', 'Équipe vente');
  await alex.locator('.bsm-modal label:has([name=m])').first().click();
  await alex.click('.bsm-modal button[type=submit]');
  await alex.locator('.bsm-conv.on', { hasText: 'Équipe vente' }).waitFor();
  await alex.click('#main [data-act=visio]');
  await alex.locator('.bsm-call .bsm-call-seul', { hasText: 'Équipe vente' }).waitFor();
  // Camille reçoit l'appel, quelle que soit sa page, et le rejoint depuis Visio.
  await aller(camille, 'visio');
  await camille.locator('#main .bsm-rooms [data-visio]', { hasText: 'Rejoindre' }).first().click();
  await Promise.all([enImage(alex, 2), enImage(camille, 2)]);
});

test('en visio, les images ne sont jamais recréées : micro coupé, fenêtre réduite, changement de page', async () => {
  await alex.evaluate(() => { document.querySelectorAll('.bsm-call video').forEach((v, i) => { v.__marque = i + 1; }); });
  const marques = () => alex.evaluate(() => [...document.querySelectorAll('.bsm-call video')].map((v) => v.__marque || 0));
  await camille.click('.bsm-call [data-v=micro]');
  await alex.waitForFunction(() => document.querySelectorAll('.bsm-call .bsm-tile-n svg').length === 1); // micro coupé de Camille, vu par Alex
  await alex.click('.bsm-call [data-v=reduire]');
  await alex.locator('.bsm-call.reduit').waitFor();
  for (const id of ['prospects', 'pipeline', 'visio', 'today']) {
    await aller(alex, id);
    assert.deepEqual(await marques(), [1, 2], id);
    assert.ok(await alex.locator('.bsm-call.reduit').isVisible(), `appel toujours en petit sur ${id}`);
  }
  await enImage(alex, 2);
  await camille.click('.bsm-call [data-v=quitter]');
  await alex.waitForFunction(() => document.querySelectorAll('.bsm-call .bsm-tile').length === 1);
  assert.deepEqual(await marques(), [1]);
  await alex.click('.bsm-call [data-v=quitter]');
  await alex.locator('.bsm-call').waitFor({ state: 'detached' });
});

test('appeler un membre depuis la page Visio : la personne est prévenue et répond', async () => {
  await aller(camille, 'prospects');
  await aller(alex, 'visio');
  await alex.click('#main [data-appeler]');
  await alex.locator('.bsm-call .bsm-tile').first().waitFor();
  await camille.getByRole('button', { name: 'Rejoindre' }).first().click();
  await Promise.all([enImage(alex, 2), enImage(camille, 2)]);
  await camille.click('.bsm-call [data-v=quitter]');
  await alex.click('.bsm-call [data-v=quitter]');
  assert.deepEqual(erreurs, []);
});
