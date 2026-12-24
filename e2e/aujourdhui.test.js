// Page « Aujourd'hui » dans le vrai CRM : chiffres du jour, prospects (onglets, recherche, sélection, actions),
// assistant IA (choix de l'assistant, question sans clé Claude), performance et activités.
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
  delete process.env.ANTHROPIC_API_KEY;
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-auj-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('Aujourd’hui : chiffres, prospects, actions, assistant IA', async () => {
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

  // Sans prospect : l'accueil d'origine ; avec la démo : la nouvelle page.
  await page.getByText('Charger la démo').first().click();
  await page.waitForSelector('.auj-table');
  const chiffres = () => page.locator('.auj-chiffres .kpi-label').allTextContents();
  assert.match(await page.textContent('#main .page-title'), /^Bon(jour|soir) Vanloo/);
  assert.deepEqual(await chiffres(), ['Nouveaux prospects', 'Messages envoyés', 'Réponses reçues', 'Rendez-vous planifiés']);
  // Administrateur : la vue CEO, puis retour à sa journée.
  await page.click('.page-actions .seg:has-text("Vue CEO")');
  await page.waitForFunction(() => document.querySelectorAll('.ceo .auj-chiffres .kpi:not(.ceo-attente)').length === 4);
  assert.deepEqual(await chiffres(), ['Équipe active', 'Simulations réalisées', 'Taux de réussite', 'Requêtes IA']);
  await page.click('.page-actions .seg:has-text("Ma journée")');
  await page.waitForSelector('.auj-table');

  const total = await page.evaluate(() => window.__bsStore.get().prospects.length);
  assert.equal(await page.textContent('.auj-onglets .tab.active'), `Tous${total}`);
  assert.equal(await page.locator('.auj-table tbody tr').count(), Math.min(total, 10));
  assert.match(await page.textContent('.auj-pied'), new RegExp(`1–${Math.min(total, 10)} sur ${total}`));

  // Onglet « Clients » : seulement des clients.
  await page.click('.auj-onglets .tab:has-text("Clients")');
  const statuts = await page.locator('.auj-table tbody tr td:nth-child(3)').allTextContents();
  assert.ok(statuts.length > 0 && statuts.every((s) => s === statuts[0] && /Client/.test(s)), statuts.join(', '));
  await page.click('.auj-onglets .tab:has-text("Tous")');

  // Recherche.
  const nom = await page.evaluate(() => window.__bsStore.get().prospects[3].entreprise);
  await page.fill('.auj-barre .search-input', nom);
  await page.waitForFunction((n) => { const r = document.querySelectorAll('.auj-table tbody tr'); return r.length >= 1 && [...r].every((x) => x.textContent.includes(n)); }, nom);
  await page.fill('.auj-barre .search-input', '');

  // Actions de la ligne : e-mail, fiche.
  const avecMail = page.locator('.auj-table tbody tr').filter({ has: page.locator('[data-mail]:not([disabled])') }).first();
  await avecMail.locator('[data-mail]').click();
  await page.waitForFunction(() => window.__bsY.get().overlays.some((o) => o.type === 'email'));
  await page.evaluate(() => window.__bsY.set({ overlays: [] }));
  await page.locator('.auj-table tbody tr').first().locator('td').nth(1).click();
  await page.waitForFunction(() => window.__bsY.get().overlays.some((o) => o.type === 'prospect'));
  await page.evaluate(() => window.__bsY.set({ overlays: [] }));

  // Sélection de deux lignes → la session d'appels enchaîne ces deux prospects.
  const ids = await page.locator('.auj-table tbody tr').evaluateAll((l) => l.slice(0, 2).map((x) => x.dataset.fiche));
  for (const id of ids) await page.click(`.auj-table tr[data-fiche="${id}"] .td-check .checkbox`);
  assert.match(await page.textContent('.auj-selection'), /2 prospects choisis/);
  await page.click('.auj-selection .btn-primary');
  await page.waitForFunction(() => window.__bsY.get().session);
  assert.deepEqual(await page.evaluate(() => window.__bsY.get().session.ids), ids);
  await page.evaluate(() => window.__bsY.set({ overlays: [], session: null }));

  // Assistant IA : l'administrateur voit toute l'équipe IA ; sans clé Claude, la réponse le dit.
  await page.waitForSelector('.auj-assistant .bsas-card');
  assert.match(await page.textContent('.auj-assistant .bsas-t b'), /^Vanloo 2\.0$/);
  await page.click('.auj-assistant [data-act=menu]');
  assert.equal(await page.locator('.auj-assistant [data-choisir]').count(), 8);
  await page.click('.auj-assistant [data-choisir="vp_sales"]');
  assert.equal(await page.textContent('.auj-assistant .bsas-t b'), 'VP Sales');
  await page.fill('.auj-assistant .bsas-champ', 'Fais la revue de mon pipeline');
  await page.press('.auj-assistant .bsas-champ', 'Enter');
  await page.waitForSelector('.auj-assistant .bsas-bulle.info');
  assert.match(await page.textContent('.auj-assistant .bsas-bulle.info'), /IA n’est pas encore branchée/);

  // Performance et activités.
  await page.click('.auj-activite .seg:has-text("30 jours")');
  await page.waitForSelector('.auj-activite .seg.active:has-text("30 jours")');
  assert.ok(await page.locator('.auj-fil li').count() > 0);

  assert.deepEqual(errors, []);
  await ctx.close();
});
