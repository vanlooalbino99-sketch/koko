// Mode présentation : la page devient un diaporama plein écran (bouton « Présenter », touche P, clavier, résumé à copier).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, page;
const errors = [];

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-presentation-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + '/');
  await page.fill('input[name=name]', 'Vanloo Albino');
  await page.fill('input[name=email]', 'albino@exemple.fr');
  await page.fill('input[name=password]', 'motdepasse1');
  await page.click('button[type=submit]');
  await page.waitForURL(base + '/');
  await page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  await page.getByText('Charger la démo').first().click();
  await page.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
  await page.evaluate(() => { document.getElementById('splash')?.remove(); location.hash = '#/dashboard'; });
  await page.locator('#main .lignes-etapes .ligne').first().waitFor();
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

const pres = () => page.locator('#bs-pres');
const type = (t) => page.waitForFunction((x) => document.querySelector('#bs-pres').dataset.type === x, t);
const diapo = () => pres().locator('.pres-diapo').last();

test('« Présenter » : titre, chiffres de la page, un graphique par diapositive, résumé à copier', async () => {
  // Les chiffres de la page, une fois leur compteur arrivé.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const chiffres = await page.locator('#main .kpi-value').allTextContents(), titre = await page.locator('#main .page-title').textContent();
  await page.getByRole('button', { name: 'Présenter' }).click();
  await type('titre');
  await page.keyboard.press('Space'); // en pause, rien ne défile pendant les contrôles
  assert.equal(await diapo().locator('h1').textContent(), titre);

  await page.keyboard.press('ArrowRight');
  await type('chiffres');
  await page.waitForFunction((l) => JSON.stringify([...document.querySelectorAll('#bs-pres .kpi-value')].map((x) => x.textContent)) === JSON.stringify(l), chiffres);

  const etapes = await pres().locator('.pres-etape').count();
  const cartes = await page.locator('#main .card').evaluateAll((l) => l.filter((c) => c.querySelector('.chart svg, .ring, .anneau:not(.vide), [data-pres-anim]')).map((c) => c.querySelector('.card-title').textContent));
  assert.equal(etapes, cartes.length + 3, 'titre, chiffres clés, graphiques, résumé');
  for (const nom of cartes) {
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((n) => [...document.querySelectorAll('#bs-pres h2')].pop().textContent === n, nom);
    assert.ok(await diapo().locator('.pres-point').count() >= 1, `${nom} : ce qu'il faut retenir`);
  }
  await page.keyboard.press('ArrowRight');
  await type('resume');
  assert.equal(await diapo().locator('.pres-bilan > li').count(), cartes.length);
  await diapo().getByRole('button', { name: 'Copier le résumé' }).click();
  await diapo().getByText('Résumé copié').waitFor();
  const copie = await page.evaluate(() => navigator.clipboard.readText());
  for (const nom of cartes) assert.ok(copie.includes('• ' + nom + ' : '), nom);
  assert.doesNotMatch(copie, /undefined|NaN/);

  // Dernière diapositive : « suivante » ne fait rien, « Début » revient au titre, Échap rend la page et le focus.
  await page.keyboard.press('ArrowRight');
  assert.equal(await pres().getAttribute('data-type'), 'resume');
  await page.keyboard.press('Home');
  await type('titre');
  await page.keyboard.press('Escape');
  await pres().waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('bs-pres-btn')), true);
});

test('les diapositives défilent seules, la touche P ouvre la présentation sauf pendant une saisie', async () => {
  await page.locator('.topbar input, .topbar button').first().focus();
  await page.evaluate(() => { const i = document.createElement('input'); i.id = 'saisie-test'; document.body.appendChild(i); i.focus(); });
  await page.keyboard.press('p');
  assert.equal(await pres().count(), 0, 'pendant une saisie');
  assert.equal(await page.inputValue('#saisie-test'), 'p');
  await page.evaluate(() => { document.getElementById('saisie-test').remove(); });

  await page.keyboard.press('p');
  await type('titre');
  await type('chiffres'); // sans rien toucher : la suivante arrive au bout de six secondes
  await page.keyboard.press('Escape');
  await pres().waitFor({ state: 'detached' });

  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.locator('.sn-item').first().waitFor();
  assert.equal(await page.getByRole('button', { name: 'Présenter' }).count(), 0, 'aucun graphique : pas de bouton');
  await page.keyboard.press('p');
  assert.equal(await pres().count(), 0);
});

test('aucune erreur dans la page', () => { assert.deepEqual(errors, []); });
