// Analyse › Comptes SaaS : comptes du SaaS (faux SaaS local), recherche, filtres, suspension avec motif,
// réactivation, compte de l'éditeur protégé, membre en lecture seule. BS_SHOTS=dossier : captures d'écran.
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
let server, base, dir, db, hub, browser, ctx, page, saas;
const actions = [];

const ago = (s) => new Date(Date.now() - s * 1000).toISOString();
const acc = (i, name, email, org, extra = {}) => ({
  id: `6f1d2c3b-1a2b-4c3d-8e9f-0a1b2c3d4e${String(i).padStart(2, '0')}`, name, email, org, orgKind: 'personal', plan: 'free', role: 'owner', unlimited: false,
  createdAt: ago(86400 * (3 + i)), lastLoginAt: ago(3600 * (i + 1)), simulations: 12 - i, completedCalls: 9 - i, protected: false,
  suspendedAt: null, suspendedReason: null, suspendedBy: null, ...extra,
});
const ACCOUNTS = [
  acc(1, 'Nadia Kamau', 'nadia@kamau-telecom.co.ke', 'Kamau Telecom', { plan: 'advanced', orgKind: 'team', role: 'owner' }),
  acc(2, 'Julien Moreau', 'julien.moreau@solaire-ouest.fr', 'Solaire Ouest', { plan: 'standard' }),
  acc(3, 'Awa Diop', 'awa.diop@dakar-immo.sn', 'Dakar Immo'),
  acc(4, 'Lucas Martin', 'lucas@growthlab.io', 'GrowthLab', { suspendedAt: ago(86400 * 2), suspendedReason: 'Impayé', suspendedBy: 'Vanloo Albino', lastLoginAt: ago(86400 * 6) }),
  acc(5, 'Vanloo Albino', 'albino@blackstart.ai', 'Blackstart', { protected: true, unlimited: true, plan: 'premium', simulations: 48, completedCalls: 41 }),
  acc(6, 'Sofia Rossi', 'sofia.rossi@vendite.it', 'Vendite Italia', { plan: 'standard', lastLoginAt: null, simulations: 0, completedCalls: 0 }),
];

function list(u) {
  const q = (u.searchParams.get('q') || '').toLowerCase(), status = u.searchParams.get('status') || 'all';
  const found = ACCOUNTS.filter((a) => !q || `${a.name} ${a.email} ${a.org}`.toLowerCase().includes(q));
  const counts = { all: found.length, active: found.filter((a) => !a.suspendedAt).length, suspended: found.filter((a) => a.suspendedAt).length };
  const shown = found.filter((a) => (status === 'active' ? !a.suspendedAt : status === 'suspended' ? a.suspendedAt : true));
  return { accounts: shown, total: counts[status], counts, offset: 0, limit: 50 };
}

before(async () => {
  saas = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://saas');
      res.setHeader('content-type', 'application/json');
      if (req.headers.authorization !== `Bearer ${KEY}`) { res.statusCode = 401; return res.end('{}'); }
      if (req.method === 'GET' && u.pathname === '/api/admin/accounts') return res.end(JSON.stringify(list(u)));
      const m = /^\/api\/admin\/accounts\/([0-9a-f-]+)$/.exec(u.pathname);
      const a = m && ACCOUNTS.find((x) => x.id === m[1]);
      if (req.method === 'POST' && a) {
        const b = JSON.parse(raw);
        actions.push(b);
        if (a.protected) { res.statusCode = 409; return res.end(JSON.stringify({ error: 'Compte de l’éditeur.', code: 'protected' })); }
        if (b.action === 'suspend') Object.assign(a, { suspendedAt: new Date().toISOString(), suspendedReason: b.reason ?? null, suspendedBy: b.by ?? null });
        else Object.assign(a, { suspendedAt: null, suspendedReason: null, suspendedBy: null });
        return res.end(JSON.stringify({ account: a }));
      }
      res.statusCode = 404; res.end(JSON.stringify({ error: 'Compte introuvable.', code: 'not_found' }));
    });
  });
  await new Promise((r) => saas.listen(0, r));
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-comptes-'));
  const made = await createApp({ dataDir: dir, visiteurs: { saasUrl: `http://127.0.0.1:${saas.address().port}`, saasKey: KEY } });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'fr-FR' });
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

test('Analyse › Comptes SaaS : liste, recherche, suspension avec motif, réactivation', async () => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const menu = await page.locator('nav a, nav button, aside a, aside button').allTextContents();
  assert.ok(menu.some((t) => /Comptes SaaS/.test(t)), 'Comptes SaaS dans le menu');
  await page.evaluate(() => { location.hash = '#/comptes'; });
  await page.waitForSelector('.bsk-tr[data-row]');
  assert.equal(await page.textContent('.bsk-root .page-title'), 'Comptes SaaS');
  assert.equal(await page.locator('.bsk-tr[data-row]').count(), 6);
  // Les nombres montent à l'ouverture : la bonne valeur est écrite, remise à zéro, puis remonte. Elle doit donc tenir 0,8 s.
  await page.waitForFunction(() => {
    const juste = /Comptes\s*6.*Actifs\s*5.*Suspendus\s*1/s.test(document.querySelector('.bsk-kpis').textContent);
    window.__depuis = juste ? window.__depuis || performance.now() : 0;
    return juste && performance.now() - window.__depuis > 800;
  });
  // Compte suspendu : motif et date visibles ; compte de l'éditeur : pas de bouton.
  const lucas = page.locator('.bsk-tr', { hasText: 'Lucas Martin' });
  assert.match(await lucas.textContent(), /Suspendu.*Impayé/s);
  assert.equal(await lucas.locator('[data-act=reactiver]').count(), 1);
  const moi = page.locator('.bsk-tr', { hasText: 'albino@blackstart.ai' });
  assert.equal(await moi.locator('button').count(), 0);
  assert.match(await moi.textContent(), /Éditeur/);
  assert.match(await page.textContent('.bsk-tr:has-text("Sofia Rossi")'), /Jamais/);
  assert.ok(!(await page.content()).includes(KEY));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '01-comptes-saas.png') });

  // Suspendre Julien avec un motif : fenêtre de confirmation, puis ligne mise à jour sur place.
  const julien = page.locator('.bsk-tr', { hasText: 'Julien Moreau' });
  await julien.locator('[data-act=suspendre]').click();
  await page.waitForSelector('.bsk-mpanel');
  assert.match(await page.textContent('.bsk-mpanel h2'), /Suspendre le compte de Julien Moreau/);
  await page.fill('.bsk-mpanel textarea', 'Essai gratuit détourné');
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '02-confirmation-suspension.png') });
  await page.click('.bsk-mpanel [data-act=ok]');
  await page.waitForSelector('.bsk-mpanel', { state: 'detached' });
  await page.waitForFunction(() => /Suspendu/.test(document.querySelector('.bsk-tr[data-row$="4e02"]').textContent));
  assert.deepEqual(actions.at(-1), { action: 'suspend', reason: 'Essai gratuit détourné', by: 'Vanloo Albino' });
  assert.match(await julien.textContent(), /Essai gratuit détourné/);
  await page.waitForFunction(() => /Suspendus\s*2/.test(document.querySelector('.bsk-kpis').textContent));
  assert.match(await page.textContent('.toast'), /Compte de Julien Moreau suspendu/);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '03-compte-suspendu.png') });

  // Filtre « Suspendus » puis réactivation de Lucas.
  await page.click('.bsk-filtre [data-f=suspended]');
  await page.waitForFunction(() => document.querySelectorAll('.bsk-tr[data-row]').length === 2);
  if (SHOTS) await page.screenshot({ path: join(SHOTS, '04-filtre-suspendus.png') });
  await lucas.locator('[data-act=reactiver]').click();
  await page.waitForFunction(() => /Actif/.test(document.querySelector('.bsk-tr[data-row$="4e04"]').textContent));
  assert.deepEqual(actions.at(-1), { action: 'reactivate', by: 'Vanloo Albino' });
  await page.waitForFunction(() => /Suspendus\s*1/.test(document.querySelector('.bsk-kpis').textContent));

  // Recherche.
  await page.click('.bsk-filtre [data-f=all]');
  await page.fill('.bsk-search input', 'dakar');
  await page.waitForFunction(() => document.querySelectorAll('.bsk-tr[data-row]').length === 1);
  assert.match(await page.textContent('.bsk-tr[data-row]'), /Awa Diop/);
  await page.fill('.bsk-search input', 'personne');
  await page.waitForSelector('.bsk-empty');
  assert.match(await page.textContent('.bsk-empty'), /Aucun compte ne correspond/);
  await page.fill('.bsk-search input', '');
  await page.waitForFunction(() => document.querySelectorAll('.bsk-tr[data-row]').length === 6);
  assert.deepEqual(errors, []);
});

test('Comptes SaaS sur téléphone, et membre en lecture seule', async () => {
  const phone = await ctx.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(base + '/#/comptes');
  await phone.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded);
  await phone.evaluate(() => { const s = document.getElementById('splash'); if (s) s.remove(); });
  await phone.waitForSelector('.bsk-tr[data-row]');
  const largeur = await phone.evaluate(() => document.querySelector('.bsk-card').scrollWidth <= document.querySelector('.bsk-card').clientWidth + 1);
  assert.ok(largeur, 'pas de défilement horizontal');
  if (SHOTS) { await phone.waitForTimeout(1500); await phone.screenshot({ path: join(SHOTS, '05-telephone.png'), fullPage: true }); }
  await phone.close();

  // Un membre (rôle membre) voit la liste sans boutons.
  const r = await page.evaluate(() => fetch('/api/users', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'blackstart' }, body: JSON.stringify({ name: 'Marie Curie', email: 'marie@exemple.fr', password: 'motdepasse-solide-2', role: 'membre' }) }).then((x) => x.status));
  assert.equal(r, 201);
  const other = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'fr-FR' });
  const p2 = await other.newPage();
  await p2.goto(base + '/connexion');
  await p2.fill('input[name=email]', 'marie@exemple.fr');
  await p2.fill('input[name=password]', 'motdepasse-solide-2');
  await p2.click('button[type=submit]');
  await p2.waitForURL(base + '/');
  await p2.evaluate(() => { location.hash = '#/comptes'; });
  await p2.waitForSelector('.bsk-tr[data-row]');
  assert.equal(await p2.locator('.bsk-tr [data-act]').count(), 0);
  assert.equal(await p2.locator('.bsk-ro').isVisible(), true);
  await other.close();
});
