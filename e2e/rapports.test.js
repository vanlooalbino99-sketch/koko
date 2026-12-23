// Page Rapports & analyses : chiffres clés, graphiques et leurs bulles, régularité, période, export CSV, présentation.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-rap-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

// Un survol et la lecture de sa bulle dans le même essai : une automatisation peut redessiner la page entre les deux.
async function bulle(page, geste, selecteur) {
  for (let essai = 1; ; essai++) {
    try {
      await page.mouse.move(5, 5);
      await geste();
      return await page.locator(selecteur).innerText({ timeout: 5000 });
    } catch (e) {
      if (essai === 3) throw e;
    }
  }
}
const nombre = (s) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));

test('Rapports : chiffres clés, graphiques, régularité, période, export et présentation', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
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

  // Sans donnée, la page le dit au lieu de dessiner des graphiques vides.
  await page.evaluate(() => { location.hash = '#/reports'; });
  await page.getByText('Aucun appel enregistré sur la période').first().waitFor();
  assert.equal(await page.locator('.rap .chart').count(), 0);
  await page.evaluate(() => { location.hash = '#/prospects'; });

  await page.getByText('Charger la démo').first().click();
  await page.waitForFunction(() => window.__bsStore.get().prospects.length > 5);
  // Balayage des automatisations tout de suite, plutôt que 4 s plus tard au milieu des survols.
  await page.evaluate(() => window.bsAutomatisations.balayer());
  await page.evaluate(() => { location.hash = '#/reports'; });
  await page.waitForSelector('.rap-chiffres .kpi');
  assert.deepEqual(await page.locator('.rap-chiffres .kpi-label').allTextContents(), ['Prospects contactés', 'Rendez-vous obtenus', 'Taux de conversion', 'Revenus générés']);

  // Les chiffres viennent du calcul sur les vraies fiches : un prospect appelé plusieurs mois ne compte qu'une fois.
  const r = await page.evaluate(() => { const { mois, total } = window.bsRapports.rapport(); return { mois: mois.map(({ log, ...m }) => m), total: { ...total, log: total.log.length } }; });
  assert.equal(r.mois.length, 6);
  const der = r.mois[5], somme = (cle) => r.mois.reduce((s, m) => s + m[cle], 0);
  assert.ok(r.total.contactes >= Math.max(...r.mois.map((m) => m.contactes)) && r.total.contactes <= somme('contactes'));
  assert.equal(r.total.appels, somme('appels'));
  assert.equal(r.total.ca, der.cum);
  // Les nombres montent en moins d'une seconde à l'ouverture : on lit le dernier une fois arrivé.
  await page.waitForFunction((ca) => Number([...document.querySelectorAll('.rap-chiffres .kpi-value')].pop().textContent.replace(/\D/g, '')) === ca, r.total.ca);
  const affiches = (await page.locator('.rap-chiffres .kpi-value').allTextContents()).map(nombre);
  assert.deepEqual(affiches, [r.total.contactes, r.total.rdv, r.total.taux, r.total.ca]);
  for (const c of ['performance', 'ca', 'sources', 'creneaux', 'mrr']) assert.ok(await page.locator(`.rap-${c} svg`).count(), 'graphique ' + c);

  // Survols : le mois et ses détails, puis le chiffre d'affaires cumulé.
  const viser = (sel, x, y) => async () => { const z = page.locator(sel); await z.scrollIntoViewIfNeeded(); const b = await z.boundingBox(); await page.mouse.move(b.x + b.width * x, b.y + b.height * y); };
  assert.match(await bulle(page, viser('.rap-performance .chart', 0.9, 0.5), '.rap-performance .chart-tip'), /Taux de conversion[\s\S]*Appels passés/);
  assert.match(await bulle(page, viser('.rap-ca .chart', 0.6, 0.5), '.rap-ca .chart-tip'), /Cumulé sur la période/);
  await page.locator('.rap-ca .seg', { hasText: 'Par mois' }).click();
  assert.match(await bulle(page, viser('.rap-ca .chart', 0.95, 0.5), '.rap-ca .chart-tip'), /€/);

  // Régularité : une case par jour sur 26 semaines, avec sa bulle.
  const cases = page.locator('.rap-grille .rap-jour'), nb = await cases.count();
  assert.ok(nb > 175 && nb <= 182, 'cases ' + nb);
  assert.match(await bulle(page, () => cases.nth(nb - 3).hover(), '.bulle'), /appel/);

  // Chaque issue compte les appels de la période, et le tableau redonne les mêmes totaux.
  const issues = await page.locator('.rap-issues .rap-ligne b').allTextContents();
  assert.equal(issues.reduce((s, x) => s + nombre(x), 0), r.total.appels);
  assert.equal(await page.locator('.rap-detail tbody tr').count(), 6);
  assert.equal(nombre(await page.locator('.rap-detail tfoot .rap-somme').textContent()), r.total.ca);

  // Période : 12 mois, gardée d'une visite à l'autre.
  await page.locator('.page-actions .seg', { hasText: '12 mois' }).click();
  await page.waitForFunction(() => window.bsRapports.rapport().mois.length === 12);
  assert.equal(await page.locator('.rap-detail tbody tr').count(), 12);

  // Export CSV : une ligne par mois.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.page-actions .tdb-exporter').click()]);
  const csv = readFileSync(await dl.path(), 'utf8');
  assert.match(csv, /Mois;Prospects contactés;Appels/);
  assert.equal(csv.trim().split('\n').length, 13);

  // Mode présentation : une diapositive par graphique du rapport.
  await page.locator('.bs-pres-btn').click();
  await page.waitForSelector('#bs-pres .pres-diapo');
  assert.ok(await page.locator('#bs-pres .pres-etape').count() >= 8);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#bs-pres', { state: 'detached' });

  await page.reload();
  await page.waitForSelector('.rap-detail tbody tr');
  assert.equal(await page.locator('.rap-detail tbody tr').count(), 12);
  assert.deepEqual(errors, []);
  await ctx.close();
});
