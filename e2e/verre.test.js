// Visuel « verre » du CRM (version équipe) : images 3D servies par le serveur, icônes de menu, bannière de la Terre,
// présentation plein écran et fenêtres posées sur tout l'écran.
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
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-verre-'));
  const made = await createApp({ dataDir: dir });
  ({ db, hub } = made);
  await new Promise((res) => { server = made.app.listen(0, res); });
  base = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.BS_CHROMIUM || (existsSync(LOCAL_CHROMIUM) ? LOCAL_CHROMIUM : undefined);
  browser = await chromium.launch({ executablePath });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
  await page.evaluate(() => { document.getElementById('splash')?.remove(); });
});
after(async () => { await browser?.close(); hub?.close(); server?.close(); await db?.close(); rmSync(dir, { recursive: true, force: true }); });

const ouvrir = async (id, attendu) => {
  await page.evaluate((i) => { location.hash = '#/' + i; }, id);
  await page.locator(attendu).first().waitFor();
};

test('chaque image en verre citée par les feuilles de style est servie par le serveur', async () => {
  const urls = await page.evaluate(() => {
    const vues = new Set();
    const lire = (regles) => [...regles].forEach((r) => {
      if (r.cssRules) lire(r.cssRules);
      if (r.style) (r.cssText.match(/\/verre\/v\d+\/[\w/.-]+/g) || []).forEach((u) => vues.add(u));
    });
    [...document.styleSheets].forEach((f) => { try { lire(f.cssRules); } catch { /* feuille d'un autre site */ } });
    return [...vues];
  });
  assert.ok(urls.length > 100, `${urls.length} images trouvées`);
  const absentes = await page.evaluate(async (l) => {
    const r = await Promise.all(l.map((u) => fetch(u).then((x) => (x.ok && /^image\//.test(x.headers.get('content-type')) ? '' : `${u} : ${x.status}`))));
    return r.filter(Boolean);
  }, urls);
  assert.deepEqual(absentes, []);
});

test('menu : icônes en verre, blanches sur la pilule bleue de la rubrique ouverte', async () => {
  await ouvrir('prospects', '.sidebar .nav-item.active[data-nav=prospects]');
  assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-bsi-forme')), 'verre');
  const fond = (sel) => page.locator(sel).evaluate((e) => getComputedStyle(e).backgroundImage);
  assert.match(await fond('.sidebar [data-nav=pipeline] svg'), /\/verre\/v1\/i\//, 'rubrique au repos : en couleur');
  assert.match(await fond('.sidebar [data-nav=prospects] svg'), /\/verre\/v1\/n\//, 'rubrique ouverte : verre blanc');
});

test('au repos, rien ne bouge en continu', async () => {
  const enBoucle = () => page.evaluate(() => document.getAnimations()
    .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
    .map((a) => `${a.animationName} sur ${a.effect.target.className || a.effect.target.tagName}`));
  for (const [id, attendu] of [['today', '.bsaj'], ['dashboard', '.funnel-bar'], ['pipeline', '.kb-card'], ['reports', '.bsr-ca-t']]) {
    await ouvrir(id, attendu);
    let vus = await enBoucle();
    for (let i = 0; i < 40 && vus.length; i++) { await page.waitForTimeout(250); vus = await enBoucle(); } // chargement ou enregistrement en cours
    assert.deepEqual(vus, [], id);
  }
});

test('Rapports › Présenter : la Terre en plein écran, au clavier, puis retour au CRM', async () => {
  await ouvrir('reports', '.bsr-ca-t');
  await page.getByRole('button', { name: /Présenter/ }).click();
  const pres = page.locator('#bs-pres');
  await pres.locator('.p-terre').waitFor();
  assert.equal(await pres.getAttribute('data-type'), 'title');
  assert.match(await pres.locator('.p-slide').first().textContent(), /Rapports/);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('#bs-pres').dataset.type === 'kpis');
  await page.keyboard.press('Escape');
  await pres.waitFor({ state: 'detached' });
});

test('Réglages › Équipe : l’organigramme couvre tout l’écran', async () => {
  await ouvrir('settings', '.sn-item');
  await page.locator('.sn-item', { hasText: 'Équipe' }).click();
  await page.getByText('Voir l’organigramme').click();
  // La page se redessine quand la liste de l'équipe arrive : on attend la fenêtre en place, pas sa première version.
  await page.waitForFunction(() => {
    const r = document.querySelector('.bsm-overlay')?.getBoundingClientRect();
    return r && r.x === 0 && r.y === 0 && r.width === innerWidth && r.height === innerHeight;
  });
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await page.locator('.bsm-overlay').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
});
