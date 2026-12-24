// Devise du CRM, puis devis, factures et e-mails dans leur devise et leur langue.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { createApp } from '../server/src/app.js';

const LOCAL_CHROMIUM = '/opt/pw-browsers/chromium-1194/chrome-linux/chrome';
let server, base, dir, db, hub, browser, ctx, page;
const erreurs = [];
const pret = () => page.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
const etat = (f, x) => page.evaluate(f, x);
const texte = (s) => page.locator(s).first().innerText().then((t) => t.replace(/[\u00a0\u202f]/g, ' '));
const ouvrir = (type, props) => page.evaluate(([t, p]) => { window.__bsNoyau.fermer(); window.__bsNoyau.ouvrir(t, p); }, [type, props]);
const TAUX = { date: '2026-12-23', valeurs: { EUR: 1, USD: 1.1 } };

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-devise-'));
  const made = await createApp({ dataDir: dir, devises: { fetch: async (u) => new Response(/ecb/.test(u) ? "<Cube time='2026-12-23'><Cube currency='USD' rate='1.1'/></Cube>" : '{}') } });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  page = await ctx.newPage();
  page.setDefaultTimeout(8000);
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
  await page.waitForFunction(() => window.__bsStore.get().factures.length > 1);
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

test('passer le CRM en dollars : montants convertis, documents envoyés intacts, retour en un clic', async () => {
  const avant = await etat(() => { const d = window.__bsStore.get(); return { valeur: d.prospects.find((p) => +p.dealValue > 0).dealValue, objectif: d.settings.targetCaMonth, devis: d.devisList.map((x) => [x.statut, x.lignes[0].prixUnitaire]) }; });
  await page.locator('[data-menu-compte], .topbar button', { hasText: 'Alex Martin' }).first().click();
  await page.click('.bs-moi-menu [data-moi=devise]');
  await page.click('.dev-carte[data-devise=USD]');
  await page.waitForFunction(() => /23 déc\. 2026/.test(document.querySelector('.dev-taux')?.innerText || ''));
  assert.equal(await page.inputValue('.dev-taux input'), String(TAUX.valeurs.USD).replace('.', ','));
  await page.locator('.modal .btn-primary').click();
  const apres = await etat(() => { const d = window.__bsStore.get(); return { code: window.bsDevise.code(), valeur: d.prospects.find((p) => +p.dealValue > 0).dealValue, devis: d.devisList.map((x) => [x.statut, x.lignes[0].prixUnitaire, x.devise]) }; });
  assert.equal(apres.code, 'USD');
  assert.equal(apres.valeur, Math.round(avant.valeur * 1.1));
  apres.devis.forEach(([statut, prix, devise], i) => {
    if (statut === 'brouillon') { assert.equal(devise, 'USD'); assert.ok(Math.abs(prix - avant.devis[i][1] * 1.1) < 0.011); }
    else { assert.equal(prix, avant.devis[i][1]); assert.notEqual(devise, 'USD'); }
  });
  await page.locator('.toast button', { hasText: 'Rétablir' }).click();
  await page.waitForFunction(() => window.bsDevise.code() === 'EUR');
  assert.equal(await etat(() => window.__bsStore.get().prospects.find((p) => +p.dealValue > 0).dealValue), avant.valeur);
  assert.equal(await etat(() => window.__bsStore.get().settings.targetCaMonth), avant.objectif);
});

test('facture en dollars et en anglais : aperçu, numéro, e-mail ; les totaux du CRM la convertissent', async () => {
  const id = await etat(() => {
    const d = window.__bsStore.get(), p = d.prospects.find((x) => x.email);
    window.__bsNoyau.ouvrir('factureForm', { prospectId: p.id });
    return p.id;
  });
  await page.locator('.modal select', { has: page.locator('option[value=USD]') }).selectOption('USD');
  await page.locator('.modal .seg', { hasText: 'English' }).click();
  await page.locator('.doc-line:not(.doc-line-head) .dl-desc input, .doc-line:not(.doc-line-head) input.dl-desc').first().fill('CRM setup');
  await page.locator('.doc-line:not(.doc-line-head) input[type=number]').nth(1).fill('1000');
  await page.locator('.modal .btn-primary').click();
  await page.waitForFunction((x) => window.__bsStore.get().factures.some((f) => f.prospectId === x && f.devise === 'USD'), id);
  const f = await etat((x) => window.__bsStore.get().factures.find((y) => y.prospectId === x && y.devise === 'USD'), id);
  assert.equal(f.langue, 'en');
  assert.match(f.numero, /^INV-\d{4}-\d{3}$/);
  await ouvrir('facture', { id: f.id });
  await page.waitForSelector('.paper');
  const papier = await texte('.paper');
  for (const mot of [/Invoice/, /Issue date/, /Bill to/, /\$1,\d{3}\.\d\d/, /All amounts in US dollars \(USD\)/]) assert.match(papier, mot);
  assert.doesNotMatch(papier, /Facture|Échéance|€/);
  await ouvrir('email', { id, factureId: f.id });
  assert.match(await page.locator('.modal textarea').inputValue(), /^Hi [\s\S]*invoice/);
  await page.evaluate(() => window.__bsNoyau.fermer());
  const [total, brut] = await etat((x) => { const y = window.__bsStore.get().factures.find((z) => z.id === x); return [window.bsDevise.total(y), window.__bsNoyau.total(y.lignes, y.remise).totalTTC]; }, f.id);
  assert.ok(Math.abs(total - brut / 1.1) < 0.01, 'convertie en euros dans les totaux');
});

test('ancienne version du CRM : la même facture reste en dollars', async () => {
  await ctx.addCookies([{ name: 'bs_version', value: 'classique', url: base }]);
  // Une modification faite juste avant de quitter la page n'est pas perdue : elle part à la fermeture.
  await page.evaluate((adresse) => {
    const d = window.__bsStore;
    d.set({ factures: d.get().factures.map((f) => (f.devise === 'USD' ? { ...f, notes: 'Thank you' } : f)) });
    location.assign(adresse);
  }, base + '/?v=classique#/devis');
  await page.waitForURL(/v=classique/);
  await pret();
  assert.equal(await etat(() => document.documentElement.dataset.version), 'classique');
  assert.equal(await etat(() => window.__bsStore.get().factures.find((f) => f.devise === 'USD')?.notes), 'Thank you');
  await page.locator('.tab, .tabs button, [role=tab]', { hasText: 'Factures' }).first().click();
  const ligne = page.locator('tr, .li', { hasText: 'INV-' }).first();
  assert.match((await ligne.innerText()).replace(/[\u00a0\u202f]/g, ' '), /1 \d{3},\d\d \$/);
  await ligne.click();
  assert.match(await texte('.paper'), /\$/);
  assert.doesNotMatch((await texte('.paper')).replace(/.*pénalités.*|.*recouvrement.*/g, ''), /€/);
});

test('aucune erreur pendant le parcours', () => { assert.deepEqual(erreurs, []); });
