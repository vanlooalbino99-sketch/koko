// Apparence du CRM : menu clair, boutons simples, un personnage par rubrique, rien qui bouge au repos, fenêtres posées
// sur tout l'écran.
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
  dir = mkdtempSync(join(tmpdir(), 'bs-e2e-apparence-'));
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

test('menu clair : la page ouverte est une pastille bleu nuit, texte et icône en blanc', async () => {
  await ouvrir('prospects', '.sidebar .nav-item.active[data-nav=prospects]');
  const lire = (sel) => page.locator(sel).evaluate((e) => { const p = getComputedStyle(e, '::before'); return { fond: p.backgroundColor, image: p.backgroundImage, texte: getComputedStyle(e).color, icone: getComputedStyle(e.querySelector('svg')).color }; });
  // Le texte passe au blanc en douceur : on attend la couleur d'arrivée.
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.sidebar [data-nav=prospects]')).color === 'rgb(255, 255, 255)');
  const ouverte = await lire('.sidebar [data-nav=prospects]'), repos = await lire('.sidebar [data-nav=pipeline]');
  assert.deepEqual([ouverte.fond, ouverte.image, ouverte.icone], ['rgb(11, 28, 52)', 'none', 'rgb(255, 255, 255)']);
  assert.notEqual(repos.texte, 'rgb(255, 255, 255)');
});

test('boutons simples : couleur unie, ni verre, ni reflet, ni ombre', async () => {
  for (const [id, attendu] of [['today', '.auj-table'], ['prospects', '.table .avatar'], ['devis', 'main .btn'], ['campagnes', 'main .btn'], ['entrainement', 'main .btn'], ['formations', '.bsf-screen'], ['settings', '.sn-item']]) {
    await ouvrir(id, attendu);
    const fautes = await page.evaluate(() => [...document.querySelectorAll('.btn, .icon-btn')].filter((e) => e.getClientRects().length).map((e) => {
      const s = getComputedStyle(e);
      return s.backgroundImage !== 'none' || s.boxShadow !== 'none' || (s.backdropFilter || 'none') !== 'none' || s.filter !== 'none' ? `${e.className} « ${e.textContent.trim().slice(0, 30)} »` : '';
    }).filter(Boolean));
    assert.deepEqual(fautes, [], id);
  }
});

test('un personnage par rubrique : posé dès l’ouverture, il ne fait son geste qu’au survol', async () => {
  const dessin = () => page.evaluate(() => document.querySelector('.page-head .page-perso > svg').innerHTML);
  await ouvrir('pipeline', '.page-perso[data-perso=pipeline] > svg');
  const pose = await page.evaluate(() => { const t = document.createElement('div'); t.innerHTML = window.bsPortraits.svg('pipeline'); return t.firstChild.innerHTML; });
  // Posé tout de suite après un changement de page, et encore une seconde plus tard.
  const vus = await page.evaluate(() => new Promise((fini) => { const s = document.querySelector('.page-head .page-perso > svg'), l = new Set(), t0 = performance.now(); (function f() { l.add(s.innerHTML); if (performance.now() - t0 < 1000) requestAnimationFrame(f); else fini([...l]); })(); }));
  assert.deepEqual(vus, [pose]);
  await page.hover('.page-head .page-perso');
  await page.waitForFunction((p) => document.querySelector('.page-head .page-perso > svg').innerHTML !== p, pose); // le geste joue
  await page.waitForFunction((p) => document.querySelector('.page-head .page-perso > svg').innerHTML === p, pose); // puis la pose finale
  await ouvrir('devis', '.page-perso[data-perso=devis] > svg');
  assert.notEqual(await dessin(), pose, 'un autre geste pour une autre rubrique');
  // Moins d'animations demandées : rien ne bouge, même au survol.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ouvrir('pipeline', '.page-perso[data-perso=pipeline] > svg');
  assert.equal(await dessin(), pose);
  await page.emulateMedia({ reducedMotion: null });
});

test('au repos, rien ne bouge en continu', async () => {
  const enBoucle = () => page.evaluate(() => document.getAnimations()
    .filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity)
    .map((a) => `${a.animationName} sur ${a.effect.target.className || a.effect.target.tagName}`));
  for (const [id, attendu] of [['today', '.auj-table'], ['dashboard', '.lignes-etapes .ligne'], ['pipeline', '.kb-card'], ['reports', '.rap-chiffres .kpi']]) {
    await ouvrir(id, attendu);
    let vus = await enBoucle();
    for (let i = 0; i < 40 && vus.length; i++) { await page.waitForTimeout(250); vus = await enBoucle(); } // chargement ou enregistrement en cours
    assert.deepEqual(vus, [], id);
  }
});

test('Rapports sur 12 mois : les mois sans appel n’arrêtent pas la page', async () => {
  await ouvrir('reports', '.rap-chiffres .kpi');
  await page.locator('.page-actions .seg', { hasText: '12 mois' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.rap-detail tbody tr').length === 12);
  assert.deepEqual(errors, []);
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
