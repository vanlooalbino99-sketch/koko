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

test('le personnage reste en place d’une page à l’autre, sans fondu ni glissement : seul son geste change', async () => {
  const ids = await page.evaluate(() => [...document.querySelectorAll('.sidebar [data-nav]')].map((a) => a.getAttribute('data-nav')));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    // Place, taille et opacité du personnage sur les premières images de chaque page.
    const vus = await page.evaluate(async (ids) => {
      const places = {}, dessins = new Set(), image = () => new Promise((r) => requestAnimationFrame(r));
      for (const id of ids) {
        location.hash = '#/' + id;
        let perso, n = 0;
        for (let i = 0; i < 90 && n < 8; i++) {
          await image();
          perso = document.querySelector(`.page-perso[data-perso="${id}"]`);
          if (!perso) continue;
          const r = perso.getBoundingClientRect();
          let opacite = 1; for (let e = perso; e; e = e.parentElement) opacite *= getComputedStyle(e).opacity;
          places[[r.x, r.y, r.width, r.height].map(Math.round) + ' opacité ' + opacite] = id;
          n++;
        }
        if (perso) dessins.add(perso.innerHTML); else places.absent = id;
      }
      return { places, dessins: dessins.size };
    }, ids);
    assert.equal(Object.keys(vus.places).length, 1, JSON.stringify(vus.places));
    assert.equal(vus.dessins, ids.length);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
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

// Le fond animé est coupé dans un navigateur piloté, sauf « force » : sans ce test, personne ne le voit avec les pages.
test('fond animé : il reste derrière la page, titres et noms compris, dans les deux versions', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, storageState: await page.context().storageState(), serviceWorkers: 'block' });
  await ctx.addInitScript(() => localStorage.setItem('bs-orbite', 'force'));
  const oeil = await browser.newPage(); // décode les captures, sans les règles de sécurité du CRM
  // Part de l'image d'un texte qui a la couleur de ce texte : zéro quand quelque chose le recouvre.
  const encre = async (cible) => oeil.evaluate(async ([b64, teinte]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - teinte[0]) + Math.abs(d[k + 1] - teinte[1]) + Math.abs(d[k + 2] - teinte[2]) < 60) n++;
    return n / (d.length / 4);
  }, [(await cible.screenshot()).toString('base64'), await cible.evaluate((e) => getComputedStyle(e).color.match(/\d+/g).map(Number))]);
  for (const version of ['nouvelle', 'classique']) {
    await ctx.addCookies([{ name: 'bs_version', value: version, url: base }]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    for (const [id, textes] of [['visio', ['.page-title', '.bsm-room-t b']], ['prospects', ['.page-title', '.table td b, .table td strong, .table .cell-main']], ['settings', ['.page-title', '.card-title']]]) {
      await p.goto(base + '/#/' + id);
      await p.waitForFunction(() => window.__bsStore && window.__bsStore.get().loaded && !document.getElementById('splash'));
      // Le fond est là, et entièrement apparu.
      await p.waitForFunction(() => { const f = document.getElementById('bs-orbite-fond'); return f && getComputedStyle(f).opacity === '1'; });
      // L'ancienne version fait apparaître chaque page en fondu : on regarde le texte une fois la page posée.
      await p.waitForFunction(() => !document.getElementById('main').getAnimations({ subtree: true }).some((x) => x.playState !== 'finished' && x.effect.getComputedTiming().endTime !== Infinity));
      assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)', `${version} : la page cache le fond animé`);
      for (const t of textes) assert.ok(await encre(p.locator('#main ' + t).first()) > 0.005, `${version}, ${id} : « ${t} » est caché par le fond animé`);
    }
    await p.close();
  }
  await oeil.close(); await ctx.close();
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
